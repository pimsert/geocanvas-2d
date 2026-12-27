import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_PROJECTS, type DemoProject } from '../../src/examples/demos';
import {
  createEmptyDocument,
  DEFAULT_POINT_STYLE,
  type GeoObjectDefinition,
} from '../../src/geometry/model/document';
import { createLessonSlide, type LessonDeck } from '../../src/persistence/lessonDeckFormat';
import type { UnifiedSaveResult } from '../../src/persistence/unifiedSave';
import { useDeckStore } from '../../src/stores/deckStore';
import { useDocumentStore } from '../../src/stores/documentStore';
import {
  abortLaunchTransaction,
  confirmDownloadAndContinue,
  getActiveLaunchTransaction,
  notifyTransactionSaveCompleted,
  requestExampleLaunch,
  resetExampleLauncherForTests,
} from '../../src/stores/exampleLauncher';
import { useProjectStore } from '../../src/stores/projectStore';
import { projectSaveKey, useSaveDestinationStore } from '../../src/stores/saveDestinationStore';
import {
  evaluateSaveVerification,
  type TargetSaveWorkflowOutcome,
} from '../../src/stores/saveWorkflow';
import { useUIStore } from '../../src/stores/uiStore';
import {
  clearSavedGeometrySnapshot,
  getSavedGeometrySnapshot,
  hasUnsavedGeometryChanges,
  isSavedGeometrySnapshotDirty,
  switchWorkspace,
  updateSavedGeometrySnapshotAfterSave,
} from '../../src/stores/workspaceManager';

function makePoint(id: string, name: string, x: number, y: number): GeoObjectDefinition {
  return {
    id,
    name,
    kind: 'free_point',
    parents: [],
    x,
    y,
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_POINT_STYLE },
  };
}

function resetAllStores(): void {
  resetExampleLauncherForTests();
  clearSavedGeometrySnapshot();
  const emptyDoc = createEmptyDocument('en');
  useDocumentStore.setState({
    document: emptyDoc,
    undoStack: [],
    redoStack: [],
  });
  useProjectStore.setState({
    projectId: 'proj_initial',
    title: 'Initial Project',
    description: '',
    createdAt: '2026-12-26T00:00:00.000Z',
    updatedAt: '2026-12-26T00:00:00.000Z',
    currentRevision: 0,
    lastSavedRevision: 0,
    dbRevision: 0,
    saveStatus: 'saved',
    saveError: null,
    lastSavedAt: null,
    conflict: null,
  });
  useUIStore.setState({
    activeWorkspace: 'geometry',
    activeTool: 'select',
    selectedId: null,
    selectedIds: [],
    locale: 'en',
    presentationMode: false,
    helpOpen: false,
    unifiedSaveOpen: false,
    unifiedSaveMode: 'save',
    unifiedSaveTargetScope: 'active',
    unifiedSaveRequestId: null,
    pendingGuardAction: null,
  });
  useDeckStore.setState({
    activeDeck: null,
    activeSlideIndex: 0,
    saveStatus: 'saved',
  });
  useSaveDestinationStore.setState({
    targets: {},
    notice: null,
  });
}

function makeDirtyGeometry(opts?: { savedBefore?: boolean; deleteAllAfter?: boolean }): void {
  const doc = createEmptyDocument('en');
  if (!opts?.deleteAllAfter) {
    doc.objects['p_user'] = makePoint('p_user', 'U', 2, 3);
    doc.constructionOrder = ['p_user'];
  }
  useDocumentStore.setState({ document: doc, undoStack: [], redoStack: [] });
  useProjectStore.setState({
    projectId: 'proj_user_work',
    title: 'User Work',
    dbRevision: opts?.savedBefore ? 2 : 0,
    currentRevision: 3,
    lastSavedRevision: opts?.savedBefore ? 2 : 0,
    saveStatus: 'unsaved',
    lastSavedAt: opts?.savedBefore ? '2026-12-26T00:00:00.000Z' : null,
  });
}

function attachActiveDeck(dirty = true): LessonDeck {
  const slideDoc = createEmptyDocument('en');
  slideDoc.objects['p_slide1'] = makePoint('p_slide1', 'S1', -1, 1);
  slideDoc.constructionOrder = ['p_slide1'];
  const slide = createLessonSlide({ title: 'Slide 1', document: slideDoc });
  const deck: LessonDeck = {
    deckId: 'deck_1',
    title: 'My Lesson Deck',
    description: '',
    createdAt: '2026-12-26T00:00:00.000Z',
    updatedAt: '2026-12-26T00:00:00.000Z',
    revision: 1,
    slides: [slide],
  };
  useDeckStore.setState({
    activeDeck: deck,
    activeSlideIndex: 0,
    saveStatus: dirty ? 'unsaved' : 'saved',
  });
  return deck;
}

