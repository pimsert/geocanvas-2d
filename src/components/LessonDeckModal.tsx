import { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FileDown,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useDeckStore } from '../stores/deckStore';
import { useProjectStore } from '../stores/projectStore';
import { useUIStore } from '../stores/uiStore';

export function LessonDeckModal() {
  const open = useDeckStore((s) => s.deckModalOpen);
  const setOpen = useDeckStore((s) => s.setDeckModalOpen);
  const decks = useDeckStore((s) => s.decks);
  const activeDeck = useDeckStore((s) => s.activeDeck);
  const refreshDecks = useDeckStore((s) => s.refreshDecks);
  const createDeck = useDeckStore((s) => s.createDeck);
  const openDeck = useDeckStore((s) => s.openDeck);
  const renameDeck = useDeckStore((s) => s.renameDeck);
  const duplicateDeck = useDeckStore((s) => s.duplicateDeck);
  const deleteDeck = useDeckStore((s) => s.deleteDeck);
  const importDeckFile = useDeckStore((s) => s.importDeckFile);
  const exportActiveDeckFile = useDeckStore((s) => s.exportActiveDeckFile);
  const addProjectsFromLibrary = useDeckStore((s) => s.addProjectsFromLibrary);
  const importThaigeoFilesAsSlides = useDeckStore((s) => s.importThaigeoFilesAsSlides);

  const projects = useProjectStore((s) => s.projects);
  const refreshProjects = useProjectStore((s) => s.refreshProjects);
  const locale = useUIStore((s) => s.locale);
  const isTh = locale === 'th';

  const [newDeckTitle, setNewDeckTitle] = useState('');
  const [includeCurrentBoard, setIncludeCurrentBoard] = useState(true);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [exportingPdf, setExportingPdf] = useState<string | null>(null);
  const [pdfViewMode, setPdfViewMode] = useState<'saved_view' | 'auto_fit'>('saved_view');

  const deckFileInputRef = useRef<HTMLInputElement | null>(null);
  const multiProjectInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    void refreshDecks();
    void refreshProjects();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, refreshDecks, refreshProjects, setOpen]);

  if (!open) return null;

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreate = async () => {
    const title = newDeckTitle.trim() || (isTh ? 'ชุดสื่อการสอนใหม่' : 'New Lesson Deck');
    const created = await createDeck(title, includeCurrentBoard);
    if (created) {
      setNewDeckTitle('');
      setFeedback(null);
    }
  };

  const handleImportDeckFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const res = await importDeckFile(text);
    if (res.ok) {
      setFeedback({
        kind: 'ok',
        text: isTh
          ? `นำเข้า "${res.deck.title}" (${res.deck.slides.length} สไลด์) เรียบร้อย`
          : `Imported "${res.deck.title}" (${res.deck.slides.length} slides).`,
      });
    } else {
      setFeedback({ kind: 'error', text: res.message });
    }
  };

  const handleImportMultiThaigeo = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const items: Array<{ name: string; content: string }> = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList.item(i);
      if (f) items.push({ name: f.name, content: await f.text() });
    }
    const res = importThaigeoFilesAsSlides(items);
    if (res.errors.length > 0) {
      setFeedback({
        kind: res.added > 0 ? 'ok' : 'error',
        text: `Added ${res.added} slide(s). ${res.errors.join(' ')}`,
      });
    } else {
      setFeedback({
        kind: 'ok',
        text: isTh
          ? `เพิ่ม ${res.added} สไลด์จากไฟล์ .thaigeo เรียบร้อย`
          : `Added ${res.added} slide(s) from .thaigeo files.`,
      });
    }
  };

  const handleExportMultipagePdf = async () => {
    if (!activeDeck) return;
    useDeckStore.getState().syncCurrentSlideFromBoard();
    const latestDeck = useDeckStore.getState().activeDeck;
    if (!latestDeck) return;
    setExportingPdf('0%');
    try {
      const { exportDeckToMultipagePdfAsync } = await import('../export/pdfExporter');
      const res = await exportDeckToMultipagePdfAsync(latestDeck, {
        pageMode: 'a4_landscape',
        includeSlideTitle: true,
        hybridLabelDpi: 300,
        viewMode: pdfViewMode,
        onProgress: (cur, tot) => setExportingPdf(`${cur}/${tot}`),
      });
      const safeBase =
        latestDeck.title.replace(/[^A-Za-z0-9_\u0E00-\u0E7F-]+/g, '_') || 'lesson_deck';
      triggerDownload(res.blob, `${safeBase}_deck.pdf`);
      setFeedback({
        kind: 'ok',
        text: isTh
          ? `ส่งออก PDF ${res.pageCount} หน้า (${res.bytes.length} bytes) เรียบร้อย`
          : `Exported ${res.pageCount}-page Hybrid PDF (${res.bytes.length} bytes).`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Multipage PDF export failed.',
      });
    } finally {
      setExportingPdf(null);
    }
  };

  return (
    <div
      data-testid="lesson-deck-modal"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isTh ? 'ชุดสื่อการสอน (Lesson Decks)' : 'Lesson Decks'}
    >
      <div className="w-full max-w-3xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isTh ? 'ชุดสื่อการสอนแบบโต้ตอบ (Lesson Decks)' : 'Interactive Lesson Decks'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isTh
                  ? 'รวมหลายกระดานเรขาคณิตอิสระไว้ในชุดเดียว สำหรับเตรียมการสอนและนำเสนอหน้าชั้นเรียน'
                  : 'Organize multiple independent interactive geometry boards for classroom presentation.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="btn-close-deck-modal"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {feedback && (
            <div
              data-testid="deck-modal-feedback"
              role="alert"
              className={`px-3 py-2 rounded-lg border ${
                feedback.kind === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Create New Deck + Portable .thaigeodeck Import */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              {isTh ? 'สร้างชุดสื่อการสอนใหม่ หรือเปิดไฟล์ .thaigeodeck' : 'Create New Deck or Import .thaigeodeck'}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                data-testid="new-deck-title-input"
                value={newDeckTitle}
                onChange={(e) => setNewDeckTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleCreate();
                }}
                placeholder={isTh ? 'ชื่อชุดสื่อ เช่น เรขาคณิตวิเคราะห์ ม.4' : 'Deck title, e.g. Analytic Geometry'}
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCurrentBoard}
                  onChange={(e) => setIncludeCurrentBoard(e.target.checked)}
                />
                <span>{isTh ? 'ใช้กระดานปัจจุบันเป็นสไลด์ 1' : 'Start with current board'}</span>
              </label>
              <button
                type="button"
                data-testid="btn-create-deck"
                onClick={() => void handleCreate()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isTh ? 'สร้างชุดสื่อ' : 'Create Deck'}</span>
              </button>
              <button
                type="button"
                data-testid="btn-import-deck-file"
                onClick={() => deckFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isTh ? 'นำเข้า .thaigeodeck' : 'Import .thaigeodeck'}</span>
              </button>
              <input
                ref={deckFileInputRef}
                type="file"
                accept=".thaigeodeck,.json"
                data-testid="input-import-deck-file"
                className="hidden"
                onChange={(e) => {
                  void handleImportDeckFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Active Deck Actions: Export .thaigeodeck, Multipage PDF, Add from Library, Multi-.thaigeo Import */}
          {activeDeck && (
            <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                    {isTh ? 'ชุดสื่อที่กำลังเปิดอยู่' : 'Active Lesson Deck'}
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {activeDeck.title} ({activeDeck.slides.length} {isTh ? 'สไลด์' : 'slides'})
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="btn-export-deck-file"
                    onClick={() => {
                      const exported = exportActiveDeckFile();
                      if (!exported) return;
                      triggerDownload(
                        new Blob([exported.content], { type: 'application/json;charset=utf-8' }),
                        exported.filename
                      );
                      setFeedback({
                        kind: 'ok',
                        text: isTh ? `บันทึกไฟล์ ${exported.filename} แล้ว` : `Downloaded ${exported.filename}`,
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 font-medium cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isTh ? 'บันทึกไฟล์ .thaigeodeck' : 'Export .thaigeodeck'}</span>
                  </button>
                  <select
                    data-testid="deck-pdf-view-mode"
                    aria-label={isTh ? 'มุมมองสำหรับ PDF' : 'PDF View Mode'}
                    value={pdfViewMode}
                    onChange={(e) => setPdfViewMode(e.target.value as 'saved_view' | 'auto_fit')}
                    className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer"
                  >
                    <option value="saved_view">{isTh ? 'PDF: Saved View' : 'PDF: Saved View'}</option>
                    <option value="auto_fit">{isTh ? 'PDF: Auto Fit' : 'PDF: Auto Fit'}</option>
                  </select>
                  <button
                    type="button"
                    data-testid="btn-export-deck-pdf"
                    disabled={exportingPdf !== null}
                    onClick={() => void handleExportMultipagePdf()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>
                      {exportingPdf
                        ? `${isTh ? 'กำลังสร้าง PDF' : 'Exporting PDF'} (${exportingPdf})`
                        : isTh
                          ? 'ส่งออก PDF หลายหน้า'
                          : 'Export Multipage PDF'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Add slides from Project Library or multiple .thaigeo files */}
              <div className="pt-2 border-t border-indigo-200/70 dark:border-indigo-800/70 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {isTh ? 'เพิ่มสไลด์จากคลังโครงงาน หรือไฟล์ .thaigeo หลายไฟล์' : 'Add Slides from Project Library or .thaigeo Files'}
                  </span>
                  <button
                    type="button"
                    data-testid="btn-import-multi-thaigeo"
                    onClick={() => multiProjectInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>{isTh ? 'นำเข้าไฟล์ .thaigeo (หลายไฟล์)' : 'Import .thaigeo Files'}</span>
                  </button>
                  <input
                    ref={multiProjectInputRef}
                    type="file"
                    multiple
                    accept=".thaigeo,.json"
                    data-testid="input-import-multi-thaigeo"
                    className="hidden"
                    onChange={(e) => {
                      void handleImportMultiThaigeo(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>

                {projects.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {projects.map((p) => {
                        const checked = selectedProjectIds.includes(p.projectId);
                        return (
                          <label
                            key={p.projectId}
                            className="flex items-center gap-2 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setSelectedProjectIds((prev) =>
                                  e.target.checked
                                    ? [...prev, p.projectId]
                                    : prev.filter((id) => id !== p.projectId)
                                );
                              }}
                            />
                            <span className="truncate font-medium">{p.title}</span>
                            <span className="ml-auto text-[10px] text-slate-400">
                              {p.objectCount} obj
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    {selectedProjectIds.length > 0 && (
                      <button
                        type="button"
                        data-testid="btn-add-selected-projects"
                        onClick={async () => {
                          const count = await addProjectsFromLibrary(selectedProjectIds);
                          setSelectedProjectIds([]);
                          setFeedback({
                            kind: 'ok',
                            text: isTh
                              ? `เพิ่ม ${count} สไลด์จากคลังโครงงานแล้ว`
                              : `Added ${count} slide(s) from Project Library.`,
                          });
                        }}
                        className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        {isTh
                          ? `เพิ่ม ${selectedProjectIds.length} โครงงานที่เลือกเป็นสไลด์`
                          : `Add ${selectedProjectIds.length} Selected Project(s)`}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Saved Lesson Decks List */}
          <div className="space-y-2">
            <div className="font-semibold text-slate-700 dark:text-slate-300">
              {isTh ? `คลังชุดสื่อการสอนในเบราว์เซอร์ (${decks.length})` : `Saved Lesson Decks (${decks.length})`}
            </div>
            {decks.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-400">
                {isTh
                  ? 'ยังไม่มีชุดสื่อการสอน กด "สร้างชุดสื่อ" ด้านบนเพื่อเริ่มต้น'
                  : 'No saved lesson decks yet. Create one above to begin.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" data-testid="saved-decks-list">
                {decks.map((d) => (
                  <div
                    key={d.deckId}
                    data-testid={`deck-card-${d.deckId}`}
                    className={`p-3 rounded-xl border flex flex-col gap-2 ${
                      activeDeck?.deckId === d.deckId
                        ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      {renamingId === d.deckId ? (
                        <input
                          type="text"
                          value={renameDraft}
                          autoFocus
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => {
                            void renameDeck(d.deckId, renameDraft);
                            setRenamingId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              void renameDeck(d.deckId, renameDraft);
                              setRenamingId(null);
                            } else if (e.key === 'Escape') {
                              setRenamingId(null);
                            }
                          }}
                          className="flex-1 px-2 py-0.5 rounded border border-indigo-400 bg-white dark:bg-slate-800 text-xs"
                        />
                      ) : (
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {d.title}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {d.slideCount} {isTh ? 'สไลด์' : 'slides'} · rev {d.revision}
                          </div>
                        </div>
                      )}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title={isTh ? 'เปลี่ยนชื่อ' : 'Rename'}
                          onClick={() => {
                            setRenamingId(d.deckId);
                            setRenameDraft(d.title);
                          }}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title={isTh ? 'ทำสำเนา' : 'Duplicate'}
                          onClick={() => void duplicateDeck(d.deckId)}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title={isTh ? 'ลบชุดสื่อ' : 'Delete'}
                          onClick={() => void deleteDeck(d.deckId)}
                          className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid={`btn-open-deck-${d.deckId}`}
                      onClick={() => void openDeck(d.deckId)}
                      className="w-full py-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white font-semibold hover:opacity-90 cursor-pointer"
                    >
                      {isTh ? 'เปิดชุดสื่อการสอน' : 'Open Deck'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
