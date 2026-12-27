import { create } from 'zustand';
import {
  generateObjectId,
  type GeometryDocument,
} from '../geometry/model/document';
import type { StoredRecoveryDraftRecord } from '../persistence/database';
import {
  defaultProjectRepository,
  type ProjectRepository,
  type ProjectSortBy,
  type ProjectSummary,
} from '../persistence/projectRepository';
import {
  parseAndValidateProjectFile,
  sanitizeProjectFilename,
  serializeProjectFile,
} from '../persistence/projectFileFormat';
import { deckSaveKey, projectSaveKey, useSaveDestinationStore } from './saveDestinationStore';
import { useUIStore } from './uiStore';

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'failed' | 'unavailable';

export interface MultiTabConflict {
  projectId: string;
  localRevision: number;
  remoteRevision: number;
  detectedAt: string;
}

export interface ProjectStoreState {
  projectId: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  /** Monotonic revision of the in-memory document (bumped on meaningful commits) */
  currentRevision: number;
  /** Last revision confirmed written to IndexedDB */
  lastSavedRevision: number;
  /** Server/DB revision number known to this tab for optimistic conflict detection */
  dbRevision: number;
  saveStatus: SaveStatus;
  saveError: string | null;
  lastSavedAt: string | null;

  projects: ProjectSummary[];
  recoveryDraft: StoredRecoveryDraftRecord | null;
  conflict: MultiTabConflict | null;
  libraryOpen: boolean;
  historyOpen: boolean;
  propertiesDialogOpen: boolean;

  setLibraryOpen: (open: boolean) => void;
  setHistoryOpen: (open: boolean) => void;
  setPropertiesDialogOpen: (open: boolean) => void;
  markDirty: () => void;
  setProjectMeta: (patch: { title?: string; description?: string }) => void;
  setActiveProjectState: (meta: {
    projectId: string;
    title: string;
    description: string;
    createdAt: string;
    updatedAt: string;
    dbRevision: number;
    saved: boolean;
  }) => void;
  notifyRemoteRevision: (projectId: string, remoteRevision: number) => void;
  clearConflict: () => void;

  refreshProjects: (sortBy?: ProjectSortBy, repo?: ProjectRepository) => Promise<void>;
  saveCurrentProject: (
    doc: GeometryDocument,
    opts?: { forceOverwrite?: boolean; repo?: ProjectRepository }
  ) => Promise<boolean>;
  saveAsNewProject: (
    doc: GeometryDocument,
    newTitle: string,
    description?: string,
    repo?: ProjectRepository
  ) => Promise<boolean>;
  saveDraftSnapshot: (doc: GeometryDocument, repo?: ProjectRepository) => Promise<void>;
  checkRecoveryDraft: (repo?: ProjectRepository) => Promise<StoredRecoveryDraftRecord | null>;
  discardRecoveryDraft: (repo?: ProjectRepository) => Promise<void>;
  downloadCurrentProject: (doc: GeometryDocument) => { filename: string; content: string };
  importProjectJson: (rawJson: string) => ReturnType<typeof parseAndValidateProjectFile>;
}

const TAB_ID = `tab_${Math.random().toString(36).slice(2, 10)}`;
let syncChannel: BroadcastChannel | null = null;

/**
 * UAT-R01.6: Tracks an actively running background Autosave write so that a
 * destructive example-launch request never races against an in-flight IndexedDB
 * persistence call or presents a misleading Guard decision.
 */
let inFlightBackgroundAutosave: Promise<boolean> | null = null;

export function hasInFlightBackgroundAutosave(): boolean {
  return inFlightBackgroundAutosave !== null;
}

export function getInFlightBackgroundAutosave(): Promise<boolean> | null {
  return inFlightBackgroundAutosave;
}

type SnapshotSyncFn = (
  expectedProjectId: string,
  expectedDocumentId: string,
  savedRevision: number,
  patch: { dbRevision: number; lastSavedRevision: number }
) => boolean;

let snapshotSyncCallback: SnapshotSyncFn | null = null;

