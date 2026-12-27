import { DEMO_PROJECTS, type DemoProject } from '../examples/demos';
import {
  generateObjectId,
  GeometryDocumentV10Schema,
  type GeometryDocument,
} from '../geometry/model/document';
import type { UnifiedSaveResult } from '../persistence/unifiedSave';
import { useDocumentStore } from './documentStore';
import { useProjectStore } from './projectStore';
import { useRuntimeStore } from './runtimeStore';
import { useSaveDestinationStore } from './saveDestinationStore';
import {
  saveActiveGeometryForTransaction,
  saveGeometrySnapshotForTransaction,
  type RequestedSaveDestinations,
  type SaveVerificationOutcome,
  type TargetSaveWorkflowOutcome,
} from './saveWorkflow';
import { useUIStore, type WorkspaceMode } from './uiStore';
import {
  getSavedGeometrySnapshot,
  hasUnsavedGeometryChanges,
  isSavedGeometrySnapshotDirty,
  switchWorkspace,
} from './workspaceManager';

export type ExampleLaunchSource = 'header' | 'library_template' | 'tutorial';
export type ExampleGuardScope = 'active_geometry' | 'geometry_snapshot';

export type LaunchTransactionState =
  | 'awaiting_guard_decision'
  | 'saving_silent'
  | 'awaiting_save_dialog'
  | 'awaiting_download_confirmation'
  | 'completed'
  | 'aborted';

export interface ExampleLaunchTransaction {
  readonly requestId: number;
  readonly demoId: string;
  readonly titleTh: string;
  readonly titleEn: string;
  readonly source: ExampleLaunchSource;
  readonly originWorkspace: WorkspaceMode;
  readonly guardScope: ExampleGuardScope;
  readonly targetProjectId: string;
  readonly capturedRevision: number;
  readonly validatedDoc: GeometryDocument;
  readonly onResetViewport?: () => void;
  readonly onLoaded?: () => void;
  readonly closeManual?: boolean;
  state: LaunchTransactionState;
  executed: boolean;
}

export interface RequestExampleLaunchOptions {
  source: ExampleLaunchSource;
  onResetViewport?: () => void;
  onLoaded?: () => void;
  closeManual?: boolean;
  /** Optional demo list override for deterministic unit testing */
  demos?: readonly DemoProject[];
  /** Optional save runners for deterministic async race-condition testing */
  saveActiveGeometryFn?: (requestId: number) => Promise<TargetSaveWorkflowOutcome>;
  saveGeometrySnapshotFn?: (
    snapshot: NonNullable<ReturnType<typeof getSavedGeometrySnapshot>>,
    requestId: number
  ) => Promise<TargetSaveWorkflowOutcome>;
}

export type ExampleLaunchResult =
  | { status: 'loaded'; requestId: number; demoId: string }
  | { status: 'guard_opened'; requestId: number; guardScope: ExampleGuardScope }
  | { status: 'busy'; message: string }
  | { status: 'blocked_presentation'; message: string }
  | { status: 'invalid_demo'; message: string }
  | { status: 'invalid_document'; message: string };

export type SaveContinuationResult =
  | { continued: true; requestId: number }
  | {
      continued: false;
      reason:
        | 'stale'
        | 'download_confirmation_required'
        | 'partial'
        | 'cancelled'
        | 'failed'
        | 'precondition_failed';
    };

let nextRequestId = 1;
let activeTransaction: ExampleLaunchTransaction | null = null;

export function getActiveLaunchTransaction(): ExampleLaunchTransaction | null {
  return activeTransaction;
}

export function resetExampleLauncherForTests(): void {
  activeTransaction = null;
  nextRequestId = 1;
}

