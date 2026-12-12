import { validateDocumentGraph } from '../geometry/dependencies/dependencyGraph';
import {
  generateObjectId,
  parseDocument,
  type GeometryDocument,
} from '../geometry/model/document';
import {
  getDefaultDatabase,
  type StoredProjectRecord,
  type StoredRecoveryDraftRecord,
  type ThaiGeoDatabase,
} from './database';
import {
  canonicalizeDocument,
  validateDocumentExpressions,
} from './projectFileFormat';

export type RepoErrorCode =
  | 'not_found'
  | 'revision_conflict'
  | 'quota_exceeded'
  | 'storage_unavailable'
  | 'corrupted_record'
  | 'unknown';

export type RepoResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: RepoErrorCode; message: string; remoteRevision?: number };

export interface ProjectSummary {
  projectId: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  objectCount: number;
  thumbnailSvg?: string;
}

export type ProjectSortBy = 'updatedAt' | 'createdAt' | 'title';

const MAX_SNAPSHOTS_PER_PROJECT = 8;

function classifyError(err: unknown): { code: RepoErrorCode; message: string } {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err);
  if (name === 'QuotaExceededError' || /quota/i.test(msg)) {
    return {
      code: 'quota_exceeded',
      message: 'Browser storage quota exceeded. Download a .thaigeo backup or delete unused projects.',
    };
  }
  if (
    name === 'SecurityError' ||
    name === 'InvalidStateError' ||
    /indexeddb|storage.*unavailable|private/i.test(msg)
  ) {
    return {
      code: 'storage_unavailable',
      message: 'IndexedDB storage is unavailable in this browser context. Use Download .thaigeo to save manually.',
    };
  }
  return { code: 'unknown', message: msg || 'Storage operation failed.' };
}

function toSummary(rec: StoredProjectRecord): ProjectSummary {
  return {
    projectId: rec.projectId,
    title: rec.title,
    description: rec.description,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    revision: rec.revision,
    objectCount: rec.objectCount,
    thumbnailSvg: rec.thumbnailSvg,
  };
}

export class ProjectRepository {
  private readonly db: ThaiGeoDatabase;

  constructor(db?: ThaiGeoDatabase) {
    this.db = db ?? getDefaultDatabase();
  }

  private ensureIndexedDbAvailable(): RepoResult<true> {
    if (typeof indexedDB === 'undefined') {
      return {
        ok: false,
        code: 'storage_unavailable',
        message: 'IndexedDB is not available in this environment.',
      };
    }
    return { ok: true, data: true };
  }

  async createProject(input: {
    projectId?: string;
    title: string;
    description?: string;
    document: GeometryDocument;
    thumbnailSvg?: string;
  }): Promise<RepoResult<StoredProjectRecord>> {
    const avail = this.ensureIndexedDbAvailable();
    if (!avail.ok) return avail;

    try {
      const now = new Date().toISOString();
      const canonical = canonicalizeDocument(input.document);
      const record: StoredProjectRecord = {
        projectId: input.projectId ?? generateObjectId('proj'),
        title: input.title.trim() || 'Untitled Project',
        description: input.description ?? '',
        createdAt: now,
        updatedAt: now,
        revision: 1,
        objectCount: Object.keys(canonical.objects).length,
        schemaVersion: canonical.schemaVersion,
        document: canonical,
        thumbnailSvg: input.thumbnailSvg,
      };

      await this.db.transaction('rw', this.db.projects, this.db.snapshots, async () => {
        await this.db.projects.put(record);
        await this.db.snapshots.add({
          projectId: record.projectId,
          revision: record.revision,
          createdAt: now,
          document: canonical,
        });
      });

      return { ok: true, data: record };
    } catch (err) {
      return { ok: false, ...classifyError(err) };
    }
  }

  async loadProject(projectId: string): Promise<RepoResult<StoredProjectRecord>> {
    const avail = this.ensureIndexedDbAvailable();
    if (!avail.ok) return avail;

    try {
      const rec = await this.db.projects.get(projectId);
      if (!rec) {
        return { ok: false, code: 'not_found', message: `Project "${projectId}" not found.` };
      }

      // Re-validate stored document safely against schema, DAG & expression parser
      let validatedDoc: GeometryDocument;
      try {
        validatedDoc = parseDocument(JSON.stringify(rec.document));
      } catch (e) {
        return {
          ok: false,
          code: 'corrupted_record',
          message: `Stored project "${rec.title}" is corrupted: ${e instanceof Error ? e.message : 'invalid schema'}`,
        };
      }
      const graphCheck = validateDocumentGraph(validatedDoc);
      if (!graphCheck.valid) {
        return {
          ok: false,
          code: 'corrupted_record',
          message: `Stored project "${rec.title}" has an invalid dependency graph.`,
        };
      }
      const exprCheck = validateDocumentExpressions(validatedDoc);
      if (!exprCheck.ok) {
        return {
          ok: false,
          code: 'corrupted_record',
          message: `Stored project "${rec.title}" contains an invalid expression: ${exprCheck.message}`,
        };
      }

      return {
        ok: true,
        data: { ...rec, document: canonicalizeDocument(validatedDoc) },
      };
    } catch (err) {
      return { ok: false, ...classifyError(err) };
    }
  }