describe('Phase A8.3a — Safe Example Launch Foundation', () => {
  beforeEach(() => {
    resetAllStores();
  });

  // ---------------------------------------------------------------------------
  // D. Save Outcomes (FR03 & S02)
  // ---------------------------------------------------------------------------
  describe('evaluateSaveVerification (FR03 / S02)', () => {
    it('verifies library-only save', () => {
      const res = evaluateSaveVerification(
        { file: { status: 'skipped' }, library: { status: 'saved' } },
        { saveToFile: false, saveToLibrary: true }
      );
      expect(res.verified).toBe(true);
      expect(res.kind).toBe('verified');
      expect(res.libraryPersisted).toBe(true);
    });

    it('verifies file-only File System Access save (file_picker and file_handle)', () => {
      const picker = evaluateSaveVerification(
        { file: { status: 'saved', method: 'file_picker' }, library: { status: 'skipped' } },
        { saveToFile: true, saveToLibrary: false }
      );
      expect(picker.verified).toBe(true);
      expect(picker.fileDurablyPersisted).toBe(true);

      const handle = evaluateSaveVerification(
        { file: { status: 'saved', method: 'file_handle' }, library: { status: 'skipped' } },
        { saveToFile: true, saveToLibrary: false }
      );
      expect(handle.verified).toBe(true);
      expect(handle.fileDurablyPersisted).toBe(true);
    });

    it('treats download-only fallback as NOT independently verified (S02)', () => {
      const dlOnly = evaluateSaveVerification(
        { file: { status: 'saved', method: 'download' }, library: { status: 'skipped' } },
        { saveToFile: true, saveToLibrary: false }
      );
      expect(dlOnly.verified).toBe(false);
      expect(dlOnly.kind).toBe('download_only');
      expect(dlOnly.downloadInitiatedOnly).toBe(true);
    });

    it('verifies combined Library + Download save because IndexedDB persistence is verified', () => {
      const combined = evaluateSaveVerification(
        { file: { status: 'saved', method: 'download' }, library: { status: 'saved' } },
        { saveToFile: true, saveToLibrary: true }
      );
      expect(combined.verified).toBe(true);
      expect(combined.kind).toBe('verified');
      expect(combined.libraryPersisted).toBe(true);
    });

    it('rejects partial success, cancellation, failure, permission expiry, and zero destinations', () => {
      expect(
        evaluateSaveVerification(
          { file: { status: 'cancelled' }, library: { status: 'saved' } },
          { saveToFile: true, saveToLibrary: true }
        )
      ).toMatchObject({ verified: false, kind: 'partial' });

      expect(
        evaluateSaveVerification(
          { file: { status: 'failed' }, library: { status: 'saved' } },
          { saveToFile: true, saveToLibrary: true }
        )
      ).toMatchObject({ verified: false, kind: 'partial' });

      expect(
        evaluateSaveVerification(
          { file: { status: 'cancelled' }, library: { status: 'skipped' } },
          { saveToFile: true, saveToLibrary: false }
        )
      ).toMatchObject({ verified: false, kind: 'cancelled' });

      expect(
        evaluateSaveVerification(
          {
            file: { status: 'saved', method: 'file_handle', permissionExpired: true },
            library: { status: 'skipped' },
          },
          { saveToFile: true, saveToLibrary: false }
        )
      ).toMatchObject({ verified: false, kind: 'failed' });

      expect(
        evaluateSaveVerification(
          { file: { status: 'skipped' }, library: { status: 'skipped' } },
          { saveToFile: false, saveToLibrary: false }
        )
      ).toMatchObject({ verified: false, kind: 'failed' });
    });
  });

  // ---------------------------------------------------------------------------
  // A. Entry Points & Validation (FR01)
  // ---------------------------------------------------------------------------
  describe('Entry points & candidate validation', () => {
    it('rejects invalid demo ID without mutating active workspace', () => {
      makeDirtyGeometry();
      const res = requestExampleLaunch('demo-does-not-exist', { source: 'header' });
      expect(res.status).toBe('invalid_demo');
      expect(useDocumentStore.getState().document.objects['p_user']).toBeDefined();
      expect(useUIStore.getState().pendingGuardAction).toBeNull();
    });

    it('rejects throwing demo.build() and invalid schema before any guard or mutation', () => {
      makeDirtyGeometry();
      const brokenDemos: DemoProject[] = [
        {
          id: 'demo-throws',
          titleTh: 'พัง',
          titleEn: 'Throws',
          build: () => {
            throw new Error('boom');
          },
        },
        {
          id: 'demo-bad-schema',
          titleTh: 'ไม่ถูกต้อง',
          titleEn: 'Bad Schema',
          build: () => ({ schemaVersion: 999 } as unknown as ReturnType<DemoProject['build']>),
        },
      ];

      expect(
        requestExampleLaunch('demo-throws', { source: 'library_template', demos: brokenDemos }).status
      ).toBe('invalid_document');
      expect(
        requestExampleLaunch('demo-bad-schema', { source: 'tutorial', demos: brokenDemos }).status
      ).toBe('invalid_document');
      expect(useDocumentStore.getState().document.objects['p_user']).toBeDefined();
      expect(useUIStore.getState().pendingGuardAction).toBeNull();
    });

    it('blocks launches while Presentation Mode is active', () => {
      useUIStore.setState({ presentationMode: true });
      const res = requestExampleLaunch(DEMO_PROJECTS[0]!.id, { source: 'tutorial' });
      expect(res.status).toBe('blocked_presentation');
    });
  });

  // ---------------------------------------------------------------------------
  // B. Geometry Studio & Dirty-State S01 + Clean Identity S04
  // ---------------------------------------------------------------------------
  describe('Geometry Studio flows, S01 dirty-state & S04 identity', () => {
    it('loads cleanly on empty canvas with fresh identity and no inherited save destination (S04)', () => {
      const prevProjectId = useProjectStore.getState().projectId;
      useSaveDestinationStore.getState().recordSave(projectSaveKey(prevProjectId), {
        filename: 'OldSaved',
        saveToFile: false,
        saveToLibrary: true,
        fileHandle: null,
        fileStatus: 'skipped',
        libraryStatus: 'saved',
      });

      const onResetViewport = vi.fn();
      const onLoaded = vi.fn();
      const res = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        onResetViewport,
        onLoaded,
      });

      expect(res.status).toBe('loaded');
      expect(onResetViewport).toHaveBeenCalledTimes(1);
      expect(onLoaded).toHaveBeenCalledTimes(1);

      const ps = useProjectStore.getState();
      expect(ps.projectId).not.toBe(prevProjectId);
      expect(ps.dbRevision).toBe(0);
      expect(ps.lastSavedAt).toBeNull();
      expect(ps.currentRevision).toBe(0);
      expect(ps.lastSavedRevision).toBe(0);
      // No inherited save destination -> Ctrl+S cannot overwrite old project
      expect(useSaveDestinationStore.getState().getTarget(projectSaveKey(ps.projectId))).toBeUndefined();

      // Loading a second demo immediately while unmodified does NOT false-trigger dirty guard
      const res2 = requestExampleLaunch('demo-triangle-circumcircle', { source: 'library_template' });
      expect(res2.status).toBe('loaded');

      // Subsequent edit marks example dirty
      useProjectStore.getState().markDirty();
      const res3 = requestExampleLaunch('demo-euler-line', { source: 'tutorial' });
      expect(res3.status).toBe('guard_opened');
    });

    it('S01: protects delete-all-objects on a previously saved project while keeping fresh empty canvas clean', () => {
      // Fresh empty canvas from New Canvas (saved: false, rev 0, 0 objects) -> clean
      expect(
        hasUnsavedGeometryChanges({
          currentRevision: 0,
          lastSavedRevision: -1,
          dbRevision: 0,
          objectCount: 0,
        })
      ).toBe(false);

      // Previously saved project where user deleted all objects -> DIRTY
      makeDirtyGeometry({ savedBefore: true, deleteAllAfter: true });
      expect(Object.keys(useDocumentStore.getState().document.objects)).toHaveLength(0);

      const res = requestExampleLaunch('demo-euler-line', { source: 'header' });
      expect(res.status).toBe('guard_opened');
      expect(useUIStore.getState().pendingGuardAction).not.toBeNull();
    });

    it('handles dirty Cancel and Discard accurately', () => {
      makeDirtyGeometry();
      const res = requestExampleLaunch('demo-euler-line', { source: 'header' });
      expect(res.status).toBe('guard_opened');

      // Cancel preserves work
      const guard = useUIStore.getState().pendingGuardAction!;
      useUIStore.getState().setPendingGuardAction(null);
      guard.onCancel?.();
      expect(useDocumentStore.getState().document.objects['p_user']).toBeDefined();
      expect(getActiveLaunchTransaction()).toBeNull();

      // Retry and Discard loads demo
      const res2 = requestExampleLaunch('demo-euler-line', { source: 'header' });
      expect(res2.status).toBe('guard_opened');
      const guard2 = useUIStore.getState().pendingGuardAction!;
      useUIStore.getState().setPendingGuardAction(null);
      guard2.onDiscard();
      expect(useDocumentStore.getState().document.objects['p_user']).toBeUndefined();
      expect(Object.keys(useDocumentStore.getState().document.objects).length).toBeGreaterThan(0);
    });

    it('executes verified Save-then-Continue and blocks failed/rejected Save', async () => {
      makeDirtyGeometry();

      // Failed save (rejected promise) keeps user work intact
      const resFail = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        saveActiveGeometryFn: async () => {
          throw new Error('disk full');
        },
      });
      expect(resFail.status).toBe('guard_opened');
      await useUIStore.getState().pendingGuardAction!.onSave?.();
      expect(useDocumentStore.getState().document.objects['p_user']).toBeDefined();
      expect(getActiveLaunchTransaction()).toBeNull();

      // Verified silent save loads example exactly once
      const onLoaded = vi.fn();
      const resOk = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        onLoaded,
        saveActiveGeometryFn: async () => ({
          kind: 'completed',
          result: { file: { status: 'skipped' }, library: { status: 'saved' } },
          requested: { saveToFile: false, saveToLibrary: true },
          verification: evaluateSaveVerification(
            { file: { status: 'skipped' }, library: { status: 'saved' } },
            { saveToFile: false, saveToLibrary: true }
          ),
          targetProjectId: 'proj_user_work',
          savedRevision: 3,
        }),
      });
      expect(resOk.status).toBe('guard_opened');
      await useUIStore.getState().pendingGuardAction!.onSave?.();
      expect(onLoaded).toHaveBeenCalledTimes(1);
      expect(useDocumentStore.getState().document.objects['p_user']).toBeUndefined();
    });

    it('S02: holds download-only save for explicit confirmation before loading example', async () => {
      makeDirtyGeometry();
      const onLoaded = vi.fn();
      const res = requestExampleLaunch('demo-euler-line', {
        source: 'tutorial',
        onLoaded,
        saveActiveGeometryFn: async () => ({ kind: 'dialog_opened' }),
      });
      expect(res.status).toBe('guard_opened');
      if (res.status !== 'guard_opened') return;

      await useUIStore.getState().pendingGuardAction!.onSave?.();
      expect(getActiveLaunchTransaction()?.state).toBe('awaiting_save_dialog');

      const dlResult: UnifiedSaveResult = {
        file: { status: 'saved', method: 'download', filename: 'work.thaigeo' },
        library: { status: 'skipped' },
      };
      const cont = notifyTransactionSaveCompleted({
        requestId: res.requestId,
        targetProjectId: 'proj_user_work',
        savedRevision: 3,
        verification: evaluateSaveVerification(dlResult, { saveToFile: true, saveToLibrary: false }),
        result: dlResult,
        requested: { saveToFile: true, saveToLibrary: false },
      });

      expect(cont).toEqual({ continued: false, reason: 'download_confirmation_required' });
      expect(onLoaded).not.toHaveBeenCalled();
      expect(useDocumentStore.getState().document.objects['p_user']).toBeDefined();

      // Explicit confirmation proceeds
      expect(confirmDownloadAndContinue(res.requestId)).toBe(true);
      expect(onLoaded).toHaveBeenCalledTimes(1);
      // At-most-once: second confirmation is a no-op
      expect(confirmDownloadAndContinue(res.requestId)).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // C. Lesson Deck Studio Safety (FR04)
  // ---------------------------------------------------------------------------
  describe('Lesson Deck Studio safety & inactive Geometry snapshot (FR04)', () => {
    it('switches cleanly when inactive Geometry snapshot is clean and preserves unsaved Lesson Deck', () => {
      attachActiveDeck(true);
      switchWorkspace('deck');
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(isSavedGeometrySnapshotDirty()).toBe(false);

      const res = requestExampleLaunch('demo-euler-line', { source: 'header' });
      expect(res.status).toBe('loaded');
      expect(useUIStore.getState().activeWorkspace).toBe('geometry');

      // Returning to Deck Studio restores intact unsaved deck & slide
      switchWorkspace('deck');
      expect(useDeckStore.getState().activeDeck?.deckId).toBe('deck_1');
      expect(useDeckStore.getState().saveStatus).toBe('unsaved');
      expect(useDocumentStore.getState().document.objects['p_slide1']).toBeDefined();
    });

    it('guards dirty inactive Geometry snapshot WITHOUT switching workspace on Cancel or Save Failure', async () => {
      makeDirtyGeometry();
      attachActiveDeck(true);
      switchWorkspace('deck');
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(isSavedGeometrySnapshotDirty()).toBe(true);

      // 1. Cancel leaves user in Deck Studio on Slide 1
      const resCancel = requestExampleLaunch('demo-euler-line', { source: 'tutorial' });
      expect(resCancel.status).toBe('guard_opened');
      if (resCancel.status !== 'guard_opened') return;
      expect(resCancel.guardScope).toBe('geometry_snapshot');
      expect(useUIStore.getState().activeWorkspace).toBe('deck');

      const guard1 = useUIStore.getState().pendingGuardAction!;
      useUIStore.getState().setPendingGuardAction(null);
      guard1.onCancel?.();
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(useDocumentStore.getState().document.objects['p_slide1']).toBeDefined();
      expect(getSavedGeometrySnapshot()?.document.objects['p_user']).toBeDefined();

      // 2. Snapshot Save failure leaves user in Deck Studio without touching deckStore
      const resFail = requestExampleLaunch('demo-euler-line', {
        source: 'tutorial',
        saveGeometrySnapshotFn: async (snap) => ({
          kind: 'completed',
          result: { file: { status: 'failed', message: 'err' }, library: { status: 'skipped' } },
          requested: { saveToFile: true, saveToLibrary: false },
          verification: evaluateSaveVerification(
            { file: { status: 'failed' }, library: { status: 'skipped' } },
            { saveToFile: true, saveToLibrary: false }
          ),
          targetProjectId: snap.projectId,
          savedRevision: snap.currentRevision,
        }),
      });
      expect(resFail.status).toBe('guard_opened');
      await useUIStore.getState().pendingGuardAction!.onSave?.();
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(useDeckStore.getState().saveStatus).toBe('unsaved');
      expect(useDocumentStore.getState().document.objects['p_slide1']).toBeDefined();

      // 3. Verified Snapshot Save switches to Geometry Studio, loads demo, preserves Deck
      const resSave = requestExampleLaunch('demo-euler-line', {
        source: 'tutorial',
        saveGeometrySnapshotFn: async (snap) => ({
          kind: 'completed',
          result: { file: { status: 'skipped' }, library: { status: 'saved' } },
          requested: { saveToFile: false, saveToLibrary: true },
          verification: evaluateSaveVerification(
            { file: { status: 'skipped' }, library: { status: 'saved' } },
            { saveToFile: false, saveToLibrary: true }
          ),
          targetProjectId: snap.projectId,
          savedRevision: snap.currentRevision,
        }),
      });
      expect(resSave.status).toBe('guard_opened');
      await useUIStore.getState().pendingGuardAction!.onSave?.();
      expect(useUIStore.getState().activeWorkspace).toBe('geometry');
      expect(useDocumentStore.getState().document.objects['p_user']).toBeUndefined();

      // Switch back to Deck Studio -> intact unsaved slide
      switchWorkspace('deck');
      expect(useDeckStore.getState().activeDeck?.deckId).toBe('deck_1');
      expect(useDeckStore.getState().saveStatus).toBe('unsaved');
      expect(useDocumentStore.getState().document.objects['p_slide1']).toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // E. Transaction Safety, Race Conditions & S03/S05
  // ---------------------------------------------------------------------------
  describe('Transaction safety, stale completions & race conditions (S03 / S05)', () => {
    it('rejects overlapping launch requests while a save is in progress', async () => {
      makeDirtyGeometry();
      let resolveSave!: (v: TargetSaveWorkflowOutcome) => void;
      const pendingPromise = new Promise<TargetSaveWorkflowOutcome>((r) => {
        resolveSave = r;
      });

      const res1 = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        saveActiveGeometryFn: () => pendingPromise,
      });
      expect(res1.status).toBe('guard_opened');

      const saveTask = useUIStore.getState().pendingGuardAction!.onSave?.();
      expect(getActiveLaunchTransaction()?.state).toBe('saving_silent');

      // Overlapping launch request is deterministically rejected with 'busy'
      const res2 = requestExampleLaunch('demo-triangle-circumcircle', { source: 'library_template' });
      expect(res2.status).toBe('busy');

      resolveSave({
        kind: 'completed',
        result: { file: { status: 'skipped' }, library: { status: 'saved' } },
        requested: { saveToFile: false, saveToLibrary: true },
        verification: evaluateSaveVerification(
          { file: { status: 'skipped' }, library: { status: 'saved' } },
          { saveToFile: false, saveToLibrary: true }
        ),
        targetProjectId: 'proj_user_work',
        savedRevision: 3,
      });
      await saveTask;
      expect(getActiveLaunchTransaction()).toBeNull();
    });

    it('blocks stale save completion, mid-save edits, workspace switches, and Presentation Mode (S03/S05)', async () => {
      makeDirtyGeometry();
      const res = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        saveActiveGeometryFn: async () => ({ kind: 'dialog_opened' }),
      });
      expect(res.status).toBe('guard_opened');
      if (res.status !== 'guard_opened') return;

      await useUIStore.getState().pendingGuardAction!.onSave?.();

      // Stale requestId is ignored
      const stale = notifyTransactionSaveCompleted({
        requestId: res.requestId + 999,
        targetProjectId: 'proj_user_work',
        savedRevision: 3,
        verification: evaluateSaveVerification(
          { file: { status: 'skipped' }, library: { status: 'saved' } },
          { saveToFile: false, saveToLibrary: true }
        ),
        result: { file: { status: 'skipped' }, library: { status: 'saved' } },
        requested: { saveToFile: false, saveToLibrary: true },
      });
      expect(stale).toEqual({ continued: false, reason: 'stale' });

      // Mid-save document edit invalidates continuation
      useProjectStore.getState().markDirty(); // currentRevision becomes 4 !== 3
      const edited = notifyTransactionSaveCompleted({
        requestId: res.requestId,
        targetProjectId: 'proj_user_work',
        savedRevision: 3,
        verification: evaluateSaveVerification(
          { file: { status: 'skipped' }, library: { status: 'saved' } },
          { saveToFile: false, saveToLibrary: true }
        ),
        result: { file: { status: 'skipped' }, library: { status: 'saved' } },
        requested: { saveToFile: false, saveToLibrary: true },
      });
      expect(edited).toEqual({ continued: false, reason: 'precondition_failed' });
      expect(useDocumentStore.getState().document.objects['p_user']).toBeDefined();

      // Presentation Mode entered during pending request blocks commit
      makeDirtyGeometry();
      const resPres = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        saveActiveGeometryFn: async () => ({ kind: 'dialog_opened' }),
      });
      if (resPres.status !== 'guard_opened') return;
      await useUIStore.getState().pendingGuardAction!.onSave?.();
      useUIStore.setState({ presentationMode: true });
      const blocked = notifyTransactionSaveCompleted({
        requestId: resPres.requestId,
        targetProjectId: 'proj_user_work',
        savedRevision: 3,
        verification: evaluateSaveVerification(
          { file: { status: 'skipped' }, library: { status: 'saved' } },
          { saveToFile: false, saveToLibrary: true }
        ),
        result: { file: { status: 'skipped' }, library: { status: 'saved' } },
        requested: { saveToFile: false, saveToLibrary: true },
      });
      expect(blocked).toEqual({ continued: false, reason: 'precondition_failed' });
      expect(useDocumentStore.getState().document.objects['p_user']).toBeDefined();
    });

    it('S03: updateSavedGeometrySnapshotAfterSave rejects mismatched projectId', () => {
      makeDirtyGeometry();
      switchWorkspace('deck');
      expect(
        updateSavedGeometrySnapshotAfterSave('proj_different', 3, {
          dbRevision: 9,
          lastSavedRevision: 3,
        })
      ).toBe(false);
      expect(getSavedGeometrySnapshot()?.dbRevision).toBe(0);

      expect(
        updateSavedGeometrySnapshotAfterSave('proj_user_work', 3, {
          dbRevision: 5,
          lastSavedRevision: 3,
        })
      ).toBe(true);
      expect(getSavedGeometrySnapshot()?.dbRevision).toBe(5);
      expect(isSavedGeometrySnapshotDirty()).toBe(false);
    });

    it('abortLaunchTransaction with wrong requestId does not abort current transaction', () => {
      makeDirtyGeometry();
      const res = requestExampleLaunch('demo-euler-line', { source: 'header' });
      expect(res.status).toBe('guard_opened');
      if (res.status !== 'guard_opened') return;

      abortLaunchTransaction(res.requestId + 42);
      expect(getActiveLaunchTransaction()?.requestId).toBe(res.requestId);

      abortLaunchTransaction(res.requestId);
      expect(getActiveLaunchTransaction()).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------
  // H01–H05 Hardening Tests
  // ---------------------------------------------------------------------------
  describe('H01–H05 Hardening — Atomic Commit, Revision Isolation, H04 Single-Request, H05 Both Dirty', () => {
    it('H01: isolates optional post-load UI callback exceptions from completed core document commit', () => {
      const res = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        onResetViewport: () => {
          throw new Error('viewport callback failed');
        },
        onLoaded: () => {
          throw new Error('ui callback failed');
        },
      });
      expect(res.status).toBe('loaded');
      expect(getActiveLaunchTransaction()).toBeNull();
      expect(Object.keys(useDocumentStore.getState().document.objects).length).toBeGreaterThan(0);
    });

    it('H01: marks transaction aborted (not completed) if core document commit throws', () => {
      const origLoad = useDocumentStore.getState().loadDocument;
      useDocumentStore.setState({
        loadDocument: () => {
          throw new Error('store write failed');
        },
      });
      try {
        const res = requestExampleLaunch('demo-euler-line', { source: 'header' });
        expect(res.status).toBe('invalid_document');
        expect(getActiveLaunchTransaction()).toBeNull();
      } finally {
        useDocumentStore.setState({ loadDocument: origLoad });
      }
    });

    it('H03: covers download+failed library, library fail+verified file, cancel after download, and stale download confirm', async () => {
      expect(
        evaluateSaveVerification(
          { file: { status: 'saved', method: 'download' }, library: { status: 'failed' } },
          { saveToFile: true, saveToLibrary: true }
        )
      ).toMatchObject({ verified: false, kind: 'partial' });

      expect(
        evaluateSaveVerification(
          { file: { status: 'saved', method: 'file_picker' }, library: { status: 'failed' } },
          { saveToFile: true, saveToLibrary: true }
        )
      ).toMatchObject({ verified: false, kind: 'partial' });

      // Cancel after download-only leaves user work untouched & invalidates stale confirmation
      makeDirtyGeometry();
      const res = requestExampleLaunch('demo-euler-line', {
        source: 'tutorial',
        saveActiveGeometryFn: async () => ({ kind: 'dialog_opened' }),
      });
      if (res.status !== 'guard_opened') return;
      await useUIStore.getState().pendingGuardAction!.onSave?.();

      const dlResult: UnifiedSaveResult = {
        file: { status: 'saved', method: 'download', filename: 'work.thaigeo' },
        library: { status: 'skipped' },
      };
      const cont = notifyTransactionSaveCompleted({
        requestId: res.requestId,
        targetProjectId: 'proj_user_work',
        savedRevision: 3,
        verification: evaluateSaveVerification(dlResult, { saveToFile: true, saveToLibrary: false }),
        result: dlResult,
        requested: { saveToFile: true, saveToLibrary: false },
      });
      expect(cont).toEqual({ continued: false, reason: 'download_confirmation_required' });

      abortLaunchTransaction(res.requestId);
      expect(confirmDownloadAndContinue(res.requestId)).toBe(false);
      expect(useDocumentStore.getState().document.objects['p_user']).toBeDefined();
    });

    it('H04: enforces single-active-request during awaiting_guard_decision and at-most-once on double Discard/Save', async () => {
      makeDirtyGeometry();
      const onLoaded = vi.fn();
      const res1 = requestExampleLaunch('demo-euler-line', { source: 'header', onLoaded });
      expect(res1.status).toBe('guard_opened');

      // Repeated same demo, different demo, and different launcher source are all rejected with 'busy'
      expect(requestExampleLaunch('demo-euler-line', { source: 'header' }).status).toBe('busy');
      expect(requestExampleLaunch('demo-triangle-circumcircle', { source: 'header' }).status).toBe('busy');
      expect(requestExampleLaunch('demo-triangle-circumcircle', { source: 'library_template' }).status).toBe('busy');

      // Guard still belongs to the first demo
      expect(getActiveLaunchTransaction()?.demoId).toBe('demo-euler-line');

      // Double-click Discard executes at-most-once
      const guard = useUIStore.getState().pendingGuardAction!;
      useUIStore.getState().setPendingGuardAction(null);
      guard.onDiscard();
      guard.onDiscard();
      expect(onLoaded).toHaveBeenCalledTimes(1);
    });

    it('H05: preserves both dirty workspaces & non-default active Slide 2 across Cancel, Save Failure, Save Success & Discard', async () => {
      // 1. Dirty Geometry Studio with undo history & save destination
      makeDirtyGeometry();
      useSaveDestinationStore.getState().recordSave(projectSaveKey('proj_user_work'), {
        filename: 'GeomWork',
        saveToFile: false,
        saveToLibrary: true,
        fileHandle: null,
        fileStatus: 'skipped',
        libraryStatus: 'saved',
      });

      // 2. Create 2-slide dirty Lesson Deck and select non-default Slide 2 (index 1)
      const s1Doc = createEmptyDocument('en');
      s1Doc.objects['p_s1'] = makePoint('p_s1', 'S1', 0, 0);
      s1Doc.constructionOrder = ['p_s1'];
      const s2Doc = createEmptyDocument('en');
      s2Doc.objects['p_s2'] = makePoint('p_s2', 'S2', 4, -2);
      s2Doc.constructionOrder = ['p_s2'];
      const deck: LessonDeck = {
        deckId: 'deck_two_slides',
        title: 'Two Slide Deck',
        description: '',
        createdAt: '2026-12-26T00:00:00.000Z',
        updatedAt: '2026-12-26T00:00:00.000Z',
        revision: 2,
        slides: [
          createLessonSlide({ title: 'Slide 1', document: s1Doc }),
          createLessonSlide({ title: 'Slide 2', document: s2Doc }),
        ],
      };
      useDeckStore.setState({
        activeDeck: deck,
        activeSlideIndex: 1,
        saveStatus: 'unsaved',
      });
      switchWorkspace('deck');
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(useDeckStore.getState().activeSlideIndex).toBe(1);
      expect(useDocumentStore.getState().document.objects['p_s2']).toBeDefined();

      // 3. Cancel preserves Slide 2, dirty deck, dirty Geometry snapshot, and save destination
      const rCancel = requestExampleLaunch('demo-euler-line', { source: 'tutorial' });
      expect(rCancel.status).toBe('guard_opened');
      const gCancel = useUIStore.getState().pendingGuardAction!;
      useUIStore.getState().setPendingGuardAction(null);
      gCancel.onCancel?.();

      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(useDeckStore.getState().activeSlideIndex).toBe(1);
      expect(useDeckStore.getState().saveStatus).toBe('unsaved');
      expect(useDocumentStore.getState().document.objects['p_s2']).toBeDefined();
      expect(getSavedGeometrySnapshot()?.document.objects['p_user']).toBeDefined();
      expect(isSavedGeometrySnapshotDirty()).toBe(true);
      expect(useSaveDestinationStore.getState().getTarget(projectSaveKey('proj_user_work'))).toBeDefined();

      // 4. Snapshot Save Failure preserves everything identically
      const rFail = requestExampleLaunch('demo-euler-line', {
        source: 'tutorial',
        saveGeometrySnapshotFn: async (snap) => ({
          kind: 'completed',
          result: { file: { status: 'skipped' }, library: { status: 'failed', message: 'quota' } },
          requested: { saveToFile: false, saveToLibrary: true },
          verification: evaluateSaveVerification(
            { file: { status: 'skipped' }, library: { status: 'failed' } },
            { saveToFile: false, saveToLibrary: true }
          ),
          targetProjectId: snap.projectId,
          savedRevision: snap.currentRevision,
        }),
      });
      expect(rFail.status).toBe('guard_opened');
      await useUIStore.getState().pendingGuardAction!.onSave?.();
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(useDeckStore.getState().activeSlideIndex).toBe(1);
      expect(useDeckStore.getState().saveStatus).toBe('unsaved');
      expect(useDocumentStore.getState().document.objects['p_s2']).toBeDefined();

      // 5. Snapshot Save Success switches to Geometry Studio, loads demo, and returning restores Slide 2!
      const rSave = requestExampleLaunch('demo-euler-line', {
        source: 'tutorial',
        saveGeometrySnapshotFn: async (snap) => ({
          kind: 'completed',
          result: { file: { status: 'skipped' }, library: { status: 'saved' } },
          requested: { saveToFile: false, saveToLibrary: true },
          verification: evaluateSaveVerification(
            { file: { status: 'skipped' }, library: { status: 'saved' } },
            { saveToFile: false, saveToLibrary: true }
          ),
          targetProjectId: snap.projectId,
          savedRevision: snap.currentRevision,
        }),
      });
      expect(rSave.status).toBe('guard_opened');
      await useUIStore.getState().pendingGuardAction!.onSave?.();
      expect(useUIStore.getState().activeWorkspace).toBe('geometry');
      expect(useDeckStore.getState().saveStatus).toBe('unsaved'); // Deck was NOT overwritten/persisted!

      // Return to Lesson Deck -> Slide 2 (index 1) & its object are completely intact
      switchWorkspace('deck');
      expect(useDeckStore.getState().activeSlideIndex).toBe(1);
      expect(useDocumentStore.getState().document.objects['p_s2']).toBeDefined();
      expect(useDeckStore.getState().saveStatus).toBe('unsaved');
    });

    it('H02: workspace change during pending save blocks stale continuation without corrupting active workspace', async () => {
      makeDirtyGeometry();
      attachActiveDeck(true);
      const res = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        saveActiveGeometryFn: async () => ({ kind: 'dialog_opened' }),
      });
      if (res.status !== 'guard_opened') return;
      await useUIStore.getState().pendingGuardAction!.onSave?.();

      // User switches to Deck Studio before save completes
      switchWorkspace('deck');
      const cont = notifyTransactionSaveCompleted({
        requestId: res.requestId,
        targetProjectId: 'proj_user_work',
        savedRevision: 3,
        verification: evaluateSaveVerification(
          { file: { status: 'skipped' }, library: { status: 'saved' } },
          { saveToFile: false, saveToLibrary: true }
        ),
        result: { file: { status: 'skipped' }, library: { status: 'saved' } },
        requested: { saveToFile: false, saveToLibrary: true },
      });
      expect(cont).toEqual({ continued: false, reason: 'precondition_failed' });
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(useDocumentStore.getState().document.objects['p_slide1']).toBeDefined();
    });
  });
});
