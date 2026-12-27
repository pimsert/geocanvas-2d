import {
  executeUnifiedDeckSave,
  executeUnifiedProjectSave,
  type UnifiedSaveResult,
} from '../persistence/unifiedSave';
import { defaultProjectRepository, type ProjectRepository } from '../persistence/projectRepository';
import { useDeckStore } from './deckStore';
import { useDocumentStore } from './documentStore';
import { broadcastProjectSaved, useProjectStore } from './projectStore';
import {
  deckSaveKey,
  projectSaveKey,
  useSaveDestinationStore,
} from './saveDestinationStore';
import { useUIStore } from './uiStore';
import {
  getSavedGeometrySnapshot,
  updateSavedGeometrySnapshotAfterSave,
  type GeometryWorkspaceSnapshot,
} from './workspaceManager';

export interface RequestedSaveDestinations {
  saveToFile: boolean;
  saveToLibrary: boolean;
}

export type SaveVerificationKind =
  | 'verified'
  | 'download_only'
  | 'partial'
  | 'cancelled'
  | 'failed';

export interface SaveVerificationOutcome {
  verified: boolean;
  kind: SaveVerificationKind;
  libraryPersisted: boolean;
  fileDurablyPersisted: boolean;
  downloadInitiatedOnly: boolean;
}

/**
 * Mandatory FR03 / S02 explicit positive save-success predicate.
 * - Requires at least one requested destination.
 * - Requires every requested destination to return status === 'saved'.
 * - Distinguishes durable persistence (IndexedDB or File System Access write+close)
 *   from browser download initiation (`method === 'download'`).
 * - Download-only fallback (saveToFile: true with method === 'download' and saveToLibrary: false)
 *   returns `verified: false, kind: 'download_only'` so destructive continuation NEVER proceeds
 *   without explicit user confirmation or a verified persistence destination.
 */
export function evaluateSaveVerification(
  result: UnifiedSaveResult,
  requested: RequestedSaveDestinations
): SaveVerificationOutcome {
  const anyRequested = requested.saveToFile || requested.saveToLibrary;
  if (!anyRequested) {
    return {
      verified: false,
      kind: 'failed',
      libraryPersisted: false,
      fileDurablyPersisted: false,
      downloadInitiatedOnly: false,
    };
  }

  const libraryOk = !requested.saveToLibrary || result.library.status === 'saved';
  const libraryPersisted = requested.saveToLibrary && result.library.status === 'saved';

  const filePermissionFailed = result.file.permissionExpired === true;
  const fileSaved = requested.saveToFile && result.file.status === 'saved' && !filePermissionFailed;
  const fileDurablyPersisted =
    fileSaved && (result.file.method === 'file_picker' || result.file.method === 'file_handle');
  const fileDownloadOnly = fileSaved && result.file.method === 'download';
  const fileOk = !requested.saveToFile || fileSaved;

  if (!libraryOk || !fileOk) {
    const anySucceeded = libraryPersisted || fileSaved;
    const onlyCancelled =
      !anySucceeded &&
      (!requested.saveToLibrary || result.library.status === 'cancelled') &&
      (!requested.saveToFile || result.file.status === 'cancelled');
    return {
      verified: false,
      kind: anySucceeded ? 'partial' : onlyCancelled ? 'cancelled' : 'failed',
      libraryPersisted,
      fileDurablyPersisted,
      downloadInitiatedOnly: false,
    };
  }

  // Both requested destinations returned 'saved'. Check durable persistence evidence (S02).
  if (fileDownloadOnly && !libraryPersisted) {
    return {
      verified: false,
      kind: 'download_only',
      libraryPersisted: false,
      fileDurablyPersisted: false,
      downloadInitiatedOnly: true,
    };
  }

  return {
    verified: true,
    kind: 'verified',
    libraryPersisted,
    fileDurablyPersisted,
    downloadInitiatedOnly: false,
  };
}

export type TargetSaveWorkflowOutcome =
  | { kind: 'dialog_opened' }
  | {
      kind: 'completed';
      result: UnifiedSaveResult;
      requested: RequestedSaveDestinations;
      verification: SaveVerificationOutcome;
      targetProjectId: string;
      savedRevision: number;
    };

/**
 * Standard Desktop Save / Save As workflow coordinator (Phase A4.2):
 * - First-time Save (no remembered destination) -> opens Unified Save Dialog.
 * - Subsequent Save -> saves directly to remembered Local Library and/or persistent File Handle
 *   WITHOUT reopening the dialog, if browser capabilities & permissions allow.
 * - If File Handle is missing, permission expired, or browser lacks File System Access API ->
 *   opens Unified Save Dialog (never falsely claims in-place file overwrite succeeded).
 * - Save As -> always opens Unified Save Dialog in 'save_as' mode (never overwrites original).
 */