  async saveProject(input: {
    projectId: string;
    title: string;
    description: string;
    document: GeometryDocument;
    expectedRevision?: number;
    forceOverwrite?: boolean;
    thumbnailSvg?: string;
  }): Promise<RepoResult<StoredProjectRecord>> {
    const avail = this.ensureIndexedDbAvailable();
    if (!avail.ok) return avail;

    try {
      const now = new Date().toISOString();
      const canonical = canonicalizeDocument(input.document);
      let conflictRemoteRev: number | undefined;
      let savedRecord: StoredProjectRecord | null = null;

      await this.db.transaction(
        'rw',
        this.db.projects,
        this.db.snapshots,
        this.db.recoveryDrafts,
        async () => {
          const existing = await this.db.projects.get(input.projectId);
          if (
            existing &&
            !input.forceOverwrite &&
            input.expectedRevision !== undefined &&
            existing.revision > input.expectedRevision
          ) {
            conflictRemoteRev = existing.revision;
            return;
          }

          const nextRevision = (existing?.revision ?? 0) + 1;
          savedRecord = {
            projectId: input.projectId,
            title: input.title.trim() || existing?.title || 'Untitled Project',
            description: input.description,
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
            revision: nextRevision,
            objectCount: Object.keys(canonical.objects).length,
            schemaVersion: canonical.schemaVersion,
            document: canonical,
            thumbnailSvg: input.thumbnailSvg ?? existing?.thumbnailSvg,
          };

          await this.db.projects.put(savedRecord);
          await this.db.snapshots.add({
            projectId: input.projectId,
            revision: nextRevision,
            createdAt: now,
            document: canonical,
          });

          // Prune old snapshots beyond bounded limit
          const snaps = await this.db.snapshots
            .where('projectId')
            .equals(input.projectId)
            .sortBy('revision');
          if (snaps.length > MAX_SNAPSHOTS_PER_PROJECT) {
            const toRemove = snaps
              .slice(0, snaps.length - MAX_SNAPSHOTS_PER_PROJECT)
              .map((s) => s.id)
              .filter((id): id is number => id !== undefined);
            if (toRemove.length > 0) {
              await this.db.snapshots.bulkDelete(toRemove);
            }
          }

          // Clear recovery draft once saved cleanly
          await this.db.recoveryDrafts.delete(input.projectId);
        }
      );

      if (conflictRemoteRev !== undefined) {
        return {
          ok: false,
          code: 'revision_conflict',
          remoteRevision: conflictRemoteRev,
          message: `Conflict detected: another tab saved revision ${conflictRemoteRev} (expected ${input.expectedRevision}).`,
        };
      }

      return { ok: true, data: savedRecord! };
    } catch (err) {
      return { ok: false, ...classifyError(err) };
    }
  }

  async renameProject(
    projectId: string,
    newTitle: string,
    description?: string
  ): Promise<RepoResult<ProjectSummary>> {
    const avail = this.ensureIndexedDbAvailable();
    if (!avail.ok) return avail;
    const trimmed = newTitle.trim();
    if (!trimmed) {
      return { ok: false, code: 'unknown', message: 'Project title cannot be empty.' };
    }

    try {
      const existing = await this.db.projects.get(projectId);
      if (!existing) {
        return { ok: false, code: 'not_found', message: `Project "${projectId}" not found.` };
      }
      const updated: StoredProjectRecord = {
        ...existing,
        title: trimmed,
        description: description !== undefined ? description : existing.description,
        updatedAt: new Date().toISOString(),
        document: {
          ...existing.document,
          metadata: { ...existing.document.metadata, title: trimmed },
        },
      };
      await this.db.projects.put(updated);
      return { ok: true, data: toSummary(updated) };
    } catch (err) {
      return { ok: false, ...classifyError(err) };
    }
  }

