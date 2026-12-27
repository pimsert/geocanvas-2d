import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, FolderDown, HardDrive, Save, X, AlertCircle, Ban } from 'lucide-react';
import { defaultProjectRepository } from '../persistence/projectRepository';
import {
  executeUnifiedDeckSave,
  executeUnifiedProjectSave,
  type UnifiedSaveResult,
} from '../persistence/unifiedSave';
import { useDeckStore } from '../stores/deckStore';
import { useDocumentStore } from '../stores/documentStore';
import {
  abortLaunchTransaction,
  confirmDownloadAndContinue,
  notifyTransactionSaveCompleted,
} from '../stores/exampleLauncher';
import { broadcastProjectSaved, useProjectStore } from '../stores/projectStore';
import {
  deckSaveKey,
  projectSaveKey,
  useSaveDestinationStore,
} from '../stores/saveDestinationStore';
import { evaluateSaveVerification } from '../stores/saveWorkflow';
import { useUIStore } from '../stores/uiStore';
import {
  getSavedGeometrySnapshot,
  updateSavedGeometrySnapshotAfterSave,
} from '../stores/workspaceManager';

export function UnifiedSaveModal() {
  const open = useUIStore((s) => s.unifiedSaveOpen);
  const mode = useUIStore((s) => s.unifiedSaveMode);
  const targetScope = useUIStore((s) => s.unifiedSaveTargetScope);
  const requestId = useUIStore((s) => s.unifiedSaveRequestId);
  const returnFocusSelector = useUIStore((s) => s.unifiedSaveReturnFocusSelector);
  const returnFocusFallbackSelector = useUIStore((s) => s.unifiedSaveReturnFocusFallbackSelector);
  const setOpen = useUIStore((s) => s.setUnifiedSaveOpen);
  const filenameInputRef = useRef<HTMLInputElement | null>(null);
  const locale = useUIStore((s) => s.locale);
  const activeWorkspace = useUIStore((s) => s.activeWorkspace);
  const isTh = locale === 'th';

  const projectId = useProjectStore((s) => s.projectId);
  const projectTitle = useProjectStore((s) => s.title);
  const projectCreatedAt = useProjectStore((s) => s.createdAt);
  const saveCurrentProject = useProjectStore((s) => s.saveCurrentProject);
  const saveAsNewProject = useProjectStore((s) => s.saveAsNewProject);

  const activeDeck = useDeckStore((s) => s.activeDeck);
  const saveActiveDeck = useDeckStore((s) => s.saveActiveDeck);
  const saveActiveDeckAsCopy = useDeckStore((s) => s.saveActiveDeckAsCopy);
  const renameDeck = useDeckStore((s) => s.renameDeck);
  const syncCurrentSlideFromBoard = useDeckStore((s) => s.syncCurrentSlideFromBoard);

  const saveNotice = useSaveDestinationStore((s) => s.notice);
  const setSaveNotice = useSaveDestinationStore((s) => s.setNotice);

  const isSnapshotMode = targetScope === 'geometry_snapshot';
  const snapshot = isSnapshotMode ? getSavedGeometrySnapshot() : null;
  const isDeckMode = !isSnapshotMode && activeWorkspace === 'deck' && activeDeck !== null;
  const ext = isDeckMode ? '.thaigeodeck' : '.thaigeo';
  const effectiveProjectId = isSnapshotMode && snapshot ? snapshot.projectId : projectId;
  const effectiveProjectTitle = isSnapshotMode && snapshot ? snapshot.title : projectTitle;
  const targetKey =
    isDeckMode && activeDeck ? deckSaveKey(activeDeck.deckId) : projectSaveKey(effectiveProjectId);
  const remembered = useSaveDestinationStore((s) => s.targets[targetKey]);

  const defaultName =
    mode === 'save_as'
      ? `${isDeckMode && activeDeck ? activeDeck.title : effectiveProjectTitle} (Copy)`
      : remembered?.filename || (isDeckMode && activeDeck ? activeDeck.title : effectiveProjectTitle);

  const [filename, setFilename] = useState(defaultName);
  const [saveToFile, setSaveToFile] = useState(() => (remembered ? remembered.saveToFile : true));
  const [saveToLibrary, setSaveToLibrary] = useState(() => (remembered ? remembered.saveToLibrary : true));
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<UnifiedSaveResult | null>(null);
  const [downloadConfirmNeeded, setDownloadConfirmNeeded] = useState(false);

  const restoreFocusOnClose = useCallback(
    (primarySel: string | null, fallbackSel: string | null) => {
      window.requestAnimationFrame(() => {
        const selectors = [
          ...(primarySel ? [primarySel] : []),
          ...(fallbackSel ? [fallbackSel] : []),
          ...(useProjectStore.getState().libraryOpen
            ? ['[data-testid="library-tab-templates"]', '[data-testid="btn-close-library"]']
            : ['[data-testid="btn-demos"]', '[data-testid="btn-quick-save"]']),
        ];
        for (const sel of selectors) {
          const el = document.querySelector<HTMLElement>(sel);
          if (el && el.isConnected && !el.hasAttribute('disabled') && el.getClientRects().length > 0) {
            el.focus();
            return;
          }
        }
      });
    },
    []
  );

  const handleDismiss = useCallback(() => {
    const primarySel = returnFocusSelector;
    const fallbackSel = returnFocusFallbackSelector;
    if (requestId !== null) {
      abortLaunchTransaction(requestId);
    }
    setDownloadConfirmNeeded(false);
    setSaveNotice(null);
    setOpen(false);
    restoreFocusOnClose(primarySel, fallbackSel);
  }, [
    requestId,
    returnFocusSelector,
    returnFocusFallbackSelector,
    setOpen,
    setSaveNotice,
    restoreFocusOnClose,
  ]);

  // UAT-R02.3: Deterministically transfer focus into UnifiedSaveModal on mount
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      filenameInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        e.preventDefault();
        e.stopPropagation();
        handleDismiss();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, saving, handleDismiss]);

  if (!open) return null;

  const canSubmit = !saving && (saveToFile || saveToLibrary) && filename.trim().length > 0;

  const handleConfirm = async () => {
    if (!canSubmit) return;
    setSaving(true);
    setResult(null);
    setSaveNotice(null);
    try {
      if (isDeckMode && activeDeck) {
        syncCurrentSlideFromBoard();
        const freshDeck = useDeckStore.getState().activeDeck ?? activeDeck;
        let resultingDeckId = freshDeck.deckId;

        const outcome = await executeUnifiedDeckSave({
          filename,
          deck: freshDeck,
          saveToFile,
          saveToLibrary,
          saveDeckToLibraryFn: async (cleanTitle) => {
            if (mode === 'save_as') {
              const copy = await saveActiveDeckAsCopy(cleanTitle);
              if (copy) {
                resultingDeckId = copy.deckId;
                return true;
              }
              return false;
            }
            if (cleanTitle !== freshDeck.title) {
              await renameDeck(freshDeck.deckId, cleanTitle);
            }
            return saveActiveDeck();
          },
        });

        useSaveDestinationStore.getState().recordSave(deckSaveKey(resultingDeckId), {
          filename: filename.trim(),
          saveToFile,
          saveToLibrary,
          fileHandle: outcome.file.fileHandle ?? null,
          fileStatus: outcome.file.status,
          libraryStatus: outcome.library.status,
          fileName: outcome.file.filename,
          error: outcome.file.message ?? outcome.library.message,
        });
        setResult(outcome);
      } else if (isSnapshotMode && snapshot) {
        const capturedProjectId = snapshot.projectId;
        const capturedRevision = snapshot.currentRevision;
        let savedDbRevision = snapshot.dbRevision;
        const snapDoc = structuredClone(snapshot.document);

        const outcome = await executeUnifiedProjectSave({
          filename,
          document: snapDoc,
          projectId: capturedProjectId,
          createdAt: snapshot.createdAt,
          saveToFile,
          saveToLibrary,
          saveToLibraryFn: async (cleanTitle) => {
            const res = await defaultProjectRepository.saveProject({
              projectId: capturedProjectId,
              title: cleanTitle,
              description: '',
              document: {
                ...snapDoc,
                metadata: { ...snapDoc.metadata, title: cleanTitle },
              },
              expectedRevision: snapshot.dbRevision > 0 ? snapshot.dbRevision : undefined,
            });
            if (!res.ok) return false;
            savedDbRevision = res.data.revision;
            broadcastProjectSaved(capturedProjectId, res.data.revision);
            await useProjectStore.getState().refreshProjects('updatedAt');
            return true;
          },
        });

        const requested = { saveToFile, saveToLibrary };
        const verification = evaluateSaveVerification(outcome, requested);

        // S03 / H02: Only update snapshot & destination metadata if snapshot identity still matches
        const latestSnap = getSavedGeometrySnapshot();
        if (latestSnap && latestSnap.projectId === capturedProjectId) {
          const newerSnapEdit = latestSnap.currentRevision > capturedRevision;
          useSaveDestinationStore.getState().recordSave(projectSaveKey(capturedProjectId), {
            filename: filename.trim(),
            saveToFile,
            saveToLibrary,
            fileHandle: outcome.file.fileHandle ?? null,
            fileStatus: outcome.file.status,
            libraryStatus: outcome.library.status,
            fileName: outcome.file.filename,
            error: outcome.file.message ?? outcome.library.message,
          });
          if (newerSnapEdit) {
            useSaveDestinationStore.getState().markTargetDirty(projectSaveKey(capturedProjectId));
          }
          if (verification.verified) {
            updateSavedGeometrySnapshotAfterSave(capturedProjectId, capturedRevision, {
              title: filename.trim(),
              dbRevision: savedDbRevision,
              lastSavedRevision: capturedRevision,
            });
          }
        }
        setResult(outcome);

        if (requestId !== null) {
          const cont = notifyTransactionSaveCompleted({
            requestId,
            targetProjectId: capturedProjectId,
            savedRevision: capturedRevision,
            verification,
            result: outcome,
            requested,
          });
          if (!cont.continued && cont.reason === 'download_confirmation_required') {
            setDownloadConfirmNeeded(true);
          }
        }
      } else {
        const doc = useDocumentStore.getState().document;
        const capturedProjectId = projectId;
        const capturedRevision = useProjectStore.getState().currentRevision;
        let resultingProjectId = capturedProjectId;

        const outcome = await executeUnifiedProjectSave({
          filename,
          document: doc,
          projectId: capturedProjectId,
          createdAt: projectCreatedAt,
          saveToFile,
          saveToLibrary,
          saveToLibraryFn: async (cleanTitle) => {
            if (mode === 'save_as') {
              const ok = await saveAsNewProject(
                { ...doc, metadata: { ...doc.metadata, title: cleanTitle } },
                cleanTitle
              );
              if (ok) {
                resultingProjectId = useProjectStore.getState().projectId;
              }
              return ok;
            }
            if (useProjectStore.getState().projectId !== capturedProjectId) {
              return false;
            }
            if (cleanTitle !== useProjectStore.getState().title) {
              useProjectStore.setState({ title: cleanTitle });
            }
            return saveCurrentProject({
              ...doc,
              metadata: { ...doc.metadata, title: cleanTitle },
            });
          },
        });

        const requested = { saveToFile, saveToLibrary };
        const verification = evaluateSaveVerification(outcome, requested);

        // S03 / H02: Only record destination if active project identity matches;
        // preserve dirty file status if newer edits occurred during async write.
        const latestProj = useProjectStore.getState();
        if (latestProj.projectId === resultingProjectId) {
          const newerEdit =
            mode !== 'save_as' && latestProj.currentRevision > capturedRevision;
          useSaveDestinationStore.getState().recordSave(projectSaveKey(resultingProjectId), {
            filename: filename.trim(),
            saveToFile,
            saveToLibrary,
            fileHandle: outcome.file.fileHandle ?? null,
            fileStatus: outcome.file.status,
            libraryStatus: outcome.library.status,
            fileName: outcome.file.filename,
            error: outcome.file.message ?? outcome.library.message,
          });
          if (newerEdit) {
            useSaveDestinationStore.getState().markTargetDirty(projectSaveKey(resultingProjectId));
          }
        }
        setResult(outcome);

        if (requestId !== null) {
          const cont = notifyTransactionSaveCompleted({
            requestId,
            targetProjectId: capturedProjectId,
            savedRevision: capturedRevision,
            verification,
            result: outcome,
            requested,
          });
          if (!cont.continued && cont.reason === 'download_confirmation_required') {
            setDownloadConfirmNeeded(true);
          }
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const renderStatusBadge = (
    testId: string,
    label: string,
    status: 'saved' | 'cancelled' | 'failed' | 'skipped',
    detail?: string
  ) => {
    if (status === 'skipped') return null;
    const isOk = status === 'saved';
    const isCancelled = status === 'cancelled';
    const cls = isOk
      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
      : isCancelled
        ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200'
        : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200';
    const text = isOk
      ? isTh
        ? 'บันทึกสำเร็จ'
        : 'Saved'
      : isCancelled
        ? isTh
          ? 'ผู้ใช้ยกเลิกการเลือกไฟล์'
          : 'Cancelled by user'
        : isTh
          ? 'บันทึกล้มเหลว'
          : 'Save failed';
    return (
      <div
        data-testid={testId}
        data-status={status}
        className={`flex items-start gap-2 px-3 py-2 rounded-lg border text-xs ${cls}`}
      >
        {isOk ? (
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
        ) : isCancelled ? (
          <Ban className="w-4 h-4 shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0">
          <div className="font-semibold">
            {label}: {text}
          </div>
          {detail && <div className="opacity-80 break-all">{detail}</div>}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'save_as' ? (isTh ? 'บันทึกเป็นสำเนาใหม่ (Save As)' : 'Save As') : isTh ? 'บันทึกงาน' : 'Save'}
      data-testid="unified-save-modal"
      data-mode={mode}
      data-target-scope={targetScope}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !saving) {
          e.preventDefault();
          e.stopPropagation();
          handleDismiss();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Save className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {mode === 'save_as'
                  ? isTh
                    ? 'บันทึกเป็น (Save As)'
                    : 'Save As (New Copy)'
                  : isSnapshotMode
                    ? isTh
                      ? 'บันทึกงาน Geometry Studio ที่พักไว้'
                      : 'Save Paused Geometry Studio Project'
                    : isTh
                      ? 'บันทึกงาน (Unified Save)'
                      : 'Save Work'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isDeckMode
                  ? isTh
                    ? 'Lesson Deck Studio — บันทึก Deck ทั้งชุด (.thaigeodeck)'
                    : 'Lesson Deck Studio — Saves entire Deck (.thaigeodeck)'
                  : isSnapshotMode
                    ? isTh
                      ? 'Geometry Studio (งานที่พักไว้) — .thaigeo (ไม่กระทบ Lesson Deck)'
                      : 'Geometry Studio (Paused) — .thaigeo (Lesson Deck stays intact)'
                    : isTh
                      ? 'Geometry Studio — รูปแบบไฟล์ .thaigeo'
                      : 'Geometry Studio — .thaigeo format'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            disabled={saving}
            data-testid="unified-save-close"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label={isTh ? 'ปิด' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          {saveNotice && saveNotice.kind === 'failed' && (
            <div
              data-testid="unified-save-permission-notice"
              className="px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200"
            >
              {saveNotice.text}
            </div>
          )}

          <div>
            <label
              htmlFor="unified-save-filename-input"
              className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {isTh ? 'ชื่อไฟล์ / ชื่อโครงงาน' : 'Filename / Title'}
            </label>
            <div className="flex items-center gap-1.5">
              <input
                ref={filenameInputRef}
                autoFocus
                id="unified-save-filename-input"
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleConfirm();
                  }
                }}
                data-testid="unified-save-filename"
                className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <span className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                {ext}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer">
              <input
                type="checkbox"
                checked={saveToFile}
                onChange={(e) => setSaveToFile(e.target.checked)}
                data-testid="unified-save-to-file"
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div className="min-w-0">
                <div className="font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <FolderDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>
                    {isTh ? `บันทึกเป็นไฟล์บนเครื่อง (${ext})` : `Save as file on device (${ext})`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isTh
                    ? 'ใช้ File Picker เพื่อเลือกโฟลเดอร์และชื่อไฟล์ (ครั้งถัดไป Ctrl+S จะเขียนทับเดิมทันทีเมื่อเบราว์เซอร์รองรับ)'
                    : 'Uses File Picker to choose folder & name (subsequent Ctrl+S saves directly when supported).'}
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer">
              <input
                type="checkbox"
                checked={saveToLibrary}
                onChange={(e) => setSaveToLibrary(e.target.checked)}
                data-testid="unified-save-to-library"
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div className="min-w-0">
                <div className="font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {mode === 'save_as'
                      ? isTh
                        ? 'สร้างสำเนาใหม่ใน Local Library (ไม่ทับต้นฉบับ)'
                        : 'Create new copy in Local Library (keeps original)'
                      : isTh
                        ? 'เก็บสำเนาใน Local Library (เบราว์เซอร์)'
                        : 'Keep a copy in Local Library'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isTh
                    ? 'เก็บใน IndexedDB ของเบราว์เซอร์นี้ (Background Autosave แยกจากสถานะไฟล์บนเครื่อง)'
                    : 'Stored in browser IndexedDB (background autosave stays separate from file save status).'}
                </p>
              </div>
            </label>
          </div>

          {!saveToFile && !saveToLibrary && (
            <div className="text-[11px] text-amber-600 dark:text-amber-400">
              {isTh ? 'กรุณาเลือกอย่างน้อย 1 ปลายทางสำหรับการบันทึก' : 'Select at least one destination to save.'}
            </div>
          )}

          {result && (
            <div className="space-y-2" data-testid="unified-save-results">
              {renderStatusBadge(
                'unified-save-library-status',
                isTh ? 'Local Library' : 'Local Library',
                result.library.status,
                result.library.message
              )}
              {renderStatusBadge(
                'unified-save-file-status',
                isTh ? `ไฟล์บนเครื่อง (${ext})` : `Device File (${ext})`,
                result.file.status,
                result.file.status === 'saved'
                  ? result.file.filename
                  : result.file.message
              )}
            </div>
          )}
          {downloadConfirmNeeded && requestId !== null && (
            <div
              data-testid="unified-save-download-confirm-banner"
              className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 space-y-2"
            >
              <p className="leading-relaxed">
                {isTh
                  ? 'เบราว์เซอร์ได้เริ่มการดาวน์โหลดไฟล์แล้ว แต่ไม่สามารถตรวจสอบได้โดยอัตโนมัติว่าไฟล์ถูกบันทึกลงดิสก์สำเร็จ กรุณาตรวจสอบไฟล์ที่ดาวน์โหลดก่อนยืนยันเปิดตัวอย่าง (หรือเลือกบันทึกใน Local Library ร่วมด้วย)'
                  : 'Your browser initiated a file download, but cannot independently verify that the file was written to disk. Confirm your downloaded file is saved before continuing (or also enable Local Library).'}
              </p>
              <button
                type="button"
                data-testid="unified-save-confirm-download-continue"
                onClick={() => {
                  setDownloadConfirmNeeded(false);
                  confirmDownloadAndContinue(requestId);
                }}
                className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
              >
                {isTh ? 'ยืนยันว่าบันทึกไฟล์แล้วและเปิดตัวอย่าง' : 'Confirm File Saved & Open Example'}
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
          <button
            type="button"
            onClick={handleDismiss}
            disabled={saving}
            data-testid="unified-save-cancel"
            className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {result ? (isTh ? 'ปิด' : 'Close') : isTh ? 'ยกเลิก' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={!canSubmit}
            data-testid="unified-save-confirm"
            className="h-8 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
          >
            {saving
              ? isTh
                ? 'กำลังบันทึก...'
                : 'Saving...'
              : mode === 'save_as'
                ? isTh
                  ? 'บันทึกเป็นสำเนาใหม่'
                  : 'Save Copy'
                : isTh
                  ? 'บันทึก'
                  : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