export async function triggerSmartSave(
  mode: 'save' | 'save_as' = 'save'
): Promise<UnifiedSaveResult | 'dialog_opened'> {
  const ui = useUIStore.getState();
  const isTh = ui.locale === 'th';

  if (mode === 'save_as') {
    ui.openUnifiedSave('save_as');
    return 'dialog_opened';
  }

  const deckState = useDeckStore.getState();
  const isDeckMode = ui.activeWorkspace === 'deck' && deckState.activeDeck !== null;
  const saveStore = useSaveDestinationStore.getState();

  if (isDeckMode && deckState.activeDeck) {
    const deck = deckState.activeDeck;
    const key = deckSaveKey(deck.deckId);
    const remembered = saveStore.getTarget(key);

    if (!remembered || (!remembered.saveToFile && !remembered.saveToLibrary)) {
      ui.openUnifiedSave('save');
      return 'dialog_opened';
    }

    // If user previously chose File save, we can only silent-save if we have a live File Handle
    if (remembered.saveToFile && !remembered.fileHandle) {
      ui.openUnifiedSave('save');
      return 'dialog_opened';
    }

    deckState.syncCurrentSlideFromBoard();
    const freshDeck = useDeckStore.getState().activeDeck ?? deck;
    const outcome = await executeUnifiedDeckSave({
      filename: remembered.filename || freshDeck.title,
      deck: freshDeck,
      saveToFile: remembered.saveToFile,
      saveToLibrary: remembered.saveToLibrary,
      existingHandle: remembered.fileHandle,
      saveDeckToLibraryFn: async (cleanTitle) => {
        if (cleanTitle !== freshDeck.title) {
          await useDeckStore.getState().renameDeck(freshDeck.deckId, cleanTitle);
        }
        return useDeckStore.getState().saveActiveDeck();
      },
    });

    saveStore.recordSave(key, {
      filename: remembered.filename || freshDeck.title,
      saveToFile: remembered.saveToFile,
      saveToLibrary: remembered.saveToLibrary,
      fileHandle: outcome.file.permissionExpired ? null : (outcome.file.fileHandle ?? remembered.fileHandle),
      fileStatus: outcome.file.status,
      libraryStatus: outcome.library.status,
      fileName: outcome.file.filename,
      error: outcome.file.message ?? outcome.library.message,
    });

    if (outcome.file.permissionExpired || outcome.file.status === 'failed') {
      saveStore.setNotice({
        kind: 'failed',
        text: isTh
          ? 'สิทธิ์เขียนไฟล์หมดอายุหรือเขียนไฟล์ไม่สำเร็จ กรุณาเลือกตำแหน่งไฟล์ใหม่'
          : 'File write permission expired or failed. Please choose a file destination.',
      });
      ui.openUnifiedSave('save');
      return outcome;
    }

    saveStore.setNotice({
      kind: 'saved',
      text: isTh ? 'บันทึกชุดสื่อการสอนเรียบร้อยแล้ว' : 'Lesson Deck saved.',
    });
    return outcome;
  }

  // Geometry Studio Save
  const projState = useProjectStore.getState();
  const key = projectSaveKey(projState.projectId);
  const remembered = saveStore.getTarget(key);

  if (!remembered || (!remembered.saveToFile && !remembered.saveToLibrary)) {
    ui.openUnifiedSave('save');
    return 'dialog_opened';
  }

  if (remembered.saveToFile && !remembered.fileHandle) {
    ui.openUnifiedSave('save');
    return 'dialog_opened';
  }

  const doc = useDocumentStore.getState().document;
  const outcome = await executeUnifiedProjectSave({
    filename: remembered.filename || projState.title,
    document: doc,
    projectId: projState.projectId,
    createdAt: projState.createdAt,
    saveToFile: remembered.saveToFile,
    saveToLibrary: remembered.saveToLibrary,
    existingHandle: remembered.fileHandle,
    saveToLibraryFn: async (cleanTitle) => {
      if (cleanTitle !== projState.title) {
        useProjectStore.setState({ title: cleanTitle });
      }
      return useProjectStore.getState().saveCurrentProject({
        ...doc,
        metadata: { ...doc.metadata, title: cleanTitle },
      });
    },
  });

  saveStore.recordSave(key, {
    filename: remembered.filename || projState.title,
    saveToFile: remembered.saveToFile,
    saveToLibrary: remembered.saveToLibrary,
    fileHandle: outcome.file.permissionExpired ? null : (outcome.file.fileHandle ?? remembered.fileHandle),
    fileStatus: outcome.file.status,
    libraryStatus: outcome.library.status,
    fileName: outcome.file.filename,
    error: outcome.file.message ?? outcome.library.message,
  });

  if (outcome.file.permissionExpired || outcome.file.status === 'failed') {
    saveStore.setNotice({
      kind: 'failed',
      text: isTh
        ? 'สิทธิ์เขียนไฟล์หมดอายุหรือเขียนไฟล์ไม่สำเร็จ กรุณาเลือกตำแหน่งไฟล์ใหม่'
        : 'File write permission expired or failed. Please choose a file destination.',
    });
    ui.openUnifiedSave('save');
    return outcome;
  }

  saveStore.setNotice({
    kind: 'saved',
    text: isTh ? 'บันทึกโครงงานเรียบร้อยแล้ว' : 'Project saved.',
  });
  return outcome;
}