  async duplicateProject(
    projectId: string,
    newTitle?: string
  ): Promise<RepoResult<StoredProjectRecord>> {
    const loaded = await this.loadProject(projectId);
    if (!loaded.ok) return loaded;

    const copyTitle = (newTitle ?? `${loaded.data.title} (Copy)`).trim();
    const clonedDoc = canonicalizeDocument(loaded.data.document);
    clonedDoc.id = generateObjectId('doc');
    clonedDoc.metadata.title = copyTitle;

    return this.createProject({
      title: copyTitle,
      description: loaded.data.description,
      document: clonedDoc,
      thumbnailSvg: loaded.data.thumbnailSvg,
    });
  }

  async deleteProject(projectId: string): Promise<RepoResult<true>> {
    const avail = this.ensureIndexedDbAvailable();
    if (!avail.ok) return avail;

    try {
      await this.db.transaction(
        'rw',
        this.db.projects,
        this.db.snapshots,
        this.db.recoveryDrafts,
        async () => {
          await this.db.projects.delete(projectId);
          await this.db.snapshots.where('projectId').equals(projectId).delete();
          await this.db.recoveryDrafts.delete(projectId);
        }
      );
      return { ok: true, data: true };
    } catch (err) {
      return { ok: false, ...classifyError(err) };
    }
  }

  async listProjects(
    sortBy: ProjectSortBy = 'updatedAt',
    direction: 'asc' | 'desc' = 'desc'
  ): Promise<RepoResult<ProjectSummary[]>> {
    const avail = this.ensureIndexedDbAvailable();
    if (!avail.ok) return avail;

    try {
      const all = await this.db.projects.toArray();
      const summaries = all.map(toSummary);
      summaries.sort((a, b) => {
        const cmp =
          sortBy === 'title'
            ? a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
            : a[sortBy].localeCompare(b[sortBy]);
        return direction === 'asc' ? cmp : -cmp;
      });
      return { ok: true, data: summaries };
    } catch (err) {
      return { ok: false, ...classifyError(err) };
    }
  }

  async searchProjects(
    query: string,
    sortBy: ProjectSortBy = 'updatedAt'
  ): Promise<RepoResult<ProjectSummary[]>> {
    const listRes = await this.listProjects(sortBy, sortBy === 'title' ? 'asc' : 'desc');
    if (!listRes.ok) return listRes;
    const q = query.trim().toLowerCase();
    if (!q) return listRes;
    return {
      ok: true,
      data: listRes.data.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.projectId.toLowerCase().includes(q)
      ),
    };
  }

  async saveRecoveryDraft(draft: StoredRecoveryDraftRecord): Promise<RepoResult<true>> {
    const avail = this.ensureIndexedDbAvailable();
    if (!avail.ok) return avail;
    try {
      await this.db.recoveryDrafts.put({
        ...draft,
        document: canonicalizeDocument(draft.document),
      });
      return { ok: true, data: true };
    } catch (err) {
      return { ok: false, ...classifyError(err) };
    }
  }

  async loadRecoveryDraft(
    projectId?: string
  ): Promise<RepoResult<StoredRecoveryDraftRecord | null>> {
    const avail = this.ensureIndexedDbAvailable();
    if (!avail.ok) return avail;
    try {
      if (projectId) {
        const rec = await this.db.recoveryDrafts.get(projectId);
        return { ok: true, data: rec ?? null };
      }
      const all = await this.db.recoveryDrafts.orderBy('updatedAt').reverse().toArray();
      return { ok: true, data: all[0] ?? null };
    } catch (err) {
      return { ok: false, ...classifyError(err) };
    }
  }

  async clearRecoveryDraft(projectId: string): Promise<RepoResult<true>> {
    const avail = this.ensureIndexedDbAvailable();
    if (!avail.ok) return avail;
    try {
      await this.db.recoveryDrafts.delete(projectId);
      return { ok: true, data: true };
    } catch (err) {
      return { ok: false, ...classifyError(err) };
    }
  }

  async savePreference(key: string, value: unknown): Promise<RepoResult<true>> {
    const avail = this.ensureIndexedDbAvailable();
    if (!avail.ok) return avail;
    try {
      await this.db.preferences.put({
        key,
        value,
        updatedAt: new Date().toISOString(),
      });
      return { ok: true, data: true };
    } catch (err) {
      return { ok: false, ...classifyError(err) };
    }
  }

  async loadPreference<T>(key: string): Promise<RepoResult<T | null>> {
    const avail = this.ensureIndexedDbAvailable();
    if (!avail.ok) return avail;
    try {
      const rec = await this.db.preferences.get(key);
      return { ok: true, data: rec ? (rec.value as T) : null };
    } catch (err) {
      return { ok: false, ...classifyError(err) };
    }
  }
}

export const defaultProjectRepository = new ProjectRepository();
