import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  RotateCcw,
  Save,
  StickyNote,
  X,
} from 'lucide-react';
import { useDeckStore } from '../stores/deckStore';
import { useUIStore } from '../stores/uiStore';

/**
 * Classroom Presentation Bar for Interactive Lesson Decks (Phase A6.3).
 * - Preserves full interactive point dragging, sliders, zoom, pan & dynamic labels.
 * - Keeps temporary per-slide edits isolated from saved teaching slides until explicitly saved.
 * - Left/Right arrow navigation guarded against focused inputs/controls; Escape exits cleanly.
 */
export function DeckPresentationBar() {
  const activeDeck = useDeckStore((s) => s.activeDeck);
  const activeSlideIndex = useDeckStore((s) => s.activeSlideIndex);
  const prevSlide = useDeckStore((s) => s.prevSlide);
  const nextSlide = useDeckStore((s) => s.nextSlide);
  const resetCurrentSlide = useDeckStore((s) => s.resetCurrentSlideInPresentation);
  const saveCurrentSlideState = useDeckStore((s) => s.saveCurrentSlideStateFromPresentation);
  const clearPresentationDrafts = useDeckStore((s) => s.clearPresentationDrafts);

  const locale = useUIStore((s) => s.locale);
  const setPresentationMode = useUIStore((s) => s.setPresentationMode);
  const isTh = locale === 'th';

  const [showNotes, setShowNotes] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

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

  return (
    <div
      data-testid="deck-presentation-bar"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 max-w-[95vw]"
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

        <div className="px-2 text-center min-w-[140px]">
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

        <div className="w-px h-5 bg-slate-700 mx-1" />

        <button
          type="button"
          data-testid="btn-present-reset-slide"
          onClick={resetCurrentSlide}
          title={isTh ? 'รีเซ็ตสไลด์นี้กลับสู่ค่าที่เตรียมไว้' : 'Reset current slide to saved state'}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-600/80 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isTh ? 'รีเซ็ตสไลด์นี้' : 'Reset Slide'}</span>
        </button>

        <button
          type="button"
          data-testid="btn-present-save-slide"
          onClick={async () => {
            const ok = await saveCurrentSlideState();
            if (ok) {
              setSavedNotice(true);
              window.setTimeout(() => setSavedNotice(false), 1800);
            }
          }}
          title={isTh ? 'บันทึกสถานะปัจจุบันทับสไลด์นี้' : 'Save current state to replace this slide'}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-semibold cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>
            {savedNotice
              ? isTh
                ? 'บันทึกแล้ว'
                : 'Saved!'
              : isTh
                ? 'บันทึกสถานะสไลด์'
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
          title={isTh ? 'เต็มจอ' : 'Fullscreen'}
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
          <span>{isTh ? 'ออก (Esc)' : 'Exit (Esc)'}</span>
        </button>
      </div>
    </div>
  );
}
