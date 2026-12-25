import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  FileImage,
  FileText,
  FolderOpen,
  Layers,
  Play,
  Plus,
  Share2,
  StickyNote,
  Trash2,
  Upload,
} from 'lucide-react';
import { generateObjectId } from '../geometry/model/document';
import { MAX_SLIDES_PER_DECK, serializeLessonDeckFile } from '../persistence/lessonDeckFormat';
import { sanitizeProjectFilename, serializeProjectFile } from '../persistence/projectFileFormat';
import { useDeckStore } from '../stores/deckStore';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';

/**
 * Horizontal Lesson Deck Filmstrip (Phase A4.3).
 * - Positioned horizontally below the Canvas to maximize board width.
 * - Auto-scrolls only the filmstrip container when activeSlideIndex changes.
 * - Supports HTML5 Drag & Drop reorder, button reorder, duplicate, delete, batch import,
 *   Teaching Notes popover, and collapsing to a slim Compact Navigation Bar.
 */
export function DeckSlideRail() {
  const activeDeck = useDeckStore((s) => s.activeDeck);
  const activeSlideIndex = useDeckStore((s) => s.activeSlideIndex);
  const railOpen = useDeckStore((s) => s.railOpen);
  const toggleRail = useDeckStore((s) => s.toggleRail);
  const goToSlide = useDeckStore((s) => s.goToSlide);
  const prevSlide = useDeckStore((s) => s.prevSlide);
  const nextSlide = useDeckStore((s) => s.nextSlide);
  const addBlankSlide = useDeckStore((s) => s.addBlankSlide);
  const addCurrentBoardAsSlide = useDeckStore((s) => s.addCurrentBoardAsSlide);
  const duplicateSlide = useDeckStore((s) => s.duplicateSlide);
  const renameSlide = useDeckStore((s) => s.renameSlide);
  const updateSlideNotes = useDeckStore((s) => s.updateSlideNotes);
  const deleteSlide = useDeckStore((s) => s.deleteSlide);
  const reorderSlide = useDeckStore((s) => s.reorderSlide);
  const setDeckModalOpen = useDeckStore((s) => s.setDeckModalOpen);

  const locale = useUIStore((s) => s.locale);
  const presentationMode = useUIStore((s) => s.presentationMode);
  const setPresentationMode = useUIStore((s) => s.setPresentationMode);
  const setExportDialogOpen = useUIStore((s) => s.setExportDialogOpen);
  const liveDocument = useDocumentStore((s) => s.document);
  const draggingId = useRuntimeStore((s) => s.draggingId);
  const transientOverrides = useRuntimeStore((s) => s.transientOverrides);
  const isTh = locale === 'th';

  const [notesOpen, setNotesOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const activeDeckId = activeDeck?.deckId ?? null;
  const activeSlide = activeDeck?.slides[activeSlideIndex];

  // Phase A4.7 Task 1: Debounced live thumbnail updates for active slide only (never in Presentation Mode,
  // never marks dirty or pushes Undo; 220ms during point/slider drag, ~70ms on committed edits / drag end).
  useEffect(() => {
    if (!activeDeckId || presentationMode) return;
    const isTransient = Boolean(draggingId) || Object.keys(transientOverrides).length > 0;
    const delayMs = isTransient ? 220 : 70;
    const timer = window.setTimeout(() => {
      let docForThumb = liveDocument;
      if (Object.keys(transientOverrides).length > 0) {
        const patchedObjects = { ...liveDocument.objects };
        for (const [oid, ov] of Object.entries(transientOverrides)) {
          const existing = patchedObjects[oid];
          if (!existing) continue;
          if (existing.kind === 'free_point' && ov.x !== undefined && ov.y !== undefined) {
            patchedObjects[oid] = { ...existing, x: ov.x, y: ov.y };
          } else if (existing.kind === 'numeric_slider' && ov.value !== undefined) {
            patchedObjects[oid] = { ...existing, value: ov.value };
          }
        }
        docForThumb = { ...liveDocument, objects: patchedObjects };
      }
      useDeckStore.getState().refreshActiveSlideThumbnail(docForThumb);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [activeDeckId, activeSlideIndex, liveDocument, draggingId, transientOverrides, presentationMode]);

  // Auto-scroll ONLY the horizontal filmstrip container when active slide changes
  useEffect(() => {
    if (!railOpen || !activeSlide || !stripRef.current) return;
    const strip = stripRef.current;
    const itemEl = itemRefs.current[activeSlide.slideId];
    if (!itemEl) return;
    const itemLeft = itemEl.offsetLeft;
    const itemRight = itemLeft + itemEl.offsetWidth;
    const viewLeft = strip.scrollLeft;
    const viewRight = viewLeft + strip.clientWidth;
    const padding = 24;
    if (itemLeft < viewLeft + padding || itemRight > viewRight - padding) {
      const targetLeft = Math.max(0, itemLeft - (strip.clientWidth - itemEl.offsetWidth) / 2);
      if (typeof strip.scrollTo === 'function') {
        strip.scrollTo({ left: targetLeft, behavior: 'smooth' });
      } else {
        strip.scrollLeft = targetLeft;
      }
    }
  }, [activeSlideIndex, activeSlide, activeDeck?.slides.length, railOpen]);

  if (!activeDeck || !activeSlide) return null;

  // Compact single-row Navigation Bar when filmstrip is collapsed (never closes Deck!)
  if (!railOpen) {
    return (
      <section
        data-testid="deck-slide-rail"
        aria-label={isTh ? 'แถบสไลด์ชุดสื่อการสอนแบบย่อ' : 'Compact Lesson Deck Bar'}
        className="h-9 px-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs shrink-0"
      >
        <div data-testid="deck-filmstrip-compact" className="flex items-center gap-2 min-w-0">
          <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[160px]" title={activeDeck.title}>
            {activeDeck.title}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={activeSlideIndex === 0}
              onClick={prevSlide}
              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
              aria-label="Previous slide"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-math text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
              {activeSlideIndex + 1} / {activeDeck.slides.length}
            </span>
            <button
              type="button"
              disabled={activeSlideIndex >= activeDeck.slides.length - 1}
              onClick={nextSlide}
              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
              aria-label="Next slide"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="text-slate-500 dark:text-slate-400 truncate max-w-[180px]" title={activeSlide.title}>
            {activeSlide.title}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="btn-present-deck"
            onClick={() => {
              useDeckStore.getState().syncCurrentSlideFromBoard();
              setPresentationMode(true);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-700 cursor-pointer"
          >
            <Play className="w-3 h-3" />
            <span>{isTh ? 'นำเสนอ' : 'Present'}</span>
          </button>
          <button
            type="button"
            data-testid="btn-toggle-filmstrip"
            onClick={toggleRail}
            title={isTh ? 'ขยายแถบสไลด์' : 'Expand Filmstrip'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] cursor-pointer"
          >
            <ChevronUp className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isTh ? 'ขยายสไลด์' : 'Expand'}</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="deck-slide-rail"
      aria-label={isTh ? 'แถบสไลด์ชุดสื่อการสอน' : 'Lesson Deck Filmstrip'}
      className="relative bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-col shrink-0"
    >
      {/* Teaching Notes Popover (non-intrusive, toggled on demand) */}
      {notesOpen && (
        <div
          data-testid="slide-notes-popover"
          className="absolute bottom-full right-3 mb-2 z-40 w-80 max-w-[90vw] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-3 space-y-2 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {isTh ? `บันทึกช่วยสอน — สไลด์ ${activeSlideIndex + 1}` : `Teaching Notes — Slide ${activeSlideIndex + 1}`}
            </span>
            <button
              type="button"
              onClick={() => setNotesOpen(false)}
              className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              {isTh ? 'ปิด' : 'Close'}
            </button>
          </div>
          <textarea
            data-testid="active-slide-notes-input"
            value={activeSlide.notes}
            onChange={(e) => updateSlideNotes(activeSlideIndex, e.target.value)}
            rows={3}
            placeholder={isTh ? 'เพิ่มบันทึกช่วยสอนสำหรับสไลด์นี้...' : 'Add teaching notes for this slide...'}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs resize-none focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      )}

      {/* Compact Filmstrip Control Header */}
      <div className="px-3 py-1.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span className="font-bold text-slate-800 dark:text-slate-100 truncate max-w-[180px]" title={activeDeck.title}>
            {activeDeck.title}
          </span>
          <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-1 py-0.5">
            <button
              type="button"
              disabled={activeSlideIndex === 0}
              onClick={prevSlide}
              className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
              aria-label="Previous slide"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-math font-semibold px-1 text-indigo-700 dark:text-indigo-300">
              {activeSlideIndex + 1} / {activeDeck.slides.length}
            </span>
            <button
              type="button"
              disabled={activeSlideIndex >= activeDeck.slides.length - 1}
              onClick={nextSlide}
              className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
              aria-label="Next slide"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            data-testid="btn-add-blank-slide"
            disabled={activeDeck.slides.length >= MAX_SLIDES_PER_DECK}
            onClick={() => addBlankSlide()}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>{isTh ? 'สไลด์ว่าง' : 'Blank'}</span>
          </button>
          <button
            type="button"
            data-testid="btn-add-board-slide"
            disabled={activeDeck.slides.length >= MAX_SLIDES_PER_DECK}
            onClick={() => addCurrentBoardAsSlide()}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            <span className="hidden md:inline">{isTh ? 'คัดลอกกระดาน' : 'Copy Board'}</span>
          </button>
          <button
            type="button"
            data-testid="deck-rail-batch-import"
            onClick={() => useUIStore.getState().setBatchImportOpen(true)}
            title={isTh ? 'นำเข้าหลายไฟล์ (.ggb / .thaigeo) เป็นสไลด์' : 'Batch import (.ggb / .thaigeo) as slides'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 font-medium cursor-pointer"
          >
            <Upload className="w-3 h-3" />
            <span className="hidden sm:inline">{isTh ? '+ นำเข้าไฟล์' : '+ Import'}</span>
          </button>
          <button
            type="button"
            data-testid="btn-toggle-slide-notes"
            onClick={() => setNotesOpen((v) => !v)}
            title={isTh ? 'บันทึกช่วยสอน (Teaching Notes)' : 'Teaching Notes'}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border cursor-pointer ${
              notesOpen || activeSlide.notes.trim()
                ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100'
            }`}
          >
            <StickyNote className="w-3 h-3" />
            <span className="hidden lg:inline">{isTh ? 'บันทึกช่วยสอน' : 'Notes'}</span>
          </button>
          {/* Phase A4.6: Consolidated Deck Export Menu (Entire Deck vs Current Slide) */}
          <div className="relative">
            <button
              type="button"
              data-testid="btn-deck-export-menu"
              onClick={() => {
                setExportMenuOpen((v) => !v);
                setNotesOpen(false);
              }}
              title={isTh ? 'ส่งออกชุดสื่อหรือสไลด์ปัจจุบัน' : 'Export Lesson Deck or Current Slide'}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer font-medium"
            >
              <Share2 className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
              <span>{isTh ? 'ส่งออก' : 'Export'}</span>
            </button>

            {exportMenuOpen && (
              <div
                data-testid="deck-export-dropdown"
                className="absolute bottom-full right-0 mb-2 z-50 w-68 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 text-xs"
              >
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                  {isTh ? 'ส่งออกทั้งชุดสื่อ (Entire Deck)' : 'Export Entire Deck'}
                </div>
                <button
                  type="button"
                  data-testid="menu-export-deck-pdf"
                  disabled={exportingPdf}
                  onClick={async () => {
                    setExportingPdf(true);
                    try {
                      useDeckStore.getState().syncCurrentSlideFromBoard();
                      const freshDeck = useDeckStore.getState().activeDeck ?? activeDeck;
                      const { exportDeckToMultipagePdfAsync } = await import('../export/pdfExporter');
                      const res = await exportDeckToMultipagePdfAsync(freshDeck, {
                        pageMode: 'a4_landscape',
                        includeSlideTitle: true,
                        viewMode:
                          useDeckStore.getState().presentationViewMode === 'saved_view'
                            ? 'saved_view'
                            : 'auto_fit',
                      });
                      const url = URL.createObjectURL(res.blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${(freshDeck.title || 'lesson-deck').replace(/[^A-Za-z0-9_\u0E00-\u0E7F-]/g, '_')}.pdf`;
                      a.click();
                      URL.revokeObjectURL(url);
                    } finally {
                      setExportingPdf(false);
                      setExportMenuOpen(false);
                    }
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <FileText className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span>{exportingPdf ? (isTh ? 'กำลังสร้าง PDF...' : 'Building PDF...') : isTh ? 'ส่งออกเป็น Multipage PDF' : 'Export Multipage PDF'}</span>
                </button>
                <button
                  type="button"
                  data-testid="menu-export-deck-file"
                  onClick={() => {
                    useDeckStore.getState().syncCurrentSlideFromBoard();
                    const freshDeck = useDeckStore.getState().activeDeck ?? activeDeck;
                    const { filename, content } = serializeLessonDeckFile(freshDeck);
                    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = filename;
                    a.click();
                    URL.revokeObjectURL(url);
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>{isTh ? 'ส่งออกไฟล์ชุดสื่อ (.thaigeodeck)' : 'Export Deck File (.thaigeodeck)'}</span>
                </button>

                <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  {isTh ? `ส่งออกสไลด์ปัจจุบัน (สไลด์ ${activeSlideIndex + 1})` : `Export Current Slide (Slide ${activeSlideIndex + 1})`}
                </div>
                <button
                  type="button"
                  data-testid="menu-export-slide-figure"
                  onClick={() => {
                    useDeckStore.getState().syncCurrentSlideFromBoard();
                    setExportMenuOpen(false);
                    setExportDialogOpen(true);
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center gap-2 cursor-pointer"
                >
                  <FileImage className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{isTh ? 'ภาพวิชาการ (SVG / PNG / PDF / TikZ)...' : 'Academic Figure (SVG / PNG / PDF / TikZ)...'}</span>
                </button>
                <button
                  type="button"
                  data-testid="menu-export-slide-thaigeo"
                  onClick={() => {
                    useDeckStore.getState().syncCurrentSlideFromBoard();
                    const liveDoc = useDocumentStore.getState().document;
                    const slideTitle = activeSlide.title || `Slide ${activeSlideIndex + 1}`;
                    const now = new Date().toISOString();
                    const content = serializeProjectFile(liveDoc, {
                      projectId: generateObjectId('proj'),
                      title: slideTitle,
                      description: activeSlide.notes ?? '',
                      createdAt: now,
                      updatedAt: now,
                      revision: 1,
                    });
                    const filename = sanitizeProjectFilename(slideTitle);
                    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = filename;
                    a.click();
                    URL.revokeObjectURL(url);
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>{isTh ? 'ส่งออกสไลด์เป็นไฟล์ (.thaigeo)' : 'Export Slide as Project (.thaigeo)'}</span>
                </button>

                <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                <button
                  type="button"
                  data-testid="btn-open-deck-manager-from-rail"
                  onClick={() => {
                    setExportMenuOpen(false);
                    setDeckModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>{isTh ? 'เปิดคลังและจัดการชุดสื่อ...' : 'Open Deck Library & Manager...'}</span>
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            data-testid="btn-present-deck"
            onClick={() => {
              useDeckStore.getState().syncCurrentSlideFromBoard();
              setPresentationMode(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
          >
            <Play className="w-3 h-3" />
            <span>{isTh ? 'นำเสนอ' : 'Present'}</span>
          </button>
          <button
            type="button"
            data-testid="btn-toggle-filmstrip"
            onClick={toggleRail}
            title={isTh ? 'ย่อแถบสไลด์เป็นแถบขนาดกะทัดรัด' : 'Collapse Filmstrip'}
            className="p-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            aria-label={isTh ? 'ย่อแถบสไลด์' : 'Collapse Filmstrip'}
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Thumbnail Filmstrip */}
      <div
        ref={stripRef}
        data-testid="deck-filmstrip-scroll"
        className="flex items-stretch gap-2 px-3 py-2 overflow-x-auto overflow-y-hidden flex-nowrap"
      >
        {activeDeck.slides.map((slide, idx) => {
          const isActive = idx === activeSlideIndex;
          return (
            <div
              key={slide.slideId}
              ref={(el) => {
                itemRefs.current[slide.slideId] = el;
              }}
              draggable
              onDragStart={() => setDragFromIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragFromIdx !== null && dragFromIdx !== idx) {
                  reorderSlide(dragFromIdx, idx);
                }
                setDragFromIdx(null);
              }}
              onDragEnd={() => setDragFromIdx(null)}
              data-testid={`deck-slide-item-${idx}`}
              onClick={() => goToSlide(idx)}
              className={`w-36 shrink-0 rounded-xl border p-1.5 transition cursor-pointer select-none ${
                isActive
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/40'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div className="relative w-full h-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-white overflow-hidden flex items-center justify-center">
                {slide.thumbnailSvg ? (
                  <div
                    className="w-full h-full [&_svg]:w-full [&_svg]:h-full pointer-events-none"
                    dangerouslySetInnerHTML={{ __html: slide.thumbnailSvg }}
                  />
                ) : (
                  <span className="text-[10px] text-slate-400">
                    {Object.keys(slide.document.objects).length} obj
                  </span>
                )}
                <span className="absolute top-1 left-1 px-1.5 py-0.2 rounded bg-slate-900/75 text-white text-[10px] font-mono-math font-bold">
                  {idx + 1}
                </span>
              </div>

              <div className="mt-1 flex items-center gap-1">
                <input
                  type="text"
                  value={slide.title}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => renameSlide(idx, e.target.value)}
                  aria-label={`Slide ${idx + 1} title`}
                  className="flex-1 min-w-0 bg-transparent text-[11px] font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-800 rounded px-1"
                />
              </div>

              <div className="mt-1 flex items-center justify-between text-slate-400">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    data-testid={`btn-slide-up-${idx}`}
                    disabled={idx === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      reorderSlide(idx, idx - 1);
                    }}
                    className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    title={isTh ? 'เลื่อนไปทางซ้าย' : 'Move Left'}
                  >
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    data-testid={`btn-slide-down-${idx}`}
                    disabled={idx === activeDeck.slides.length - 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      reorderSlide(idx, idx + 1);
                    }}
                    className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    title={isTh ? 'เลื่อนไปทางขวา' : 'Move Right'}
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    data-testid={`btn-slide-dup-${idx}`}
                    disabled={activeDeck.slides.length >= MAX_SLIDES_PER_DECK}
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicateSlide(idx);
                    }}
                    className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    title={isTh ? 'ทำสำเนาสไลด์' : 'Duplicate Slide'}
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    data-testid={`btn-slide-del-${idx}`}
                    disabled={activeDeck.slides.length <= 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSlide(idx);
                    }}
                    className="p-0.5 rounded hover:bg-rose-100 text-rose-500 disabled:opacity-30 cursor-pointer"
                    title={isTh ? 'ลบสไลด์' : 'Delete Slide'}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