/**
 * Transactional active-geometry save helper for request-scoped launch flows (FR02/FR03/S03).
 * Never mutates destination metadata if the active projectId changed while saving.
 */
export async function saveActiveGeometryForTransaction(
  requestId: number,
  repo: ProjectRepository = defaultProjectRepository,
  focusOpts?: { returnFocusSelector?: string; returnFocusFallbackSelector?: string }
): Promise<TargetSaveWorkflowOutcome> {
  const ui = useUIStore.getState();
  const isTh = ui.locale === 'th';
  const projState = useProjectStore.getState();
  const capturedProjectId = projState.projectId;
  const capturedRevision = projState.currentRevision;
  const key = projectSaveKey(capturedProjectId);
  const saveStore = useSaveDestinationStore.getState();
  const remembered = saveStore.getTarget(key);

  if (
    !remembered ||
    (!remembered.saveToFile && !remembered.saveToLibrary) ||
    (remembered.saveToFile && !remembered.fileHandle)
  ) {
    ui.openUnifiedSave('save', {
      targetScope: 'active',
      requestId,
      returnFocusSelector: focusOpts?.returnFocusSelector ?? null,
      returnFocusFallbackSelector: focusOpts?.returnFocusFallbackSelector ?? null,
    });
    return { kind: 'dialog_opened' };
  }

  const doc = structuredClone(useDocumentStore.getState().document);
  const requested: RequestedSaveDestinations = {
    saveToFile: remembered.saveToFile,
    saveToLibrary: remembered.saveToLibrary,
  };
  const outcome = await executeUnifiedProjectSave({
    filename: remembered.filename || projState.title,
    document: doc,
    projectId: capturedProjectId,
    createdAt: projState.createdAt,
    saveToFile: requested.saveToFile,
    saveToLibrary: requested.saveToLibrary,
    existingHandle: remembered.fileHandle,
    saveToLibraryFn: async (cleanTitle) => {
      if (useProjectStore.getState().projectId !== capturedProjectId) {
        return false;
      }
      if (cleanTitle !== useProjectStore.getState().title) {
        useProjectStore.setState({ title: cleanTitle });
      }
      return useProjectStore.getState().saveCurrentProject(
        {
          ...doc,
          metadata: { ...doc.metadata, title: cleanTitle },
        },
        { repo }
      );
    },
  });

  const verification = evaluateSaveVerification(outcome, requested);

  // S03 / H02: Only record destination metadata if the active project identity is still the saved target;
  // if newer edits occurred during the async write, preserve unsaved file status rather than falsely marking clean.
  const latestProj = useProjectStore.getState();
  if (latestProj.projectId === capturedProjectId) {
    const newerEditDuringSave = latestProj.currentRevision > capturedRevision;
    saveStore.recordSave(key, {
      filename: remembered.filename || projState.title,
      saveToFile: requested.saveToFile,
      saveToLibrary: requested.saveToLibrary,
      fileHandle: outcome.file.permissionExpired
        ? null
        : (outcome.file.fileHandle ?? remembered.fileHandle),
      fileStatus: outcome.file.status,
      libraryStatus: outcome.library.status,
      fileName: outcome.file.filename,
      error: outcome.file.message ?? outcome.library.message,
    });
    if (newerEditDuringSave) {
      saveStore.markTargetDirty(key);
    }

    if (outcome.file.permissionExpired || outcome.file.status === 'failed') {
      saveStore.setNotice({
        kind: 'failed',
        text: isTh
          ? 'สิทธิ์เขียนไฟล์หมดอายุหรือเขียนไฟล์ไม่สำเร็จ กรุณาเลือกตำแหน่งไฟล์ใหม่'
          : 'File write permission expired or failed. Please choose a file destination.',
      });
    } else if (verification.verified) {
      saveStore.setNotice({
        kind: 'saved',
        text: isTh ? 'บันทึกโครงงานเรียบร้อยแล้ว' : 'Project saved.',
      });
    }
  }

  return {
    kind: 'completed',
    result: outcome,
    requested,
    verification,
    targetProjectId: capturedProjectId,
    savedRevision: capturedRevision,
  };
}