function getLocalizedMessage(
  isTh: boolean,
  key:
    | 'busy'
    | 'presentation'
    | 'invalid_demo'
    | 'invalid_document'
    | 'guard_label'
    | 'guard_detail_active'
    | 'guard_detail_snapshot'
    | 'save_failed'
    | 'save_partial'
    | 'save_cancelled',
  demoTitle?: string
): string {
  switch (key) {
    case 'busy':
      return isTh
        ? 'กำลังบันทึกงานจากคำขอก่อนหน้า กรุณารอให้เสร็จสิ้นก่อนเปิดตัวอย่างใหม่'
        : 'A save operation is currently in progress. Please wait for it to finish before opening another example.';
    case 'presentation':
      return isTh
        ? 'ไม่สามารถเปิดตัวอย่างขณะอยู่ในโหมดนำเสนอได้'
        : 'Cannot open examples while Presentation Mode is active.';
    case 'invalid_demo':
      return isTh
        ? 'ไม่พบตัวอย่างที่เลือกในระบบ'
        : 'The requested example could not be found.';
    case 'invalid_document':
      return isTh
        ? 'ไม่สามารถสร้างหรือตรวจสอบโครงสร้างของตัวอย่างนี้ได้ งานเดิมของคุณยังคงปลอดภัย'
        : 'Failed to build or validate this example. Your existing work remains untouched.';
    case 'guard_label':
      return isTh
        ? `เปิดตัวอย่าง "${demoTitle ?? ''}"`
        : `Open example "${demoTitle ?? ''}"`;
    case 'guard_detail_active':
      return isTh
        ? 'งานใน Geometry Studio มีการเปลี่ยนแปลงที่ยังไม่บันทึก ต้องการบันทึกก่อนเปิดตัวอย่างหรือไม่?'
        : 'Your Geometry Studio project has unsaved changes. Save before opening the example?';
    case 'guard_detail_snapshot':
      return isTh
        ? 'งานใน Geometry Studio ที่พักไว้มีการเปลี่ยนแปลงที่ยังไม่บันทึก ต้องการบันทึกงาน Geometry Studio ก่อนเปิดตัวอย่างหรือไม่? (ชุดสื่อ Lesson Deck ของคุณจะยังคงอยู่ครบถ้วน)'
        : 'Your paused Geometry Studio workspace has unsaved changes. Save your Geometry Studio work before opening this example? (Your Lesson Deck will remain intact.)';
    case 'save_failed':
      return isTh
        ? 'การบันทึกล้มเหลว จึงไม่ได้เปิดตัวอย่าง งานเดิมของคุณยังคงปลอดภัย'
        : 'Save failed. The example was not opened and your existing work remains intact.';
    case 'save_partial':
      return isTh
        ? 'บันทึกสำเร็จเพียงบางปลายทาง จึงยังไม่เปิดตัวอย่างเพื่อป้องกันข้อมูลสูญหาย'
        : 'Only some selected save destinations succeeded. The example was not opened to protect your work.';
    case 'save_cancelled':
      return isTh
        ? 'ยกเลิกการบันทึก จึงไม่ได้เปิดตัวอย่าง งานเดิมของคุณยังคงปลอดภัย'
        : 'Save was cancelled. The example was not opened and your existing work remains intact.';
  }
}

function resetTransientRuntime(): void {
  const rt = useRuntimeStore.getState();
  rt.setPreview(null);
  for (const tid of Object.keys(rt.transientCoords)) {
    rt.clearTransientCoord(tid);
  }
}

export function abortLaunchTransaction(requestId?: number, noticeText?: string): void {
  if (!activeTransaction) return;
  if (requestId !== undefined && activeTransaction.requestId !== requestId) {
    return;
  }
  activeTransaction.state = 'aborted';
  activeTransaction = null;
  if (noticeText) {
    useSaveDestinationStore.getState().setNotice({ kind: 'failed', text: noticeText });
  }
}

/**
 * Mandatory S05 final commit preconditions + FR06/S04 clean example identity commit.
 * Executes at most once per authorized transaction.
 */