/**
 * F01: Registers a synchronous hook from workspaceManager so saveCurrentProject can
 * synchronize the inactive Geometry snapshot immediately at the persistence-success
 * boundary (before awaiting refreshProjects) with zero async gap.
 */
export function registerGeometrySnapshotSync(fn: SnapshotSyncFn): void {
  snapshotSyncCallback = fn;
}

/**
 * Runs a debounced background Autosave only when Geometry Studio is active,
 * Autosave is not suspended by a pending Guard/Save/Launch transaction, and
 * the previously saved project still has unsaved edits.
 */
export function runBackgroundAutosave(
  doc: GeometryDocument,
  repo: ProjectRepository = defaultProjectRepository
): Promise<boolean> | null {
  const ui = useUIStore.getState();
  if (
    ui.activeWorkspace !== 'geometry' ||
    ui.autosaveSuspended ||
    ui.pendingGuardAction !== null ||
    ui.unifiedSaveOpen
  ) {
    return null;
  }
  const ps = useProjectStore.getState();
  if (
    ps.dbRevision <= 0 ||
    ps.currentRevision <= ps.lastSavedRevision ||
    ps.conflict !== null ||
    inFlightBackgroundAutosave !== null
  ) {
    return null;
  }
  const p = ps.saveCurrentProject(doc, { repo }).finally(() => {
    if (inFlightBackgroundAutosave === p) {
      inFlightBackgroundAutosave = null;
    }
  });
  inFlightBackgroundAutosave = p;
  return p;
}

function getSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!syncChannel) {
    syncChannel = new BroadcastChannel('thaigeo-project-sync');
  }
  return syncChannel;
}

export function broadcastProjectSaved(projectId: string, dbRevision: number): void {
  try {
    getSyncChannel()?.postMessage({
      type: 'PROJECT_SAVED',
      tabId: TAB_ID,
      projectId,
      dbRevision,
    });
  } catch {
    // Ignore channel errors in restricted environments
  }
}

export function subscribeCrossTabSync(
  onRemoteSave: (projectId: string, remoteRevision: number) => void
): () => void {
  const ch = getSyncChannel();
  if (!ch) return () => {};
  const handler = (ev: MessageEvent) => {
    const data = ev.data as {
      type?: string;
      tabId?: string;
      projectId?: string;
      dbRevision?: number;
    };
    if (
      data &&
      data.type === 'PROJECT_SAVED' &&
      data.tabId !== TAB_ID &&
      data.projectId &&
      typeof data.dbRevision === 'number'
    ) {
      onRemoteSave(data.projectId, data.dbRevision);
    }
  };
  ch.addEventListener('message', handler);
  return () => ch.removeEventListener('message', handler);
}