/**
 * FR04: Target-specific save for an inactive Geometry Studio snapshot while the user
 * remains in Lesson Deck Studio. Never mutates deckStore or active workspace state.
 */
export async function saveGeometrySnapshotForTransaction(
  snapshot: GeometryWorkspaceSnapshot,
  requestId: number,
  repo: ProjectRepository = defaultProjectRepository,
  focusOpts?: { returnFocusSelector?: string; returnFocusFallbackSelector?: string }
): Promise<TargetSaveWorkflowOutcome> {
  const ui = useUIStore.getState();
  const isTh = ui.locale === 'th';
  const capturedProjectId = snapshot.projectId;
  const capturedRevision = snapshot.currentRevision;
  const key = projectSaveKey(capturedProjectId);
  const saveStore = useSaveDestinationStore.getState();
  const remembered = saveStore.getTarget(key);

  if (
    !remembered ||
    (!remembered.saveToFile && !remembered.saveToLibrary) ||
    (remembered.saveToFile && !remembered.fileHandle)
  ) {
    ui.openUnifiedSave('save', {
      targetScope: 'geometry_snapshot',
      requestId,
      returnFocusSelector: focusOpts?.returnFocusSelector ?? null,
      returnFocusFallbackSelector: focusOpts?.returnFocusFallbackSelector ?? null,
    });
    return { kind: 'dialog_opened' };
  }

  const doc = structuredClone(snapshot.document);
  const requested: RequestedSaveDestinations = {
    saveToFile: remembered.saveToFile,
    saveToLibrary: remembered.saveToLibrary,
  };
  let savedDbRevision = snapshot.dbRevision;

  const outcome = await executeUnifiedProjectSave({
    filename: remembered.filename || snapshot.title,
    document: doc,
    projectId: capturedProjectId,
    createdAt: snapshot.createdAt,
    saveToFile: requested.saveToFile,
    saveToLibrary: requested.saveToLibrary,
    existingHandle: remembered.fileHandle,
    saveToLibraryFn: async (cleanTitle) => {
      const res = await repo.saveProject({
        projectId: capturedProjectId,
        title: cleanTitle,
        description: '',
        document: {
          ...doc,
          metadata: { ...doc.metadata, title: cleanTitle },
        },
        expectedRevision: snapshot.dbRevision > 0 ? snapshot.dbRevision : undefined,
      });
      if (!res.ok) return false;
      savedDbRevision = res.data.revision;
      broadcastProjectSaved(capturedProjectId, res.data.revision);
      await useProjectStore.getState().refreshProjects('updatedAt', repo);
      return true;
    },
  });

  const verification = evaluateSaveVerification(outcome, requested);

  // S03 / H02: Only update snapshot & destination metadata if snapshot identity still matches;
  // if newer edits exist on the snapshot, preserve dirty destination status.
  const latestSnap = getSavedGeometrySnapshot();
  if (latestSnap && latestSnap.projectId === capturedProjectId) {
    const newerSnapEdit = latestSnap.currentRevision > capturedRevision;
    saveStore.recordSave(key, {
      filename: remembered.filename || snapshot.title,
      saveToFile: requested.saveToFile,
      saveToLibrary: requested.saveToLibrary,
      fileHandle: outcome.file.fileHandle ?? remembered.fileHandle,
      fileStatus: outcome.file.status,
      libraryStatus: outcome.library.status,
      fileName: outcome.file.filename,
      error: outcome.file.message ?? outcome.library.message,
    });
    if (newerSnapEdit) {
      saveStore.markTargetDirty(key);
    }

    if (verification.verified) {
      updateSavedGeometrySnapshotAfterSave(capturedProjectId, capturedRevision, {
        title: remembered.filename || snapshot.title,
        dbRevision: savedDbRevision,
        lastSavedRevision: capturedRevision,
      });
      saveStore.setNotice({
        kind: 'saved',
        text: isTh ? 'บันทึกงาน Geometry Studio เรียบร้อยแล้ว' : 'Geometry Studio work saved.',
      });
    } else if (outcome.file.permissionExpired || outcome.file.status === 'failed') {
      saveStore.setNotice({
        kind: 'failed',
        text: isTh
          ? 'สิทธิ์เขียนไฟล์หมดอายุหรือเขียนไฟล์ไม่สำเร็จ กรุณาเลือกตำแหน่งไฟล์ใหม่'
          : 'File write permission expired or failed. Please choose a file destination.',
      });
    }
  }

  return {
    kind: 'completed',
    result: outcome,
    requested,
    verification,
    targetProjectId: capturedProjectId,
    savedRevision: capturedRevision,
  };
}