function revalidateAndCommit(
  tx: ExampleLaunchTransaction,
  opts: {
    requireRevisionMatch: boolean;
    savedProjectId?: string;
    savedRevision?: number;
  }
): boolean {
  // 1. Request identity & at-most-once guard
  if (activeTransaction !== tx || tx.executed || tx.state === 'aborted' || tx.state === 'completed') {
    return false;
  }

  const ui = useUIStore.getState();
  // 2. Presentation Mode exclusion
  if (ui.presentationMode) {
    abortLaunchTransaction(tx.requestId);
    return false;
  }

  // 3. Origin workspace consistency
  if (ui.activeWorkspace !== tx.originWorkspace) {
    abortLaunchTransaction(tx.requestId);
    return false;
  }

  // 4. Target project identity & revision consistency
  if (tx.guardScope === 'active_geometry') {
    const ps = useProjectStore.getState();
    if (opts.requireRevisionMatch) {
      if (
        ps.projectId !== tx.targetProjectId ||
        (opts.savedProjectId !== undefined && opts.savedProjectId !== tx.targetProjectId) ||
        ps.currentRevision !== tx.capturedRevision ||
        (opts.savedRevision !== undefined && opts.savedRevision !== tx.capturedRevision)
      ) {
        abortLaunchTransaction(tx.requestId);
        return false;
      }
    }
  } else {
    const snap = getSavedGeometrySnapshot();
    if (opts.requireRevisionMatch) {
      if (
        !snap ||
        snap.projectId !== tx.targetProjectId ||
        (opts.savedProjectId !== undefined && opts.savedProjectId !== tx.targetProjectId) ||
        snap.currentRevision !== tx.capturedRevision ||
        (opts.savedRevision !== undefined && opts.savedRevision !== tx.capturedRevision)
      ) {
        abortLaunchTransaction(tx.requestId);
        return false;
      }
    }
  }

  // 5. Revalidate candidate document right before destructive commit
  const parsed = GeometryDocumentV10Schema.safeParse(tx.validatedDoc);
  if (!parsed.success) {
    abortLaunchTransaction(tx.requestId);
    return false;
  }

  // Acquire strict at-most-once execution lock before core commit
  tx.executed = true;

  // Core document & project identity commit (S04 / H01):
  // Any exception here marks the transaction aborted rather than falsely completed.
  try {
    const isTh = ui.locale === 'th';
    const title = isTh ? tx.titleTh : tx.titleEn;
    const now = new Date().toISOString();
    const cleanDoc: GeometryDocument = structuredClone(parsed.data);
    cleanDoc.id = generateObjectId('doc');
    cleanDoc.metadata = {
      ...cleanDoc.metadata,
      title,
      locale: ui.locale,
      createdAt: now,
      updatedAt: now,
    };

    // If launched from Lesson Deck Studio, switch cleanly to Geometry Studio AFTER authorization.
    // switchWorkspace('geometry') syncs the active slide into deckStore so the deck stays intact.
    if (tx.originWorkspace === 'deck') {
      switchWorkspace('geometry');
    }

    resetTransientRuntime();
    useDocumentStore.getState().loadDocument(cleanDoc);

    // Clean example baseline (S04):
    // - Fresh projectId (no inherited saveDestinationStore target -> Ctrl+S opens first-time save)
    // - dbRevision: 0 & lastSavedAt: null (never falsely claims IndexedDB persistence)
    // - currentRevision: 0 & lastSavedRevision: 0 (clean baseline so unmodified example isn't dirty)
    useProjectStore.setState({
      projectId: generateObjectId('proj'),
      title,
      description: `Example: ${tx.demoId}`,
      createdAt: now,
      updatedAt: now,
      dbRevision: 0,
      currentRevision: 0,
      lastSavedRevision: 0,
      saveStatus: 'saved',
      saveError: null,
      conflict: null,
      lastSavedAt: null,
    });

    const latestUi = useUIStore.getState();
    latestUi.clearSelection();
    latestUi.setActiveTool('select');
    latestUi.setPendingGuardAction(null);
    if (latestUi.unifiedSaveOpen) {
      latestUi.setUnifiedSaveOpen(false);
    }
    if (tx.closeManual && latestUi.helpOpen) {
      latestUi.setHelpOpen(false);
    }

    tx.state = 'completed';
    activeTransaction = null;
  } catch {
    tx.state = 'aborted';
    if (activeTransaction === tx) {
      activeTransaction = null;
    }
    return false;
  }

  // Optional post-load UI callbacks are isolated so a UI callback error
  // never marks a completed core document commit as failed (H01).
  try {
    tx.onResetViewport?.();
  } catch {
    // Non-fatal viewport callback error
  }
  try {
    tx.onLoaded?.();
  } catch {
    // Non-fatal caller callback error
  }
  return true;
}

/**
 * Called when UnifiedSaveModal or silent save completes a save for a launch transaction.
 */
