import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FolderPlus,
  Layers,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  fileToBatchInput,
  MAX_BATCH_FILES,
  runBatchImport,
  type BatchImportItem,
} from '../persistence/batchImporter';
import { defaultProjectRepository } from '../persistence/projectRepository';
import { useDeckStore } from '../stores/deckStore';
import { useDocumentStore } from '../stores/documentStore';
import { useProjectStore } from '../stores/projectStore';
import { useUIStore } from '../stores/uiStore';
import { switchWorkspace } from '../stores/workspaceManager';

export function BatchImportModal() {
  const open = useUIStore((s) => s.batchImportOpen);
  const setOpen = useUIStore((s) => s.setBatchImportOpen);
  const locale = useUIStore((s) => s.locale);
  const isTh = locale === 'th';

  const activeDeck = useDeckStore((s) => s.activeDeck);
  const createDeckWithSlides = useDeckStore((s) => s.createDeckWithSlides);
  const addDocumentsAsSlides = useDeckStore((s) => s.addDocumentsAsSlides);
  const refreshProjects = useProjectStore((s) => s.refreshProjects);
  const setActiveProjectState = useProjectStore((s) => s.setActiveProjectState);
  const loadDocument = useDocumentStore((s) => s.loadDocument);

  const [items, setItems] = useState<BatchImportItem[]>([]);
  const [deckTitle, setDeckTitle] = useState(() =>
    isTh ? 'ชุดสื่อการสอนนำเข้า' : 'Imported Lesson Deck'
  );
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, setOpen]);

  if (!open) return null;

  const processFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setFeedback(null);
    setProgress({ done: 0, total: Math.min(arr.length, MAX_BATCH_FILES) });
    try {
      const summary = await runBatchImport(arr.map(fileToBatchInput), locale, {
        signal: controller.signal,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      setItems((prev) => [...prev, ...summary.items]);
      if (summary.cancelled) {
        setFeedback({
          kind: 'error',
          text: isTh ? 'ยกเลิกการนำเข้า Batch แล้ว' : 'Batch import was cancelled.',
        });
      } else if (summary.truncatedCount > 0) {
        setFeedback({
          kind: 'error',
          text: isTh
            ? `นำเข้าสูงสุด ${MAX_BATCH_FILES} ไฟล์ต่อครั้ง (ข้าม ${summary.truncatedCount} ไฟล์ส่วนเกิน)`
            : `Maximum ${MAX_BATCH_FILES} files per batch (${summary.truncatedCount} skipped).`,
        });
      }
    } finally {
      setBusy(false);
      setProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const selectedItems = items.filter((it) => it.include && it.document);
  const fullCount = items.filter((it) => it.status === 'full').length;
  const partialCount = items.filter((it) => it.status === 'partial').length;
  const failedCount = items.filter((it) => it.status === 'failed').length;

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(target, 0, moved);
      return next;
    });
  };

  const handleCreateNewDeck = async () => {
    if (selectedItems.length === 0) return;
    setBusy(true);
    try {
      const deck = await createDeckWithSlides(
        deckTitle,
        selectedItems.map((it) => ({ title: it.slideTitle, document: it.document! }))
      );
      if (deck) {
        setOpen(false);
      } else {
        setFeedback({
          kind: 'error',
          text: isTh ? 'ไม่สามารถสร้าง Lesson Deck ได้' : 'Could not create Lesson Deck.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAppendToActiveDeck = () => {
    if (!activeDeck || selectedItems.length === 0) return;
    const added = addDocumentsAsSlides(
      selectedItems.map((it) => ({ title: it.slideTitle, document: it.document! }))
    );
    if (added > 0) {
      switchWorkspace('deck');
      setOpen(false);
    } else {
      setFeedback({
        kind: 'error',
        text: isTh ? 'ไม่สามารถเพิ่มสไลด์เข้า Deck ได้' : 'Could not add slides to active deck.',
      });
    }
  };

  const handleSaveSeparateProjects = async () => {
    if (selectedItems.length === 0) return;
    setBusy(true);
    let savedCount = 0;
    try {
      for (const it of selectedItems) {
        const res = await defaultProjectRepository.createProject({
          title: it.slideTitle,
          description:
            it.format === 'ggb'
              ? `GeoGebra import: ${it.importedCount}/${it.totalCount} objects`
              : 'Imported .thaigeo project',
          document: it.document!,
        });
        if (res.ok) savedCount++;
      }
      await refreshProjects();
      setFeedback({
        kind: 'success',
        text: isTh
          ? `บันทึกเป็นโครงงานแยกสำเร็จ ${savedCount}/${selectedItems.length} โครงงานใน Local Library`
          : `Saved ${savedCount}/${selectedItems.length} projects to Local Library.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenInGeometryStudio = async () => {
    const first = selectedItems[0];
    if (!first || !first.document) return;
    setBusy(true);
    try {
      if (useUIStore.getState().activeWorkspace === 'deck') {
        switchWorkspace('geometry');
      }
      const res = await defaultProjectRepository.createProject({
        title: first.slideTitle,
        description:
          first.format === 'ggb'
            ? `GeoGebra import: ${first.importedCount}/${first.totalCount} objects`
            : 'Imported .thaigeo project',
        document: first.document,
      });
      if (res.ok) {
        loadDocument(res.data.document);
        setActiveProjectState({
          projectId: res.data.projectId,
          title: res.data.title,
          description: res.data.description,
          createdAt: res.data.createdAt,
          updatedAt: res.data.updatedAt,
          dbRevision: res.data.revision,
          saved: true,
        });
        await refreshProjects();
        setOpen(false);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isTh ? 'นำเข้าหลายไฟล์ (.ggb / .thaigeo)' : 'Batch Import (.ggb / .thaigeo)'}
      data-testid="batch-import-modal"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isTh ? 'นำเข้าหลายไฟล์ (Batch Import)' : 'Batch Import (.ggb / .thaigeo)'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isTh
                  ? 'รองรับ .ggb และ .thaigeo คละกัน — 1 ไฟล์ = 1 สไลด์ หรือบันทึกแยกเป็นโครงงาน'
                  : 'Mix .ggb and .thaigeo files — 1 file = 1 slide, or save as separate projects.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              setOpen(false);
            }}
            data-testid="batch-import-close"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto flex-1 text-xs">
          {/* Dropzone */}
          <div
            data-testid="batch-import-dropzone"
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files.length > 0) {
                void processFiles(e.dataTransfer.files);
              }
            }}
            className={`rounded-xl border-2 border-dashed p-4 text-center transition ${
              dragOver
                ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".ggb,.thaigeo,.json"
              data-testid="batch-import-input"
              onChange={(e) => {
                if (e.target.files) void processFiles(e.target.files);
              }}
              className="hidden"
            />
            <p className="font-medium text-slate-700 dark:text-slate-200">
              {isTh
                ? 'ลากและวางไฟล์ .ggb หรือ .thaigeo ที่นี่ (สูงสุด 50 ไฟล์)'
                : 'Drag & drop .ggb or .thaigeo files here (up to 50 files)'}
            </p>
            <div className="mt-2 flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                data-testid="batch-import-select-btn"
                className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-medium cursor-pointer"
              >
                {isTh ? 'เลือกหลายไฟล์...' : 'Select Files...'}
              </button>
              {busy && (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  data-testid="batch-import-cancel-run"
                  className="h-8 px-3 rounded-lg border border-rose-400 text-rose-600 dark:text-rose-300 font-medium cursor-pointer"
                >
                  {isTh ? 'ยกเลิกการนำเข้า' : 'Cancel Run'}
                </button>
              )}
            </div>
            {progress && (
              <p className="mt-2 text-[11px] text-indigo-600 dark:text-indigo-400">
                {isTh
                  ? `กำลังประมวลผล ${progress.done}/${progress.total} ไฟล์...`
                  : `Processing ${progress.done}/${progress.total} files...`}
              </p>
            )}
          </div>

          {feedback && (
            <div
              data-testid="batch-import-feedback"
              className={`px-3 py-2 rounded-lg border font-medium ${
                feedback.kind === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {items.length > 0 && (
            <>
              <div
                data-testid="batch-import-summary"
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800/80"
              >
                <div className="flex flex-wrap items-center gap-3 font-medium">
                  <span className="text-emerald-700 dark:text-emerald-300">
                    {isTh ? 'สำเร็จสมบูรณ์' : 'Full'}: {fullCount}
                  </span>
                  <span className="text-amber-700 dark:text-amber-300">
                    {isTh ? 'นำเข้าบางส่วน' : 'Partial'}: {partialCount}
                  </span>
                  <span className="text-rose-700 dark:text-rose-300">
                    {isTh ? 'ล้มเหลว' : 'Failed'}: {failedCount}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setItems([])}
                  className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  {isTh ? 'ล้างรายการ' : 'Clear List'}
                </button>
              </div>

              <div className="space-y-2">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    data-testid={`batch-import-item-${idx}`}
                    data-status={item.status}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={item.include}
                        disabled={!item.document}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, include: e.target.checked } : it))
                          )
                        }
                      />
                      {item.status === 'full' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : item.status === 'partial' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                      )}
                      <input
                        type="text"
                        value={item.slideTitle}
                        disabled={!item.document}
                        data-testid={`batch-item-title-${idx}`}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, slideTitle: e.target.value } : it))
                          )
                        }
                        className="flex-1 h-7 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
                      />
                      <span className="text-[11px] text-slate-500 shrink-0">
                        {item.status !== 'failed'
                          ? `${item.importedCount}/${item.totalCount}`
                          : isTh
                            ? 'ล้มเหลว'
                            : 'Failed'}
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveItem(idx, -1)}
                          data-testid={`batch-item-up-${idx}`}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          aria-label="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === items.length - 1}
                          onClick={() => moveItem(idx, 1)}
                          data-testid={`batch-item-down-${idx}`}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          aria-label="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500 pl-6">
                      {item.fileName}
                      {item.omitted.length > 0 && (
                        <span className="ml-2 text-amber-600 dark:text-amber-400">
                          ({isTh ? `ข้าม ${item.omitted.length} รายการ` : `${item.omitted.length} omitted`})
                        </span>
                      )}
                    </div>
                    {item.error && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400 pl-6">
                        {item.error}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-2.5 shrink-0 text-xs">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
              {isTh ? 'ชื่อ Deck ใหม่:' : 'New Deck Title:'}
            </label>
            <input
              type="text"
              value={deckTitle}
              onChange={(e) => setDeckTitle(e.target.value)}
              data-testid="batch-deck-title"
              className="flex-1 h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy || selectedItems.length === 0}
              onClick={() => void handleOpenInGeometryStudio()}
              data-testid="batch-action-open-geometry"
              className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 font-medium cursor-pointer"
            >
              {isTh ? 'เปิดใน Geometry Studio' : 'Open in Geometry Studio'}
            </button>
            <button
              type="button"
              disabled={busy || selectedItems.length === 0}
              onClick={() => void handleSaveSeparateProjects()}
              data-testid="batch-action-save-projects"
              className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>{isTh ? 'บันทึกแยกเป็นโครงงาน' : 'Save as Projects'}</span>
            </button>
            {activeDeck && (
              <button
                type="button"
                disabled={busy || selectedItems.length === 0}
                onClick={handleAppendToActiveDeck}
                data-testid="batch-action-append-deck"
                className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{isTh ? 'เพิ่มเข้า Deck เดิม' : 'Add to Active Deck'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy || selectedItems.length === 0}
              onClick={() => void handleCreateNewDeck()}
              data-testid="batch-action-new-deck"
              className="h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {isTh
                  ? `สร้าง Deck ใหม่ (${selectedItems.length} สไลด์)`
                  : `Create New Deck (${selectedItems.length} slides)`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
