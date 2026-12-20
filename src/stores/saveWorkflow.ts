import {
  executeUnifiedDeckSave,
  executeUnifiedProjectSave,
  type UnifiedSaveResult,
} from '../persistence/unifiedSave';
import { useDeckStore } from './deckStore';
import { useDocumentStore } from './documentStore';
import { useProjectStore } from './projectStore';
import {
  deckSaveKey,
  projectSaveKey,
  useSaveDestinationStore,
} from './saveDestinationStore';
import { useUIStore } from './uiStore';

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
