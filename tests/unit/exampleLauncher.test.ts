import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_PROJECTS, type DemoProject } from '../../src/examples/demos';
import {
  createEmptyDocument,
  DEFAULT_POINT_STYLE,
  type GeoObjectDefinition,
} from '../../src/geometry/model/document';
import { createLessonSlide, type LessonDeck } from '../../src/persistence/lessonDeckFormat';
import type { ProjectRepository } from '../../src/persistence/projectRepository';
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
import {
  hasInFlightBackgroundAutosave,
  runBackgroundAutosave,
  useProjectStore,
} from '../../src/stores/projectStore';
import { projectSaveKey, useSaveDestinationStore } from '../../src/stores/saveDestinationStore';
import {
  evaluateSaveVerification,
  saveActiveGeometryForTransaction,
  saveGeometrySnapshotForTransaction,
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
    unifiedSaveReturnFocusSelector: null,
    unifiedSaveReturnFocusFallbackSelector: null,
    autosaveSuspended: false,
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

  // ---------------------------------------------------------------------------
  // V01–V03 Independent Source Review Follow-up Tests
  // ---------------------------------------------------------------------------
  describe('V01–V03 — Core Commit Atomicity, Target Document Identity & Real Save Mocks', () => {
    it('V01: restores original Geometry document, project identity, history & save destination when a core mutation throws mid-commit', () => {
      makeDirtyGeometry({ savedBefore: true });
      const origDocId = useDocumentStore.getState().document.id;
      const fakeCmd = {
        description: 'add point',
        execute: () => ({ ok: true }),
        undo: () => ({ ok: true }),
      };
      useDocumentStore.setState({ undoStack: [fakeCmd as never], redoStack: [] });
      useSaveDestinationStore.getState().recordSave(projectSaveKey('proj_user_work'), {
        filename: 'UserWork',
        saveToFile: false,
        saveToLibrary: true,
        fileHandle: null,
        fileStatus: 'skipped',
        libraryStatus: 'saved',
      });

      // Inject failure AFTER loadDocument has already mutated documentStore (during projectStore.setState)
      const origSetState = useProjectStore.setState;
      let throwOnce = true;
      useProjectStore.setState = ((...args: Parameters<typeof origSetState>) => {
        if (throwOnce) {
          throwOnce = false;
          throw new Error('simulated projectStore failure after loadDocument');
        }
        return origSetState(...args);
      }) as typeof origSetState;

      try {
        const res = requestExampleLaunch('demo-euler-line', { source: 'header' });
        expect(res.status).toBe('guard_opened');
        const guard = useUIStore.getState().pendingGuardAction!;
        useUIStore.getState().setPendingGuardAction(null);
        guard.onDiscard();
      } finally {
        useProjectStore.setState = origSetState;
      }

      // Full V01 recovery verified: original doc, projectId, dirty state, undo history, workspace & save destination preserved!
      expect(getActiveLaunchTransaction()).toBeNull();
      expect(useUIStore.getState().activeWorkspace).toBe('geometry');
      expect(useDocumentStore.getState().document.id).toBe(origDocId);
      expect(useDocumentStore.getState().document.objects['p_user']).toBeDefined();
      expect(useDocumentStore.getState().undoStack).toHaveLength(1);
      expect(useProjectStore.getState().projectId).toBe('proj_user_work');
      expect(useProjectStore.getState().saveStatus).toBe('unsaved');
      expect(useSaveDestinationStore.getState().getTarget(projectSaveKey('proj_user_work'))).toBeDefined();
    });

    it('V01: restores Lesson Deck workspace, active Slide 2, and inactive Geometry snapshot when loadDocument fails after switchWorkspace', () => {
      makeDirtyGeometry();
      const origGeomDocId = useDocumentStore.getState().document.id;
      const s1Doc = createEmptyDocument('en');
      s1Doc.objects['p_s1'] = makePoint('p_s1', 'S1', 0, 0);
      s1Doc.constructionOrder = ['p_s1'];
      const s2Doc = createEmptyDocument('en');
      s2Doc.objects['p_s2'] = makePoint('p_s2', 'S2', 4, -2);
      s2Doc.constructionOrder = ['p_s2'];
      const deck: LessonDeck = {
        deckId: 'deck_v01',
        title: 'V01 Deck',
        description: '',
        createdAt: '2026-12-26T00:00:00.000Z',
        updatedAt: '2026-12-26T00:00:00.000Z',
        revision: 1,
        slides: [
          createLessonSlide({ title: 'Slide 1', document: s1Doc }),
          createLessonSlide({ title: 'Slide 2', document: s2Doc }),
        ],
      };
      useDeckStore.setState({ activeDeck: deck, activeSlideIndex: 1, saveStatus: 'unsaved' });
      switchWorkspace('deck');

      const origLoad = useDocumentStore.getState().loadDocument;
      useDocumentStore.setState({
        loadDocument: () => {
          throw new Error('simulated loadDocument failure after switchWorkspace');
        },
      });

      try {
        const res = requestExampleLaunch('demo-euler-line', { source: 'tutorial' });
        expect(res.status).toBe('guard_opened');
        const guard = useUIStore.getState().pendingGuardAction!;
        useUIStore.getState().setPendingGuardAction(null);
        guard.onDiscard();
      } finally {
        useDocumentStore.setState({ loadDocument: origLoad });
      }

      // User stays in Lesson Deck Studio on Slide 2, and paused Geometry snapshot is restored!
      expect(getActiveLaunchTransaction()).toBeNull();
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(useDeckStore.getState().activeSlideIndex).toBe(1);
      expect(useDeckStore.getState().saveStatus).toBe('unsaved');
      expect(useDocumentStore.getState().document.objects['p_s2']).toBeDefined();
      expect(getSavedGeometrySnapshot()?.document.id).toBe(origGeomDocId);
      expect(getSavedGeometrySnapshot()?.document.objects['p_user']).toBeDefined();
    });

    it('V02: rejects Discard, Save continuation, and Download confirmation when document.id changes with same projectId & revision', async () => {
      // 1. Discard blocked if document.id changed while projectId & currentRevision unchanged
      makeDirtyGeometry();
      const resDiscard = requestExampleLaunch('demo-euler-line', { source: 'header' });
      expect(resDiscard.status).toBe('guard_opened');
      const replacedDoc = createEmptyDocument('en');
      replacedDoc.id = 'doc_unrelated_replacement';
      replacedDoc.objects['p_other'] = makePoint('p_other', 'O', 9, 9);
      replacedDoc.constructionOrder = ['p_other'];
      useDocumentStore.setState({ document: replacedDoc });

      const gDiscard = useUIStore.getState().pendingGuardAction!;
      useUIStore.getState().setPendingGuardAction(null);
      gDiscard.onDiscard();
      expect(useDocumentStore.getState().document.id).toBe('doc_unrelated_replacement');
      expect(useDocumentStore.getState().document.objects['p_other']).toBeDefined();

      // 2. Save continuation blocked if document.id changed while projectId & currentRevision unchanged
      makeDirtyGeometry();
      const resSave = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        saveActiveGeometryFn: async () => ({ kind: 'dialog_opened' }),
      });
      if (resSave.status !== 'guard_opened') return;
      await useUIStore.getState().pendingGuardAction!.onSave?.();
      useDocumentStore.setState({ document: replacedDoc });

      const contSave = notifyTransactionSaveCompleted({
        requestId: resSave.requestId,
        targetProjectId: 'proj_user_work',
        savedRevision: 3,
        verification: evaluateSaveVerification(
          { file: { status: 'skipped' }, library: { status: 'saved' } },
          { saveToFile: false, saveToLibrary: true }
        ),
        result: { file: { status: 'skipped' }, library: { status: 'saved' } },
        requested: { saveToFile: false, saveToLibrary: true },
      });
      expect(contSave).toEqual({ continued: false, reason: 'precondition_failed' });
      expect(useDocumentStore.getState().document.id).toBe('doc_unrelated_replacement');

      // 3. Download confirmation blocked if document.id changed while projectId & currentRevision unchanged
      makeDirtyGeometry();
      const resDl = requestExampleLaunch('demo-euler-line', {
        source: 'tutorial',
        saveActiveGeometryFn: async () => ({ kind: 'dialog_opened' }),
      });
      if (resDl.status !== 'guard_opened') return;
      await useUIStore.getState().pendingGuardAction!.onSave?.();
      const dlResult: UnifiedSaveResult = {
        file: { status: 'saved', method: 'download', filename: 'w.thaigeo' },
        library: { status: 'skipped' },
      };
      notifyTransactionSaveCompleted({
        requestId: resDl.requestId,
        targetProjectId: 'proj_user_work',
        savedRevision: 3,
        verification: evaluateSaveVerification(dlResult, { saveToFile: true, saveToLibrary: false }),
        result: dlResult,
        requested: { saveToFile: true, saveToLibrary: false },
      });
      useDocumentStore.setState({ document: replacedDoc });
      expect(confirmDownloadAndContinue(resDl.requestId)).toBe(false);
      expect(useDocumentStore.getState().document.id).toBe('doc_unrelated_replacement');
    });

    it('V03 / H02: tests real saveActiveGeometryForTransaction & saveGeometrySnapshotForTransaction with deferred persistence mock and mid-save edits', async () => {
      makeDirtyGeometry({ savedBefore: true });
      useSaveDestinationStore.getState().recordSave(projectSaveKey('proj_user_work'), {
        filename: 'ActiveGeom',
        saveToFile: false,
        saveToLibrary: true,
        fileHandle: null,
        fileStatus: 'skipped',
        libraryStatus: 'saved',
      });

      let resolveRepoSave!: (v: unknown) => void;
      const savedDocs: unknown[] = [];
      const mockRepo = {
        saveProject: vi.fn(
          (input: { document: unknown }) =>
            new Promise((resolve) => {
              savedDocs.push(input.document);
              resolveRepoSave = resolve;
            })
        ),
        listProjects: vi.fn(async () => ({ ok: true, data: [] })),
      } as unknown as ProjectRepository;

      const res = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        saveActiveGeometryFn: (reqId) => saveActiveGeometryForTransaction(reqId, mockRepo),
      });
      expect(res.status).toBe('guard_opened');
      const savePromise = useUIStore.getState().pendingGuardAction!.onSave?.();

      // Newer edit arrives while older save is in-flight (currentRevision: 3 -> 4)
      useProjectStore.getState().markDirty();
      expect(useProjectStore.getState().currentRevision).toBe(4);

      resolveRepoSave({
        ok: true,
        data: {
          projectId: 'proj_user_work',
          title: 'ActiveGeom',
          revision: 3,
          updatedAt: '2026-12-27T00:00:00.000Z',
        },
      });
      await savePromise;

      // 1. Older revision persisted; 2. Newer edit stays 'unsaved'; 3. lastSavedRevision < currentRevision;
      // 4. Destination marked dirty; 5. Example NOT loaded!
      expect(savedDocs).toHaveLength(1);
      expect(useProjectStore.getState().saveStatus).toBe('unsaved');
      expect(useProjectStore.getState().lastSavedRevision).toBe(3);
      expect(useProjectStore.getState().currentRevision).toBe(4);
      expect(useDocumentStore.getState().document.objects['p_user']).toBeDefined();
      expect(getActiveLaunchTransaction()).toBeNull();

      // Now verify real saveGeometrySnapshotForTransaction persists Geometry doc without touching Deck
      resetAllStores();
      makeDirtyGeometry();
      useSaveDestinationStore.getState().recordSave(projectSaveKey('proj_user_work'), {
        filename: 'PausedGeom',
        saveToFile: false,
        saveToLibrary: true,
        fileHandle: null,
        fileStatus: 'skipped',
        libraryStatus: 'saved',
      });
      attachActiveDeck(true);
      switchWorkspace('deck');

      const snapSavedDocs: Array<{ id: string; objects: Record<string, unknown> }> = [];
      const snapRepo = {
        saveProject: vi.fn(async (input: { document: { id: string; objects: Record<string, unknown> } }) => {
          snapSavedDocs.push(input.document);
          return {
            ok: true as const,
            data: {
              projectId: 'proj_user_work',
              title: 'PausedGeom',
              revision: 1,
              updatedAt: '2026-12-27T00:00:00.000Z',
            },
          };
        }),
        listProjects: vi.fn(async () => ({ ok: true as const, data: [] })),
      } as unknown as ProjectRepository;

      const rSnap = requestExampleLaunch('demo-euler-line', {
        source: 'tutorial',
        saveGeometrySnapshotFn: (snap, reqId) => saveGeometrySnapshotForTransaction(snap, reqId, snapRepo),
      });
      expect(rSnap.status).toBe('guard_opened');
      await useUIStore.getState().pendingGuardAction!.onSave?.();

      // Persisted actual Geometry Studio doc ('p_user'), NOT Lesson Deck ('p_slide1')!
      expect(snapSavedDocs).toHaveLength(1);
      expect(snapSavedDocs[0]!.objects['p_user']).toBeDefined();
      expect(snapSavedDocs[0]!.objects['p_slide1']).toBeUndefined();
      expect(useDeckStore.getState().saveStatus).toBe('unsaved');
      expect(useUIStore.getState().activeWorkspace).toBe('geometry');
    });

    it('V03 / H04: direct double Save executes exactly one persistence operation and at-most-once launch', async () => {
      makeDirtyGeometry();
      const onLoaded = vi.fn();
      let resolveSave!: (v: TargetSaveWorkflowOutcome) => void;
      const saveSpy = vi.fn(
        () =>
          new Promise<TargetSaveWorkflowOutcome>((r) => {
            resolveSave = r;
          })
      );

      const res = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        onLoaded,
        saveActiveGeometryFn: saveSpy,
      });
      expect(res.status).toBe('guard_opened');
      const guard = useUIStore.getState().pendingGuardAction!;

      // Simulate double-click Save back-to-back
      const p1 = guard.onSave?.();
      const p2 = guard.onSave?.();
      expect(saveSpy).toHaveBeenCalledTimes(1);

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
      await Promise.all([p1, p2]);
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(onLoaded).toHaveBeenCalledTimes(1);
    });

    it('V03 / H05: covers explicit Discard and undo/redo preservation when both workspaces are dirty on Slide 2', () => {
      makeDirtyGeometry();
      const fakeUndo = {
        description: 'geom edit',
        execute: () => ({ ok: true }),
        undo: () => ({ ok: true }),
      };
      useDocumentStore.setState({ undoStack: [fakeUndo as never], redoStack: [] });

      const s1Doc = createEmptyDocument('en');
      s1Doc.objects['p_s1'] = makePoint('p_s1', 'S1', 0, 0);
      s1Doc.constructionOrder = ['p_s1'];
      const s2Doc = createEmptyDocument('en');
      s2Doc.objects['p_s2'] = makePoint('p_s2', 'S2', 4, -2);
      s2Doc.constructionOrder = ['p_s2'];
      const deck: LessonDeck = {
        deckId: 'deck_h05_discard',
        title: 'H05 Discard Deck',
        description: '',
        createdAt: '2026-12-26T00:00:00.000Z',
        updatedAt: '2026-12-26T00:00:00.000Z',
        revision: 1,
        slides: [
          createLessonSlide({ title: 'Slide 1', document: s1Doc }),
          createLessonSlide({ title: 'Slide 2', document: s2Doc }),
        ],
      };
      useDeckStore.setState({ activeDeck: deck, activeSlideIndex: 1, saveStatus: 'unsaved' });
      switchWorkspace('deck');

      // 1. Aborted launch preserves Geometry snapshot undoStack
      const rCancel = requestExampleLaunch('demo-euler-line', { source: 'tutorial' });
      expect(rCancel.status).toBe('guard_opened');
      const gCancel = useUIStore.getState().pendingGuardAction!;
      useUIStore.getState().setPendingGuardAction(null);
      gCancel.onCancel?.();
      expect(getSavedGeometrySnapshot()?.undoStack).toHaveLength(1);
      expect(useDeckStore.getState().activeSlideIndex).toBe(1);

      // 2. Explicit Discard replaces only Geometry Studio; Slide 2 & unsaved Deck remain intact
      const rDiscard = requestExampleLaunch('demo-euler-line', { source: 'tutorial' });
      expect(rDiscard.status).toBe('guard_opened');
      const gDiscard = useUIStore.getState().pendingGuardAction!;
      useUIStore.getState().setPendingGuardAction(null);
      gDiscard.onDiscard();

      expect(useUIStore.getState().activeWorkspace).toBe('geometry');
      expect(useDocumentStore.getState().document.objects['p_user']).toBeUndefined();
      expect(useDeckStore.getState().saveStatus).toBe('unsaved');

      switchWorkspace('deck');
      expect(useDeckStore.getState().activeSlideIndex).toBe(1);
      expect(useDocumentStore.getState().document.objects['p_s2']).toBeDefined();
      expect(useDeckStore.getState().saveStatus).toBe('unsaved');
    });
  });

  // ---------------------------------------------------------------------------
  // UAT-R01 — Background Autosave & Unsaved Changes Guard Coordination
  // ---------------------------------------------------------------------------
  describe('UAT-R01 — Background Autosave Coordination', () => {
    it('A/B/C/D: preserves normal Autosave when idle, suspends during Guard, and Discard protects original persisted revision', async () => {
      const persistedByRev: Array<{ rev: number; objectCount: number }> = [];
      let revCounter = 1;
      const mockRepo = {
        saveProject: vi.fn(async (input: { document: { objects: Record<string, unknown> } }) => {
          revCounter += 1;
          persistedByRev.push({
            rev: revCounter,
            objectCount: Object.keys(input.document.objects).length,
          });
          return {
            ok: true as const,
            data: {
              projectId: 'proj_user_work',
              title: 'User Work',
              revision: revCounter,
              updatedAt: '2026-12-27T00:00:00.000Z',
            },
          };
        }),
        listProjects: vi.fn(async () => ({ ok: true as const, data: [] })),
      } as unknown as ProjectRepository;

      // A. Ordinary previously saved dirty project still autosaves without an active transaction
      makeDirtyGeometry({ savedBefore: true });
      const pNormal = runBackgroundAutosave(useDocumentStore.getState().document, mockRepo);
      expect(pNormal).not.toBeNull();
      await pNormal;
      expect(persistedByRev).toHaveLength(1);
      expect(useProjectStore.getState().saveStatus).toBe('saved');

      // B/C. Delete all objects (0 objects) -> launch Demo -> Guard opens & Autosave is suspended
      makeDirtyGeometry({ savedBefore: true, deleteAllAfter: true });
      const res = requestExampleLaunch('demo-euler-line', { source: 'header' });
      expect(res.status).toBe('guard_opened');
      expect(useUIStore.getState().autosaveSuspended).toBe(true);

      // Background Autosave MUST NOT fire while Guard is open
      const pBlocked = runBackgroundAutosave(useDocumentStore.getState().document, mockRepo);
      expect(pBlocked).toBeNull();
      expect(persistedByRev).toHaveLength(1); // Still only the earlier save!

      // D. Discard loads example with dbRevision=0; stale Autosave cannot overwrite original project
      const guard = useUIStore.getState().pendingGuardAction!;
      useUIStore.getState().setPendingGuardAction(null);
      guard.onDiscard();
      expect(useUIStore.getState().autosaveSuspended).toBe(false);
      expect(useProjectStore.getState().dbRevision).toBe(0);

      // Even if a stale timer callback fires after Discard, runBackgroundAutosave is a no-op
      const pAfterDiscard = runBackgroundAutosave(useDocumentStore.getState().document, mockRepo);
      expect(pAfterDiscard).toBeNull();
      expect(persistedByRev).toHaveLength(1);
    });

    it('E/F/K: Cancel/Escape releases Autosave suspension and resumes normal Autosave for both Header and Library Template', async () => {
      const saveSpy = vi.fn(async () => ({
        ok: true as const,
        data: {
          projectId: 'proj_user_work',
          title: 'User Work',
          revision: 3,
          updatedAt: '2026-12-27T00:00:00.000Z',
        },
      }));
      const mockRepo = {
        saveProject: saveSpy,
        listProjects: vi.fn(async () => ({ ok: true as const, data: [] })),
      } as unknown as ProjectRepository;

      // K: Project Library Template source suspends Autosave identically
      makeDirtyGeometry({ savedBefore: true, deleteAllAfter: true });
      const res = requestExampleLaunch('demo-euler-line', { source: 'library_template' });
      expect(res.status).toBe('guard_opened');
      expect(useUIStore.getState().autosaveSuspended).toBe(true);
      expect(runBackgroundAutosave(useDocumentStore.getState().document, mockRepo)).toBeNull();

      // Cancel / Escape aborts transaction & releases suspension
      const guard = useUIStore.getState().pendingGuardAction!;
      useUIStore.getState().setPendingGuardAction(null);
      guard.onCancel?.();
      expect(useUIStore.getState().autosaveSuspended).toBe(false);
      expect(getActiveLaunchTransaction()).toBeNull();

      // Normal Autosave resumes if document is still dirty
      const pResumed = runBackgroundAutosave(useDocumentStore.getState().document, mockRepo);
      expect(pResumed).not.toBeNull();
      await pResumed;
      expect(saveSpy).toHaveBeenCalledTimes(1);
    });

    it('G/H: Explicit Save succeeds while Autosave is suspended, and failed explicit Save releases suspension without launching', async () => {
      makeDirtyGeometry({ savedBefore: true, deleteAllAfter: true });
      const resFail = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        saveActiveGeometryFn: async () => {
          expect(useUIStore.getState().autosaveSuspended).toBe(true);
          throw new Error('save failed');
        },
      });
      expect(resFail.status).toBe('guard_opened');
      await useUIStore.getState().pendingGuardAction!.onSave?.();
      expect(useUIStore.getState().autosaveSuspended).toBe(false);
      expect(useProjectStore.getState().projectId).toBe('proj_user_work');

      // Explicit verified Save succeeds while background Autosave is suspended
      const onLoaded = vi.fn();
      const resOk = requestExampleLaunch('demo-euler-line', {
        source: 'header',
        onLoaded,
        saveActiveGeometryFn: async () => {
          expect(useUIStore.getState().autosaveSuspended).toBe(true);
          return {
            kind: 'completed',
            result: { file: { status: 'skipped' }, library: { status: 'saved' } },
            requested: { saveToFile: false, saveToLibrary: true },
            verification: evaluateSaveVerification(
              { file: { status: 'skipped' }, library: { status: 'saved' } },
              { saveToFile: false, saveToLibrary: true }
            ),
            targetProjectId: 'proj_user_work',
            savedRevision: 3,
          };
        },
      });
      expect(resOk.status).toBe('guard_opened');
      await useUIStore.getState().pendingGuardAction!.onSave?.();
      expect(onLoaded).toHaveBeenCalledTimes(1);
      expect(useUIStore.getState().autosaveSuspended).toBe(false);
    });

    it('I: In-flight background Autosave blocks overlapping launch deterministically and preserves newer edits', async () => {
      makeDirtyGeometry({ savedBefore: true });
      let resolveAutosave!: (v: unknown) => void;
      const mockRepo = {
        saveProject: vi.fn(
          () =>
            new Promise((resolve) => {
              resolveAutosave = resolve;
            })
        ),
        listProjects: vi.fn(async () => ({ ok: true, data: [] })),
      } as unknown as ProjectRepository;

      const pInFlight = runBackgroundAutosave(useDocumentStore.getState().document, mockRepo);
      expect(pInFlight).not.toBeNull();
      expect(hasInFlightBackgroundAutosave()).toBe(true);

      // Launch request while Autosave is actively writing -> deterministically rejected as 'busy'
      const res = requestExampleLaunch('demo-euler-line', { source: 'header' });
      expect(res.status).toBe('busy');
      expect(useUIStore.getState().pendingGuardAction).toBeNull();

      // Newer edit arrives before in-flight Autosave finishes
      useProjectStore.getState().markDirty();
      resolveAutosave({
        ok: true,
        data: {
          projectId: 'proj_user_work',
          title: 'User Work',
          revision: 3,
          updatedAt: '2026-12-27T00:00:00.000Z',
        },
      });
      await pInFlight;

      expect(hasInFlightBackgroundAutosave()).toBe(false);
      // Newer edit stays unsaved and no stale example launch occurred
      expect(useProjectStore.getState().saveStatus).toBe('unsaved');
      expect(useDocumentStore.getState().document.objects['p_user']).toBeDefined();
    });

    it('V-R02: synchronizes inactive Geometry snapshot revision when in-flight Autosave completes after switching to Lesson Deck Slide 2 (both success and failure)', async () => {
      // 1. Success path: Autosave starts in Geometry Studio -> user switches to Lesson Deck Slide 2 before completion
      makeDirtyGeometry({ savedBefore: true }); // dbRevision=2, currentRevision=3, lastSavedRevision=2
      const s1Doc = createEmptyDocument('en');
      s1Doc.objects['p_s1'] = makePoint('p_s1', 'S1', 0, 0);
      s1Doc.constructionOrder = ['p_s1'];
      const s2Doc = createEmptyDocument('en');
      s2Doc.objects['p_s2'] = makePoint('p_s2', 'S2', 4, -2);
      s2Doc.constructionOrder = ['p_s2'];
      useDeckStore.setState({
        activeDeck: {
          deckId: 'deck_vr02',
          title: 'VR02 Deck',
          description: '',
          createdAt: '2026-12-27T00:00:00.000Z',
          updatedAt: '2026-12-27T00:00:00.000Z',
          revision: 1,
          slides: [
            createLessonSlide({ title: 'Slide 1', document: s1Doc }),
            createLessonSlide({ title: 'Slide 2', document: s2Doc }),
          ],
        },
        activeSlideIndex: 1,
        saveStatus: 'unsaved',
      });

      let resolveAutosave!: (v: unknown) => void;
      const mockRepo = {
        saveProject: vi.fn(
          () =>
            new Promise((resolve) => {
              resolveAutosave = resolve;
            })
        ),
        listProjects: vi.fn(async () => ({ ok: true as const, data: [] })),
      } as unknown as ProjectRepository;

      const pInFlight = runBackgroundAutosave(useDocumentStore.getState().document, mockRepo);
      expect(pInFlight).not.toBeNull();

      // Switch to Lesson Deck Studio on Slide 2 while Autosave is in flight
      switchWorkspace('deck');
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(useDeckStore.getState().activeSlideIndex).toBe(1);

      // Launch during in-flight Autosave -> busy, zero mutation to either workspace
      expect(requestExampleLaunch('demo-euler-line', { source: 'header' }).status).toBe('busy');
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(useDeckStore.getState().activeSlideIndex).toBe(1);

      resolveAutosave({
        ok: true,
        data: {
          projectId: 'proj_user_work',
          title: 'User Work',
          revision: 3,
          updatedAt: '2026-12-27T00:00:00.000Z',
        },
      });
      await pInFlight;

      // Snapshot metadata is now synchronized with actual IndexedDB persistence (clean at dbRevision 3, lastSavedRevision 3)
      const snapAfterOk = getSavedGeometrySnapshot()!;
      expect(snapAfterOk.projectId).toBe('proj_user_work');
      expect(snapAfterOk.dbRevision).toBe(3);
      expect(snapAfterOk.currentRevision).toBe(3);
      expect(snapAfterOk.lastSavedRevision).toBe(3);
      expect(isSavedGeometrySnapshotDirty()).toBe(false);
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(useDeckStore.getState().activeSlideIndex).toBe(1);

      // Next request after clean completion loads directly without misleading Guard
      expect(requestExampleLaunch('demo-euler-line', { source: 'header' }).status).toBe('loaded');

      // 2. Failure path: Autosave fails after switching to Deck Studio -> snapshot remains dirty!
      resetAllStores();
      makeDirtyGeometry({ savedBefore: true });
      attachActiveDeck(true);
      let resolveFail!: (v: unknown) => void;
      const failRepo = {
        saveProject: vi.fn(
          () =>
            new Promise((resolve) => {
              resolveFail = resolve;
            })
        ),
        listProjects: vi.fn(async () => ({ ok: true as const, data: [] })),
      } as unknown as ProjectRepository;

      const pFail = runBackgroundAutosave(useDocumentStore.getState().document, failRepo);
      switchWorkspace('deck');
      resolveFail({ ok: false, code: 'storage_unavailable', message: 'Quota exceeded' });
      await pFail;

      expect(isSavedGeometrySnapshotDirty()).toBe(true);
      expect(getSavedGeometrySnapshot()?.dbRevision).toBe(2);
      expect(requestExampleLaunch('demo-euler-line', { source: 'header' }).status).toBe('guard_opened');
    });

    it('V-R03: stale transaction abort cannot release autosaveSuspended owned by a newer transaction', () => {
      makeDirtyGeometry({ savedBefore: true });
      const r1 = requestExampleLaunch('demo-euler-line', { source: 'header' });
      expect(r1.status).toBe('guard_opened');
      if (r1.status !== 'guard_opened') return;
      expect(useUIStore.getState().autosaveSuspended).toBe(true);

      // Stale requestId abort must NOT clear autosaveSuspended owned by r1
      abortLaunchTransaction(r1.requestId + 99);
      expect(useUIStore.getState().autosaveSuspended).toBe(true);
      expect(getActiveLaunchTransaction()?.requestId).toBe(r1.requestId);

      // Invalid/overlapping requests while r1 is active must NOT clear autosaveSuspended
      expect(requestExampleLaunch('demo-does-not-exist', { source: 'header' }).status).toBe('busy');
      expect(useUIStore.getState().autosaveSuspended).toBe(true);

      // Matching abort cleanly releases suspension
      abortLaunchTransaction(r1.requestId);
      expect(useUIStore.getState().autosaveSuspended).toBe(false);
    });

    it('F01: synchronizes inactive Geometry snapshot at persistence-success boundary BEFORE pending refreshProjects resolves', async () => {
      makeDirtyGeometry({ savedBefore: true }); // dbRevision=2, currentRevision=3, lastSavedRevision=2
      attachActiveDeck(true);

      let resolveSave!: (v: unknown) => void;
      let resolveList!: (v: unknown) => void;
      const mockRepo = {
        saveProject: vi.fn(
          () =>
            new Promise((resolve) => {
              resolveSave = resolve;
            })
        ),
        listProjects: vi.fn(
          () =>
            new Promise((resolve) => {
              resolveList = resolve;
            })
        ),
      } as unknown as ProjectRepository;

      // 1. Start background Autosave at dbRevision=2
      const pAutosave = runBackgroundAutosave(useDocumentStore.getState().document, mockRepo);
      expect(pAutosave).not.toBeNull();

      // 2. Switch Geometry -> Lesson Deck while saveProject is pending
      switchWorkspace('deck');
      expect(useUIStore.getState().activeWorkspace).toBe('deck');
      expect(getSavedGeometrySnapshot()?.dbRevision).toBe(2);

      // 3. Resolve saveProject at dbRevision=3 while listProjects (refreshProjects) remains PENDING
      resolveSave({
        ok: true,
        data: {
          projectId: 'proj_user_work',
          title: 'User Work',
          revision: 3,
          updatedAt: '2026-12-27T00:00:00.000Z',
        },
      });
      await Promise.resolve();
      await Promise.resolve();

      // Snapshot MUST already reflect dbRevision=3 & lastSavedRevision=3 BEFORE refreshProjects resolves!
      expect(getSavedGeometrySnapshot()?.dbRevision).toBe(3);
      expect(getSavedGeometrySnapshot()?.lastSavedRevision).toBe(3);

      // 4. Switch back to Geometry BEFORE listProjects resolves -> restores dbRevision=3 (NOT stale 2!)
      switchWorkspace('geometry');
      expect(useProjectStore.getState().dbRevision).toBe(3);
      expect(useProjectStore.getState().lastSavedRevision).toBe(3);
      expect(useProjectStore.getState().conflict).toBeNull();

      // Make a newer edit while listProjects is still pending -> newer edit stays dirty
      useProjectStore.getState().markDirty();
      expect(useProjectStore.getState().currentRevision).toBe(4);
      expect(useProjectStore.getState().saveStatus).toBe('unsaved');

      // 5. Finish listProjects -> dbRevision=3, lastSavedRevision=3, newer edit remains dirty, no conflict
      resolveList({ ok: true, data: [] });
      await pAutosave;

      expect(useProjectStore.getState().dbRevision).toBe(3);
      expect(useProjectStore.getState().lastSavedRevision).toBe(3);
      expect(useProjectStore.getState().currentRevision).toBe(4);
      expect(useProjectStore.getState().saveStatus).toBe('unsaved');
      expect(useProjectStore.getState().conflict).toBeNull();
      expect(getActiveLaunchTransaction()).toBeNull();
    });

    it('F02: releases autosaveSuspended via owning transaction finally block even when rollback itself throws', () => {
      makeDirtyGeometry({ savedBefore: true });
      const res = requestExampleLaunch('demo-euler-line', { source: 'header' });
      expect(res.status).toBe('guard_opened');
      expect(useUIStore.getState().autosaveSuspended).toBe(true);

      const origLoad = useDocumentStore.getState().loadDocument;
      const origProjSetState = useProjectStore.setState;
      useDocumentStore.setState({
        loadDocument: () => {
          throw new Error('core commit failure');
        },
      });
      useProjectStore.setState = (() => {
        throw new Error('rollback failure');
      }) as typeof origProjSetState;

      try {
        const guard = useUIStore.getState().pendingGuardAction!;
        useUIStore.getState().setPendingGuardAction(null);
        guard.onDiscard();
      } finally {
        useDocumentStore.setState({ loadDocument: origLoad });
        useProjectStore.setState = origProjSetState;
      }

      // Even though both commit and rollback threw, owning transaction MUST release autosaveSuspended
      expect(getActiveLaunchTransaction()).toBeNull();
      expect(useUIStore.getState().autosaveSuspended).toBe(false);
    });
  });
});
