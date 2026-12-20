import { useCallback, useEffect, useState } from 'react';
import {
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Maximize,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Save,
  StickyNote,
  Undo2,
  X,
} from 'lucide-react';
import type { GeometryEngine } from '../geometry/engine/GeometryEngine';
import {
  resolveSlidePresentationBBox,
  type PresentationViewMode,
} from '../geometry/evaluation/presentationViewport';
import { useDeckStore } from '../stores/deckStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';

interface DeckPresentationBarProps {
  engineRef: React.MutableRefObject<GeometryEngine | null>;
}

/**
 * Classroom Presentation Bar for Interactive Lesson Decks (Phase A6.3 & A4.2).
 * - Preserves full interactive point dragging, sliders, zoom, pan & dynamic labels.
 * - Keeps temporary per-slide edits isolated from saved teaching slides until explicitly saved.
 * - Presentation View Consistency: Auto Fit (default), Saved View, and Uniform Scale.
 * - Auto Fit runs ONLY on slide open / mode change / Fit View / resize — NEVER on point drag!
 */
export function DeckPresentationBar({ engineRef }: DeckPresentationBarProps) {
  const activeDeck = useDeckStore((s) => s.activeDeck);
  const activeSlideIndex = useDeckStore((s) => s.activeSlideIndex);
  const presentationViewMode = useDeckStore((s) => s.presentationViewMode);
  const setPresentationViewMode = useDeckStore((s) => s.setPresentationViewMode);
  const saveCurrentSlidePresentationView = useDeckStore((s) => s.saveCurrentSlidePresentationView);
  const prevSlide = useDeckStore((s) => s.prevSlide);
  const nextSlide = useDeckStore((s) => s.nextSlide);
  const resetCurrentSlide = useDeckStore((s) => s.resetCurrentSlideInPresentation);
  const saveCurrentSlideState = useDeckStore((s) => s.saveCurrentSlideStateFromPresentation);
  const clearPresentationDrafts = useDeckStore((s) => s.clearPresentationDrafts);

  const locale = useUIStore((s) => s.locale);
  const hideAuxiliaryInPresentation = useUIStore((s) => s.hideAuxiliaryInPresentation);
  const setPresentationMode = useUIStore((s) => s.setPresentationMode);
  const isTh = locale === 'th';

  const [showNotes, setShowNotes] = useState(false);
  const [savedNotice, setSavedNotice] = useState<'slide' | 'view' | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));

  const applyPresentationViewport = useCallback(
    (modeOverride?: PresentationViewMode) => {
      const deck = useDeckStore.getState().activeDeck;
      const idx = useDeckStore.getState().activeSlideIndex;
      const slide = deck?.slides[idx];
      if (!deck || !slide || !engineRef.current) return;
      const boardEl = document.getElementById('thaigeo-board-canvas');
      const wPx = boardEl?.clientWidth || window.innerWidth || 1200;
      const hPx = boardEl?.clientHeight || window.innerHeight || 720;
      const mode = modeOverride ?? useDeckStore.getState().presentationViewMode;
      const bbox = resolveSlidePresentationBBox({
        document: slide.document,
        savedPresentationView: slide.presentationView,
        mode,
        uniformWorldHeight: deck.uniformWorldHeight,
        viewportWidthPx: wPx,
        viewportHeightPx: hPx,
        includeAuxiliary: !hideAuxiliaryInPresentation,
      });
      engineRef.current.setViewportBoundingBox(bbox);
    },
    [engineRef, hideAuxiliaryInPresentation]
  );

  // Apply presentation viewport on slide change or view mode change (NEVER on point drag!)
  useEffect(() => {
    const id = window.setTimeout(() => {
      applyPresentationViewport();
    }, 40);
    return () => window.clearTimeout(id);
  }, [activeSlideIndex, presentationViewMode, applyPresentationViewport]);

  // Reframe cleanly on window resize or fullscreen toggle
  useEffect(() => {
    const onResizeOrFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      window.setTimeout(() => {
        engineRef.current?.resize();
        applyPresentationViewport();
      }, 60);
    };
    window.addEventListener('resize', onResizeOrFs);
    document.addEventListener('fullscreenchange', onResizeOrFs);
    return () => {
      window.removeEventListener('resize', onResizeOrFs);
      document.removeEventListener('fullscreenchange', onResizeOrFs);
    };
  }, [engineRef, applyPresentationViewport]);

  // ArrowLeft / ArrowRight classroom slide navigation (never interferes with inputs/selects/contenteditable)
  useEffect(() => {
    if (!activeDeck) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.getAttribute('role') === 'button')
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        useDeckStore.getState().nextSlide();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        useDeckStore.getState().prevSlide();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDeck]);

  if (!activeDeck) return null;
  const slide = activeDeck.slides[activeSlideIndex];
  if (!slide) return null;

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore browser fullscreen restrictions
    }
  };

  const handleExit = () => {
    if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
    }
    clearPresentationDrafts();
    setPresentationMode(false);
  };

  const handleSaveView = async () => {
    const currentBBox = useRuntimeStore.getState().boundingBox;
    const ok = await saveCurrentSlidePresentationView(currentBBox);
    if (ok) {
      setSavedNotice('view');
      window.setTimeout(() => setSavedNotice(null), 1600);
    }
  };

  const handleRestoreSavedView = () => {
    if (!slide.presentationView) return;
    applyPresentationViewport('saved_view');
  };

  return (
    <div
      data-testid="deck-presentation-bar"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 max-w-[96vw]"
    >
      {showNotes && slide.notes.trim() && (
        <div
          data-testid="deck-presentation-notes"
          className="px-4 py-2 rounded-xl bg-slate-900/90 text-slate-100 text-xs max-w-lg shadow-xl border border-slate-700"
        >
          {slide.notes}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-slate-900/92 text-white shadow-2xl border border-slate-700/80 text-xs backdrop-blur-sm">
        <button
          type="button"
          data-testid="btn-present-prev"
          disabled={activeSlideIndex === 0}
          onClick={prevSlide}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
          aria-label="Previous slide"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="px-2 text-center min-w-[120px]">
          <span
            data-testid="present-slide-counter"
            className="font-mono-math font-bold text-indigo-300 mr-2"
          >
            {activeSlideIndex + 1} / {activeDeck.slides.length}
          </span>
          <span data-testid="present-slide-title" className="font-semibold">
            {slide.title}
          </span>
        </div>

        <button
          type="button"
          data-testid="btn-present-next"
          disabled={activeSlideIndex >= activeDeck.slides.length - 1}
          onClick={nextSlide}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
          aria-label="Next slide"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-slate-700 mx-0.5" />

        {/* Phase A4.2: Presentation View Consistency Controls */}
        <select
          data-testid="pres-view-mode"
          aria-label={isTh ? 'โหมดมุมมองนำเสนอ' : 'Presentation View Mode'}
          value={presentationViewMode}
          onChange={(e) => setPresentationViewMode(e.target.value as PresentationViewMode)}
          className="h-7 px-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-[11px] font-medium cursor-pointer"
        >
          <option value="auto_fit">{isTh ? 'Auto Fit (พอดีจอ)' : 'Auto Fit'}</option>
          <option value="saved_view">{isTh ? 'Saved View (มุมมองที่บันทึก)' : 'Saved View'}</option>
          <option value="uniform_scale">{isTh ? 'Uniform Scale (มาตราส่วนคงที่)' : 'Uniform Scale'}</option>
        </select>

        <button
          type="button"
          data-testid="pres-btn-fit-view"
          onClick={() => applyPresentationViewport('auto_fit')}
          title={isTh ? 'จัดขนาดให้พอดีจอ (Fit View)' : 'Fit View'}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
          aria-label={isTh ? 'จัดขนาดให้พอดีจอ' : 'Fit View'}
        >
          <Maximize className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          data-testid="pres-btn-zoom-in"
          onClick={() => engineRef.current?.zoomIn()}
          title={isTh ? 'ขยาย (Zoom In)' : 'Zoom In'}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
          aria-label="Zoom In"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          data-testid="pres-btn-zoom-out"
          onClick={() => engineRef.current?.zoomOut()}
          title={isTh ? 'ย่อ (Zoom Out)' : 'Zoom Out'}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
          aria-label="Zoom Out"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          data-testid="pres-btn-save-view"
          onClick={() => void handleSaveView()}
          title={
            isTh
              ? 'บันทึกมุมมองนำเสนอของสไลด์นี้ (ไม่บันทึกพิกัดวัตถุที่ลากชั่วคราว)'
              : 'Save Presentation View for this slide (does not save temporary point drags)'
          }
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 cursor-pointer"
        >
          <BookmarkCheck className="w-3.5 h-3.5" />
          <span className="hidden md:inline">
            {savedNotice === 'view'
              ? isTh
                ? 'บันทึกมุมมองแล้ว'
                : 'View Saved'
              : isTh
                ? 'บันทึกมุมมอง'
                : 'Save View'}
          </span>
        </button>

        <button
          type="button"
          data-testid="pres-btn-restore-view"
          disabled={!slide.presentationView}
          onClick={handleRestoreSavedView}
          title={isTh ? 'คืนค่ามุมมองนำเสนอที่บันทึกไว้' : 'Restore Saved Presentation View'}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
          aria-label={isTh ? 'คืนค่ามุมมองที่บันทึก' : 'Restore Saved View'}
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-5 bg-slate-700 mx-0.5" />

        <button
          type="button"
          data-testid="btn-present-reset-slide"
          onClick={() => {
            resetCurrentSlide();
            window.setTimeout(() => applyPresentationViewport(), 40);
          }}
          title={isTh ? 'รีเซ็ตสไลด์นี้กลับสู่ค่าที่เตรียมไว้' : 'Reset current slide to saved state'}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-600/80 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isTh ? 'รีเซ็ตสไลด์' : 'Reset Slide'}</span>
        </button>

        <button
          type="button"
          data-testid="btn-present-save-slide"
          onClick={async () => {
            const ok = await saveCurrentSlideState();
            if (ok) {
              setSavedNotice('slide');
              window.setTimeout(() => setSavedNotice(null), 1600);
            }
          }}
          title={
            isTh
              ? 'บันทึกสถานะปัจจุบันลงในสไลด์ต้นฉบับ (ต้องกดยืนยันเองเท่านั้น)'
              : 'Explicitly save current state back into this slide'
          }
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-medium cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>
            {savedNotice === 'slide'
              ? isTh
                ? 'บันทึกแล้ว'
                : 'Saved'
              : isTh
                ? 'บันทึกสถานะ'
                : 'Save State'}
          </span>
        </button>

        {slide.notes.trim() && (
          <button
            type="button"
            data-testid="btn-present-notes"
            onClick={() => setShowNotes((v) => !v)}
            className={`p-1.5 rounded-lg cursor-pointer ${
              showNotes ? 'bg-indigo-600' : 'bg-slate-800 hover:bg-slate-700'
            }`}
            title={isTh ? 'บันทึกช่วยสอน' : 'Teaching Notes'}
          >
            <StickyNote className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          data-testid="btn-present-fullscreen"
          onClick={() => void toggleFullscreen()}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
          title={isTh ? 'เต็มหน้าจอ' : 'Toggle Fullscreen'}
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          data-testid="btn-present-exit"
          onClick={handleExit}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 font-semibold cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>{isTh ? 'ออก' : 'Exit'}</span>
        </button>
      </div>
    </div>
  );
}
