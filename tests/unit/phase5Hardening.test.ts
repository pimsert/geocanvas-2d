import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createEmptyDocument } from '../../src/geometry/model/document';
import { createIsolatedDatabase } from '../../src/persistence/database';
import { ProjectRepository } from '../../src/persistence/projectRepository';
import { useProjectStore } from '../../src/stores/projectStore';

describe('Subphase 6A: Phase 5 Hardening — In-Flight Save Race Isolation', () => {
  it('A2: an in-flight async save from Project A cannot overwrite Project B state when switching projects mid-save', async () => {
    const repo = new ProjectRepository(createIsolatedDatabase(`Phase5Hardening_${Date.now()}`));
    const docA = createEmptyDocument('en');
    docA.metadata.title = 'Project A';

    useProjectStore.getState().setActiveProjectState({
      projectId: 'proj_A',
      title: 'Project A',
      description: '',
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      dbRevision: 0,
      saved: false,
    });

    // Start async save for Project A, then immediately switch active project to Project B before it resolves
    const savePromise = useProjectStore.getState().saveCurrentProject(docA, { repo });
    useProjectStore.getState().setActiveProjectState({
      projectId: 'proj_B',
      title: 'Project B',
      description: 'Second project',
      createdAt: '2026-12-12T00:01:00.000Z',
      updatedAt: '2026-12-12T00:01:00.000Z',
      dbRevision: 5,
      saved: false,
    });

    const ok = await savePromise;
    expect(ok).toBe(true);

    // Project B's active state must remain untouched (projectId = proj_B, dbRevision = 5, saveStatus = 'unsaved')
    const after = useProjectStore.getState();
    expect(after.projectId).toBe('proj_B');
    expect(after.dbRevision).toBe(5);
    expect(after.saveStatus).toBe('unsaved');

    // Meanwhile Project A was still safely saved in IndexedDB under proj_A
    const loadedA = await repo.loadProject('proj_A');
    expect(loadedA.ok).toBe(true);
    if (loadedA.ok) expect(loadedA.data.revision).toBe(1);
  });
});