export function notifyTransactionSaveCompleted(params: {
  requestId: number;
  targetProjectId: string;
  savedRevision: number;
  verification: SaveVerificationOutcome;
  result: UnifiedSaveResult;
  requested: RequestedSaveDestinations;
}): SaveContinuationResult {
  const tx = activeTransaction;
  if (!tx || tx.requestId !== params.requestId || tx.executed || tx.state === 'aborted') {
    return { continued: false, reason: 'stale' };
  }

  const isTh = useUIStore.getState().locale === 'th';

  if (params.verification.verified) {
    const ok = revalidateAndCommit(tx, {
      requireRevisionMatch: true,
      savedProjectId: params.targetProjectId,
      savedRevision: params.savedRevision,
    });
    return ok
      ? { continued: true, requestId: params.requestId }
      : { continued: false, reason: 'precondition_failed' };
  }

  if (params.verification.kind === 'download_only') {
    // S02: Browser download initiation alone does NOT prove disk write.
    // Hold transaction in explicit confirmation state; never auto-discard user work.
    tx.state = 'awaiting_download_confirmation';
    return { continued: false, reason: 'download_confirmation_required' };
  }

  const failReason: 'partial' | 'cancelled' | 'failed' =
    params.verification.kind === 'partial'
      ? 'partial'
      : params.verification.kind === 'cancelled'
        ? 'cancelled'
        : 'failed';
  const noticeKey =
    failReason === 'partial'
      ? 'save_partial'
      : failReason === 'cancelled'
        ? 'save_cancelled'
        : 'save_failed';
  abortLaunchTransaction(tx.requestId, getLocalizedMessage(isTh, noticeKey));
  return { continued: false, reason: failReason };
}

/**
 * Explicit user confirmation for S02 download-only fallback inside UnifiedSaveModal.
 */
export function confirmDownloadAndContinue(requestId: number): boolean {
  const tx = activeTransaction;
  if (!tx || tx.requestId !== requestId || tx.state !== 'awaiting_download_confirmation') {
    return false;
  }
  return revalidateAndCommit(tx, {
    requireRevisionMatch: true,
    savedProjectId: tx.targetProjectId,
    savedRevision: tx.capturedRevision,
  });
}

/**
 * Unified, transaction-safe Example Launcher for:
 * 1. Header Demo Dropdown
 * 2. Project Library Templates
 * 3. Future Online Manual Tutorials (Phase A8.3c)
 */