const initialNow = new Date().toISOString();

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  projectId: generateObjectId('proj'),
  title: 'Untitled Project',
  description: '',
  createdAt: initialNow,
  updatedAt: initialNow,
  currentRevision: 0,
  lastSavedRevision: 0,
  dbRevision: 0,
  saveStatus: 'saved',
  saveError: null,
  lastSavedAt: null,

  projects: [],
  recoveryDraft: null,
  conflict: null,
  libraryOpen: false,
  historyOpen: false,
  propertiesDialogOpen: false,

  setLibraryOpen: (libraryOpen) => set({ libraryOpen }),
  setHistoryOpen: (historyOpen) => set({ historyOpen }),
  setPropertiesDialogOpen: (propertiesDialogOpen) => set({ propertiesDialogOpen }),

  markDirty: () => {
    const ui = useUIStore.getState();
    if (ui.presentationMode) return;
    if (ui.activeWorkspace === 'deck') {
      void import('./deckStore').then(({ useDeckStore }) => {
        const ds = useDeckStore.getState();
        ds.markDeckDirty();
        if (ds.activeDeck) {
          useSaveDestinationStore.getState().markTargetDirty(deckSaveKey(ds.activeDeck.deckId));
        }
      });
      return;
    }
    useSaveDestinationStore.getState().markTargetDirty(projectSaveKey(get().projectId));
    set((s) => ({
      currentRevision: s.currentRevision + 1,
      updatedAt: new Date().toISOString(),
      saveStatus: s.saveStatus === 'unavailable' ? 'unavailable' : 'unsaved',
    }));
  },

  setProjectMeta: (patch) =>
    set((s) => ({
      title: patch.title !== undefined ? patch.title : s.title,
      description: patch.description !== undefined ? patch.description : s.description,
      currentRevision: s.currentRevision + 1,
      updatedAt: new Date().toISOString(),
      saveStatus: s.saveStatus === 'unavailable' ? 'unavailable' : 'unsaved',
    })),

  setActiveProjectState: (meta) => {
    if (meta.saved) {
      const saveKey = projectSaveKey(meta.projectId);
      if (!useSaveDestinationStore.getState().getTarget(saveKey)) {
        useSaveDestinationStore.getState().recordSave(saveKey, {
          filename: meta.title,
          saveToFile: false,
          saveToLibrary: true,
          fileHandle: null,
          fileStatus: 'skipped',
          libraryStatus: 'saved',
        });
      }
    }
    set({
      projectId: meta.projectId,
      title: meta.title,
      description: meta.description,
      createdAt: meta.createdAt,
      updatedAt: meta.updatedAt,
      dbRevision: meta.dbRevision,
      currentRevision: 0,
      lastSavedRevision: meta.saved ? 0 : -1,
      saveStatus: meta.saved ? 'saved' : 'unsaved',
      saveError: null,
      conflict: null,
      lastSavedAt: meta.saved ? meta.updatedAt : null,
    });
  },

  notifyRemoteRevision: (projectId, remoteRevision) => {
    const state = get();
    if (state.projectId === projectId && remoteRevision > state.dbRevision) {
      set({
        conflict: {
          projectId,
          localRevision: state.dbRevision,
          remoteRevision,
          detectedAt: new Date().toISOString(),
        },
      });
    }
  },

  clearConflict: () => set({ conflict: null }),

  refreshProjects: async (sortBy = 'updatedAt', repo = defaultProjectRepository) => {
    const res = await repo.listProjects(sortBy, sortBy === 'title' ? 'asc' : 'desc');
    if (res.ok) {
      set({ projects: res.data });
    } else if (res.code === 'storage_unavailable') {
      set({ saveStatus: 'unavailable', saveError: res.message });
    }
  },

  saveCurrentProject: async (doc, opts) => {
    const repo = opts?.repo ?? defaultProjectRepository;
    const state = get();
    const targetProjectId = state.projectId;
    const targetRev = state.currentRevision;

    set({ saveStatus: 'saving', saveError: null });

    const res = await repo.saveProject({
      projectId: targetProjectId,
      title: state.title,
      description: state.description,
      document: doc,
      expectedRevision: state.dbRevision > 0 ? state.dbRevision : undefined,
      forceOverwrite: opts?.forceOverwrite,
    });

    // Guard against in-flight async save completing after user switched to another project
    if (get().projectId !== targetProjectId) {
      if (res.ok) {
        // F01: Synchronize inactive Geometry snapshot immediately at persistence-success boundary
        // (before awaiting refreshProjects) using authoritative res.data.revision.
        snapshotSyncCallback?.(targetProjectId, doc.id, targetRev, {
          dbRevision: res.data.revision,
          lastSavedRevision: targetRev,
        });
        broadcastProjectSaved(targetProjectId, res.data.revision);
        await get().refreshProjects('updatedAt', repo);
      }
      return res.ok;
    }

    if (!res.ok) {
      if (res.code === 'revision_conflict') {
        set({
          saveStatus: 'failed',
          saveError: res.message,
          conflict: {
            projectId: targetProjectId,
            localRevision: state.dbRevision,
            remoteRevision: res.remoteRevision ?? state.dbRevision + 1,
            detectedAt: new Date().toISOString(),
          },
        });
      } else if (res.code === 'storage_unavailable') {
        set({ saveStatus: 'unavailable', saveError: res.message });
      } else {
        set({ saveStatus: 'failed', saveError: res.message });
      }
      return false;
    }

    // Revision-aware guard: only mark 'saved' if no newer edits happened during async write
    const latest = get();
    const stillClean = latest.currentRevision === targetRev;
    set({
      dbRevision: res.data.revision,
      lastSavedRevision: targetRev,
      lastSavedAt: res.data.updatedAt,
      updatedAt: res.data.updatedAt,
      saveStatus: stillClean ? 'saved' : 'unsaved',
      saveError: null,
      conflict: null,
      recoveryDraft: null,
    });

    // F01: Also synchronize inactive Geometry snapshot synchronously BEFORE awaiting refreshProjects
    // in case user switched to Lesson Deck Studio while this save was in flight.
    snapshotSyncCallback?.(targetProjectId, doc.id, targetRev, {
      dbRevision: res.data.revision,
      lastSavedRevision: targetRev,
    });

    broadcastProjectSaved(targetProjectId, res.data.revision);
    await get().refreshProjects('updatedAt', repo);
    return true;
  },

  saveAsNewProject: async (doc, newTitle, description, repo = defaultProjectRepository) => {
    const state = get();
    const clonedDoc = structuredClone(doc);
    clonedDoc.id = generateObjectId('doc');
    clonedDoc.metadata.title = newTitle.trim() || `${state.title} (Copy)`;

    set({ saveStatus: 'saving', saveError: null });
    const res = await repo.createProject({
      title: clonedDoc.metadata.title,
      description: description ?? state.description,
      document: clonedDoc,
    });

    if (!res.ok) {
      set({
        saveStatus: res.code === 'storage_unavailable' ? 'unavailable' : 'failed',
        saveError: res.message,
      });
      return false;
    }

    set({
      projectId: res.data.projectId,
      title: res.data.title,
      description: res.data.description,
      createdAt: res.data.createdAt,
      updatedAt: res.data.updatedAt,
      dbRevision: res.data.revision,
      currentRevision: 0,
      lastSavedRevision: 0,
      lastSavedAt: res.data.updatedAt,
      saveStatus: 'saved',
      saveError: null,
      conflict: null,
    });

    await get().refreshProjects('updatedAt', repo);
    return true;
  },

  saveDraftSnapshot: async (doc, repo = defaultProjectRepository) => {
    const state = get();
    if (state.currentRevision <= state.lastSavedRevision) return;
    await repo.saveRecoveryDraft({
      projectId: state.projectId,
      title: state.title,
      description: state.description,
      baseRevision: state.dbRevision,
      draftRevision: state.currentRevision,
      updatedAt: new Date().toISOString(),
      document: doc,
    });
  },

  checkRecoveryDraft: async (repo = defaultProjectRepository) => {
    const res = await repo.loadRecoveryDraft();
    if (!res.ok || !res.data) {
      set({ recoveryDraft: null });
      return null;
    }
    const draft = res.data;
    // Never offer an older draft over a newer saved version of the same project
    const saved = await repo.loadProject(draft.projectId);
    if (saved.ok && saved.data.revision > draft.baseRevision) {
      await repo.clearRecoveryDraft(draft.projectId);
      set({ recoveryDraft: null });
      return null;
    }
    set({ recoveryDraft: draft });
    return draft;
  },

  discardRecoveryDraft: async (repo = defaultProjectRepository) => {
    const draft = get().recoveryDraft;
    if (draft) {
      await repo.clearRecoveryDraft(draft.projectId);
    }
    set({ recoveryDraft: null });
  },

  downloadCurrentProject: (doc) => {
    const state = get();
    const content = serializeProjectFile(doc, {
      projectId: state.projectId,
      title: state.title,
      description: state.description,
      createdAt: state.createdAt,
      updatedAt: new Date().toISOString(),
      revision: state.dbRevision,
    });
    const filename = sanitizeProjectFilename(state.title);
    return { filename, content };
  },

  importProjectJson: (rawJson) => parseAndValidateProjectFile(rawJson),
}));
