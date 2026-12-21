import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Maximize,
  Maximize2,
  Minimize2,
  Minus,
  MoreHorizontal,
  Pin,
  PinOff,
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

const AUTO_HIDE_MS = 3800;

/**
 * Single-Row Auto-Hide Presentation Toolbar for Interactive Lesson Decks (Phase A4.3).
 * - Compact single-row layout on Desktop; secondary controls move to Overflow Menu on narrow screens.
 * - Auto-hides after ~3.8s of inactivity unless pinned, focused, or a menu/notes popover is open.
 * - Bottom hot-zone reveals the toolbar on pointer hover or touch tap.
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
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [toolbarVisible, setToolbarVisible] = useState(true);
  const [hasFocusInside, setHasFocusInside] = useState(false);
  const [savedNotice, setSavedNotice] = useState<'slide' | 'view' | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  const hideTimerRef = useRef<number | null>(null);

  const scheduleAutoHide = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (pinned || overflowOpen || showNotes || hasFocusInside) return;
    hideTimerRef.current = window.setTimeout(() => {
      setToolbarVisible(false);
    }, AUTO_HIDE_MS);
  }, [pinned, overflowOpen, showNotes, hasFocusInside]);

  const revealToolbar = useCallback(() => {
    setToolbarVisible(true);
    scheduleAutoHide();
  }, [scheduleAutoHide]);

  useEffect(() => {
    scheduleAutoHide();
    return () => {
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    };
  }, [scheduleAutoHide]);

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

  // ArrowLeft / ArrowRight classroom slide navigation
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
        revealToolbar();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        useDeckStore.getState().prevSlide();
        revealToolbar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDeck, revealToolbar]);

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

  const isShown = toolbarVisible || pinned || overflowOpen || showNotes || hasFocusInside;

  return (
    <>
      {/* Bottom Hot Zone to reveal auto-hidden Presentation Toolbar on hover or touch */}
      <div
        data-testid="pres-hot-zone"
        onMouseEnter={revealToolbar}
        onTouchStart={revealToolbar}
        onClick={revealToolbar}
        className="fixed bottom-0 inset-x-0 h-10 z-40"
      />

      <div
        data-testid="deck-presentation-bar"
        data-visible={isShown ? 'true' : 'false'}
        onMouseEnter={revealToolbar}
        onMouseMove={revealToolbar}
        onFocusCapture={() => {
          setHasFocusInside(true);
          setToolbarVisible(true);
        }}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setHasFocusInside(false);
          }
        }}
        className={`fixed bottom-3 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 max-w-[98vw] transition-all duration-200 ${
          isShown ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        {showNotes && slide.notes.trim() && (
          <div
            data-testid="deck-presentation-notes"
            className="px-4 py-2 rounded-xl bg-slate-900/95 text-slate-100 text-xs max-w-lg shadow-xl border border-slate-700"
          >
            {slide.notes}
          </div>
        )}

        {/* Narrow-screen Overflow Menu */}
        {overflowOpen && (
          <div
            data-testid="pres-overflow-menu"
            className="p-2 rounded-xl bg-slate-900/95 text-white border border-slate-700 shadow-2xl flex flex-wrap items-center gap-1.5 text-xs"
          >
            <button
              type="button"
              onClick={() => {
                engineRef.current?.zoomIn();
                revealToolbar();
              }}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
            >
              {isTh ? 'ขยาย (+)' : 'Zoom In'}
            </button>
            <button
              type="button"
              onClick={() => {
                engineRef.current?.zoomOut();
                revealToolbar();
              }}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
            >
              {isTh ? 'ย่อ (−)' : 'Zoom Out'}
            </button>
            <button
              type="button"
              onClick={() => {
                applyPresentationViewport('auto_fit');
                revealToolbar();
              }}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
            >
              {isTh ? 'พอดีจอ / รีเซ็ตมุมมอง' : 'Fit / Reset View'}
            </button>
            <button
              type="button"
              onClick={() => void handleSaveView()}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-indigo-600 cursor-pointer"
            >
              {isTh ? 'บันทึกมุมมอง' : 'Save View'}
            </button>
            <button
              type="button"
              disabled={!slide.presentationView}
              onClick={handleRestoreSavedView}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
            >
              {isTh ? 'คืนมุมมอง' : 'Restore View'}
            </button>
            <button
              type="button"
              onClick={() => {
                resetCurrentSlide();
                window.setTimeout(() => applyPresentationViewport(), 40);
              }}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-amber-600 cursor-pointer"
            >
              {isTh ? 'รีเซ็ตสไลด์' : 'Reset Slide'}
            </button>
          </div>
        )}

        {/* Single-Row Compact Presentation Toolbar */}
        <div className="flex flex-nowrap items-center gap-1 px-2.5 py-1.5 rounded-2xl bg-slate-900/92 text-white shadow-2xl border border-slate-700/80 text-xs backdrop-blur-sm whitespace-nowrap">
          {/* Slide Navigation */}
          <button
            type="button"
            data-testid="btn-present-prev"
            disabled={activeSlideIndex === 0}
            onClick={prevSlide}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer shrink-0"
            title={isTh ? 'สไลด์ก่อนหน้า (←)' : 'Previous slide (←)'}
            aria-label="Previous slide"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="px-1.5 flex items-center gap-1.5 min-w-0 max-w-[160px] sm:max-w-[200px]">
            <span
              data-testid="present-slide-counter"
              className="font-mono-math font-bold text-indigo-300 shrink-0"
            >
              {activeSlideIndex + 1} / {activeDeck.slides.length}
            </span>
            <span
              data-testid="present-slide-title"
              title={slide.title}
              className="font-semibold truncate"
            >
              {slide.title}
            </span>
          </div>

          <button
            type="button"
            data-testid="btn-present-next"
            disabled={activeSlideIndex >= activeDeck.slides.length - 1}
            onClick={nextSlide}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer shrink-0"
            title={isTh ? 'สไลด์ถัดไป (→)' : 'Next slide (→)'}
            aria-label="Next slide"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-700 mx-0.5 shrink-0" />

          {/* Desktop View Controls (kept in single row) */}
          <select
            data-testid="pres-view-mode"
            aria-label={isTh ? 'โหมดมุมมองนำเสนอ' : 'Presentation View Mode'}
            value={presentationViewMode}
            onChange={(e) => setPresentationViewMode(e.target.value as PresentationViewMode)}
            className="hidden md:block h-7 px-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-[11px] font-medium cursor-pointer shrink-0"
          >
            <option value="auto_fit">{isTh ? 'Auto Fit' : 'Auto Fit'}</option>
            <option value="saved_view">{isTh ? 'Saved View' : 'Saved View'}</option>
            <option value="uniform_scale">{isTh ? 'Uniform' : 'Uniform'}</option>
          </select>

          <button
            type="button"
            data-testid="pres-btn-fit-view"
            onClick={() => {
              applyPresentationViewport('auto_fit');
              revealToolbar();
            }}
            title={isTh ? 'จัดขนาดให้พอดีจอ / รีเซ็ตมุมมอง (Fit / Reset View)' : 'Fit / Reset View'}
            className="hidden md:inline-flex p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer shrink-0"
            aria-label={isTh ? 'จัดขนาดให้พอดีจอ / รีเซ็ตมุมมอง' : 'Fit / Reset View'}
          >
            <Maximize className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="pres-btn-zoom-in"
            onClick={() => {
              engineRef.current?.zoomIn();
              revealToolbar();
            }}
            title={isTh ? 'ขยาย (Zoom In)' : 'Zoom In'}
            className="hidden md:inline-flex p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer shrink-0"
            aria-label="Zoom In"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="pres-btn-zoom-out"
            onClick={() => {
              engineRef.current?.zoomOut();
              revealToolbar();
            }}
            title={isTh ? 'ย่อ (Zoom Out)' : 'Zoom Out'}
            className="hidden md:inline-flex p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer shrink-0"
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
                ? 'บันทึกมุมมองนำเสนอของสไลด์นี้ (Save View)'
                : 'Save Presentation View for this slide'
            }
            className={`hidden md:inline-flex p-1.5 rounded-lg cursor-pointer shrink-0 ${
              savedNotice === 'view' ? 'bg-indigo-600' : 'bg-slate-800 hover:bg-indigo-600'
            }`}
            aria-label={isTh ? 'บันทึกมุมมองนำเสนอ' : 'Save Presentation View'}
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="pres-btn-restore-view"
            disabled={!slide.presentationView}
            onClick={handleRestoreSavedView}
            title={isTh ? 'คืนค่ามุมมองที่บันทึกไว้ (Restore View)' : 'Restore Saved View'}
            className="hidden md:inline-flex p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer shrink-0"
            aria-label={isTh ? 'คืนค่ามุมมองที่บันทึก' : 'Restore Saved View'}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="btn-present-reset-slide"
            onClick={() => {
              resetCurrentSlide();
              window.setTimeout(() => applyPresentationViewport(), 40);
            }}
            title={isTh ? 'รีเซ็ตสไลด์นี้กลับสู่ต้นฉบับ (Reset Slide)' : 'Reset Slide'}
            className="hidden md:inline-flex p-1.5 rounded-lg bg-slate-800 hover:bg-amber-600/80 cursor-pointer shrink-0"
            aria-label={isTh ? 'รีเซ็ตสไลด์' : 'Reset Slide'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {/* Narrow-screen Overflow Trigger */}
          <button
            type="button"
            data-testid="pres-overflow-btn"
            onClick={() => setOverflowOpen((v) => !v)}
            title={isTh ? 'ตัวเลือกเพิ่มเติม' : 'More Options'}
            className="md:hidden p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer shrink-0"
            aria-label="More Options"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>

          {slide.notes.trim() && (
            <button
              type="button"
              data-testid="btn-present-notes"
              onClick={() => setShowNotes((v) => !v)}
              className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
                showNotes ? 'bg-indigo-600' : 'bg-slate-800 hover:bg-slate-700'
              }`}
              title={isTh ? 'บันทึกช่วยสอน (Teaching Notes)' : 'Teaching Notes'}
              aria-label="Teaching Notes"
            >
              <StickyNote className="w-3.5 h-3.5" />
            </button>
          )}

          <div className="w-px h-5 bg-slate-700 mx-0.5 shrink-0" />

          {/* Right Group: Save State, Pin, Fullscreen, Exit — ALWAYS together on the same row */}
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
                ? 'บันทึกสถานะปัจจุบันลงในสไลด์ต้นฉบับ (Save State)'
                : 'Save current state into this slide'
            }
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-medium cursor-pointer shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">
              {savedNotice === 'slide' ? (isTh ? 'บันทึกแล้ว' : 'Saved') : isTh ? 'บันทึกสถานะ' : 'Save State'}
            </span>
          </button>

          <button
            type="button"
            data-testid="pres-btn-pin"
            onClick={() => {
              setPinned((p) => !p);
              setToolbarVisible(true);
            }}
            title={
              pinned
                ? isTh
                  ? 'เลิกปักหมุดแถบเครื่องมือ (เปิด Auto-Hide)'
                  : 'Unpin Toolbar (Enable Auto-Hide)'
                : isTh
                  ? 'ปักหมุดแถบเครื่องมือ (ไม่ซ่อนอัตโนมัติ)'
                  : 'Pin Toolbar (Keep Visible)'
            }
            aria-pressed={pinned}
            className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
              pinned ? 'bg-indigo-600' : 'bg-slate-800 hover:bg-slate-700'
            }`}
          >
            {pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            data-testid="btn-present-fullscreen"
            onClick={() => void toggleFullscreen()}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer shrink-0"
            title={isTh ? 'เต็มหน้าจอ (Fullscreen)' : 'Toggle Fullscreen'}
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            data-testid="btn-present-exit"
            onClick={handleExit}
            title={isTh ? 'ออกจากโหมดนำเสนอ (Exit)' : 'Exit Presentation'}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 font-semibold cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isTh ? 'ออก' : 'Exit'}</span>
          </button>
        </div>
      </div>
    </>
  );
}