export function requestExampleLaunch(
  demoId: string,
  options: RequestExampleLaunchOptions
): ExampleLaunchResult {
  const ui = useUIStore.getState();
  const isTh = ui.locale === 'th';

  // 1. Presentation Mode exclusion
  if (ui.presentationMode) {
    const message = getLocalizedMessage(isTh, 'presentation');
    useSaveDestinationStore.getState().setNotice({ kind: 'failed', text: message });
    return { status: 'blocked_presentation', message };
  }

  // 2. Deterministic single-active-request policy (H04):
  // Reject overlapping requests while ANY transaction is active (including awaiting_guard_decision)
  // so a new request never silently replaces the demo behind an already-open guard.
  if (
    activeTransaction &&
    (activeTransaction.state === 'awaiting_guard_decision' ||
      activeTransaction.state === 'saving_silent' ||
      activeTransaction.state === 'awaiting_save_dialog' ||
      activeTransaction.state === 'awaiting_download_confirmation')
  ) {
    const message = getLocalizedMessage(isTh, 'busy');
    useSaveDestinationStore.getState().setNotice({ kind: 'failed', text: message });
    return { status: 'busy', message };
  }

  // 3. Resolve demo ID before any destructive operation
  const catalog = options.demos ?? DEMO_PROJECTS;
  const demo = catalog.find((d) => d.id === demoId);
  if (!demo) {
    const message = getLocalizedMessage(isTh, 'invalid_demo');
    useSaveDestinationStore.getState().setNotice({ kind: 'failed', text: message });
    return { status: 'invalid_demo', message };
  }

  // 4. Build & schema-validate candidate GeometryDocument before any guard or mutation
  let validatedDoc: GeometryDocument;
  try {
    const built = demo.build();
    const parsed = GeometryDocumentV10Schema.safeParse(built);
    if (!parsed.success) {
      const message = getLocalizedMessage(isTh, 'invalid_document');
      useSaveDestinationStore.getState().setNotice({ kind: 'failed', text: message });
      return { status: 'invalid_document', message };
    }
    validatedDoc = parsed.data;
  } catch {
    const message = getLocalizedMessage(isTh, 'invalid_document');
    useSaveDestinationStore.getState().setNotice({ kind: 'failed', text: message });
    return { status: 'invalid_document', message };
  }

  // No active transaction can exist here due to single-active-request guard above.

  const originWorkspace = ui.activeWorkspace;
  const guardScope: ExampleGuardScope =
    originWorkspace === 'deck' ? 'geometry_snapshot' : 'active_geometry';

  // Inspect dirty state BEFORE any workspace transition (FR04 & S01)
  let isDirty: boolean;
  let targetProjectId = '';
  let capturedRevision = 0;

  if (guardScope === 'active_geometry') {
    const ps = useProjectStore.getState();
    const doc = useDocumentStore.getState().document;
    targetProjectId = ps.projectId;
    capturedRevision = ps.currentRevision;
    isDirty = hasUnsavedGeometryChanges({
      currentRevision: ps.currentRevision,
      lastSavedRevision: ps.lastSavedRevision,
      dbRevision: ps.dbRevision,
      objectCount: Object.keys(doc.objects).length,
    });
  } else {
    const snap = getSavedGeometrySnapshot();
    if (snap) {
      targetProjectId = snap.projectId;
      capturedRevision = snap.currentRevision;
      isDirty = isSavedGeometrySnapshotDirty();
    } else {
      isDirty = false;
    }
  }

  const requestId = nextRequestId++;
  const tx: ExampleLaunchTransaction = {
    requestId,
    demoId: demo.id,
    titleTh: demo.titleTh,
    titleEn: demo.titleEn,
    source: options.source,
    originWorkspace,
    guardScope,
    targetProjectId,
    capturedRevision,
    validatedDoc,
    onResetViewport: options.onResetViewport,
    onLoaded: options.onLoaded,
    closeManual: options.closeManual,
    state: 'awaiting_guard_decision',
    executed: false,
  };
  activeTransaction = tx;

  if (!isDirty) {
    const loaded = revalidateAndCommit(tx, { requireRevisionMatch: false });
    if (loaded) {
      return { status: 'loaded', requestId, demoId: demo.id };
    }
    return {
      status: 'invalid_document',
      message: getLocalizedMessage(isTh, 'invalid_document'),
    };
  }

  const demoTitle = isTh ? demo.titleTh : demo.titleEn;
  const saveActiveFn = options.saveActiveGeometryFn ?? saveActiveGeometryForTransaction;
  const saveSnapshotFn = options.saveGeometrySnapshotFn ?? saveGeometrySnapshotForTransaction;

  ui.setPendingGuardAction({
    label: getLocalizedMessage(isTh, 'guard_label', demoTitle),
    detail: getLocalizedMessage(
      isTh,
      guardScope === 'geometry_snapshot' ? 'guard_detail_snapshot' : 'guard_detail_active'
    ),
    requestId,
    targetScope: guardScope,
    onCancel: () => {
      abortLaunchTransaction(requestId);
    },
    onDiscard: () => {
      revalidateAndCommit(tx, { requireRevisionMatch: false });
    },
    onSave: async () => {
      if (activeTransaction !== tx || tx.executed || tx.state === 'aborted') {
        return;
      }
      tx.state = 'saving_silent';
      useUIStore.getState().setPendingGuardAction(null);

      try {
        let outcome: TargetSaveWorkflowOutcome;
        if (guardScope === 'geometry_snapshot') {
          const snap = getSavedGeometrySnapshot();
          if (!snap || snap.projectId !== tx.targetProjectId) {
            abortLaunchTransaction(requestId);
            return;
          }
          outcome = await saveSnapshotFn(snap, requestId);
        } else {
          outcome = await saveActiveFn(requestId);
        }

        const postSaveState = tx.state as LaunchTransactionState;
        if (activeTransaction !== tx || tx.executed || postSaveState === 'aborted') {
          return;
        }

        if (outcome.kind === 'dialog_opened') {
          tx.state = 'awaiting_save_dialog';
          return;
        }

        notifyTransactionSaveCompleted({
          requestId,
          targetProjectId: outcome.targetProjectId,
          savedRevision: outcome.savedRevision,
          verification: outcome.verification,
          result: outcome.result,
          requested: outcome.requested,
        });
      } catch {
        abortLaunchTransaction(
          requestId,
          getLocalizedMessage(useUIStore.getState().locale === 'th', 'save_failed')
        );
      }
    },
  });

  return { status: 'guard_opened', requestId, guardScope };
}
