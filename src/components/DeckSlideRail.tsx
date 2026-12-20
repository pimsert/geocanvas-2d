import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Copy,
  FilePlus2,
  FolderOpen,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Presentation,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useDeckStore } from '../stores/deckStore';
import { useUIStore } from '../stores/uiStore';

export function DeckSlideRail() {
  const activeDeck = useDeckStore((s) => s.activeDeck);
  const activeSlideIndex = useDeckStore((s) => s.activeSlideIndex);
  const railOpen = useDeckStore((s) => s.railOpen);
  const toggleRail = useDeckStore((s) => s.toggleRail);
  const saveStatus = useDeckStore((s) => s.saveStatus);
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
  const saveActiveDeck = useDeckStore((s) => s.saveActiveDeck);
  const closeDeck = useDeckStore((s) => s.closeDeck);
  const setDeckModalOpen = useDeckStore((s) => s.setDeckModalOpen);

  const locale = useUIStore((s) => s.locale);
  const setPresentationMode = useUIStore((s) => s.setPresentationMode);
  const isTh = locale === 'th';

  if (!activeDeck) return null;

  if (!railOpen) {
    return (
      <div className="w-9 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col items-center py-2 gap-2 shrink-0">
        <button
          type="button"
          data-testid="btn-expand-deck-rail"
          onClick={toggleRail}
          title={isTh ? 'แสดงแถบสไลด์' : 'Show Slide Sidebar'}
          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <PanelLeftOpen className="w-4 h-4 text-indigo-600" />
        </button>
        <div className="text-[10px] font-mono-math font-bold text-slate-500">
          {activeSlideIndex + 1}/{activeDeck.slides.length}
        </div>
      </div>
    );
  }

  const currentSlide = activeDeck.slides[activeSlideIndex];

  return (
    <aside
      data-testid="deck-slide-rail"
      aria-label={isTh ? 'สไลด์ชุดสื่อการสอน' : 'Lesson Deck Slides'}
      className="w-56 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0 overflow-hidden"
    >
      {/* Deck Header */}
      <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 space-y-1.5 bg-white dark:bg-slate-900">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span
              data-testid="deck-rail-title"
              className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate"
              title={activeDeck.title}
            >
              {activeDeck.title}
            </span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              data-testid="btn-collapse-deck-rail"
              onClick={toggleRail}
              title={isTh ? 'ซ่อนแถบสไลด์' : 'Collapse Slide Sidebar'}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="deck-rail-batch-import"
              onClick={() => useUIStore.getState().setBatchImportOpen(true)}
              title={isTh ? 'นำเข้าหลายไฟล์ (.ggb / .thaigeo) เป็นสไลด์' : 'Batch import (.ggb / .thaigeo) as slides'}
              className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
            >
              {isTh ? '+ นำเข้าไฟล์' : '+ Import'}
            </button>
            <button
              type="button"
              data-testid="btn-close-active-deck"
              onClick={() => {
                if (saveStatus === 'unsaved') {
                  useUIStore.getState().setPendingGuardAction({
                    label: isTh ? 'ปิดชุดสื่อการสอน' : 'Close Lesson Deck',
                    onDiscard: closeDeck,
                  });
                } else {
                  closeDeck();
                }
              }}
              title={isTh ? 'ปิดชุดสื่อการสอน' : 'Close Lesson Deck'}
              className="p-1 rounded hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 text-[11px]">
          <button
            type="button"
            data-testid="btn-save-deck"
            onClick={() => void saveActiveDeck()}
            className="inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            <Save className="w-3 h-3" />
            <span>
              {saveStatus === 'saving'
                ? '...'
                : saveStatus === 'unsaved'
                  ? isTh
                    ? 'บันทึก*'
                    : 'Save*'
                  : isTh
                    ? 'บันทึกชุดสื่อ'
                    : 'Save Deck'}
            </span>
          </button>
          <button
            type="button"
            data-testid="btn-present-deck"
            onClick={() => {
              useDeckStore.getState().syncCurrentSlideFromBoard();
              setPresentationMode(true);
            }}
            className="inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
          >
            <Presentation className="w-3 h-3" />
            <span>{isTh ? 'นำเสนอ' : 'Present'}</span>
          </button>
        </div>
      </div>

      {/* Ordered Slide Thumbnails */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2" data-testid="deck-slides-list">
        {activeDeck.slides.map((slide, idx) => {
          const active = idx === activeSlideIndex;
          return (
            <div
              key={slide.slideId}
              data-testid={`deck-slide-item-${idx}`}
              onClick={() => goToSlide(idx)}
              className={`rounded-xl border p-1.5 transition cursor-pointer ${
                active
                  ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500/40'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:border-indigo-300'
              }`}
            >
              {/* Thumbnail Preview */}
              <div className="h-20 rounded-lg bg-white border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center relative">
                {slide.thumbnailSvg ? (
                  <div
                    className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
                    dangerouslySetInnerHTML={{ __html: slide.thumbnailSvg }}
                  />
                ) : (
                  <span className="text-[10px] text-slate-400">
                    {Object.keys(slide.document.objects).length} obj
                  </span>
                )}
                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-mono-math font-bold">
                  {idx + 1}
                </span>
              </div>

              {/* Editable Slide Title + Actions */}
              <div className="mt-1.5 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <input
                  type="text"
                  data-testid={`deck-slide-title-${idx}`}
                  value={slide.title}
                  onChange={(e) => renameSlide(idx, e.target.value)}
                  className="flex-1 min-w-0 px-1.5 py-0.5 text-[11px] font-semibold rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 bg-transparent text-slate-800 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900"
                />
              </div>

              <div
                className="mt-1 flex items-center justify-between text-slate-500"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    data-testid={`btn-slide-up-${idx}`}
                    disabled={idx === 0}
                    onClick={() => reorderSlide(idx, idx - 1)}
                    title={isTh ? 'เลื่อนขึ้น' : 'Move Up'}
                    className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    data-testid={`btn-slide-down-${idx}`}
                    disabled={idx === activeDeck.slides.length - 1}
                    onClick={() => reorderSlide(idx, idx + 1)}
                    title={isTh ? 'เลื่อนลง' : 'Move Down'}
                    className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    data-testid={`btn-slide-dup-${idx}`}
                    onClick={() => duplicateSlide(idx)}
                    title={isTh ? 'ทำสำเนาสไลด์' : 'Duplicate Slide'}
                    className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    data-testid={`btn-slide-del-${idx}`}
                    disabled={activeDeck.slides.length <= 1}
                    onClick={() => deleteSlide(idx)}
                    title={isTh ? 'ลบสไลด์' : 'Delete Slide'}
                    className="p-0.5 rounded text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/50 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Optional Teaching Notes for Active Slide */}
      {currentSlide && (
        <div className="px-2 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
            {isTh ? 'บันทึกช่วยสอน (Teaching Notes)' : 'Teaching Notes'}
          </label>
          <textarea
            rows={2}
            data-testid="deck-slide-notes"
            value={currentSlide.notes}
            onChange={(e) => updateSlideNotes(activeSlideIndex, e.target.value)}
            placeholder={isTh ? 'บันทึกประเด็นสำหรับอธิบายหน้าชั้น...' : 'Optional notes for this slide...'}
            className="w-full px-2 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 resize-none"
          />
        </div>
      )}

      {/* Footer Add Slide + Prev/Next */}
      <div className="p-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 bg-white dark:bg-slate-900">
        <div className="grid grid-cols-2 gap-1 text-[10px]">
          <button
            type="button"
            data-testid="btn-add-blank-slide"
            onClick={() => addBlankSlide()}
            className="inline-flex items-center justify-center gap-1 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FilePlus2 className="w-3 h-3" />
            <span>{isTh ? 'สไลด์ว่าง' : 'Blank'}</span>
          </button>
          <button
            type="button"
            data-testid="btn-add-current-slide"
            onClick={() => addCurrentBoardAsSlide()}
            className="inline-flex items-center justify-center gap-1 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>{isTh ? 'คัดลอกกระดาน' : 'Copy Board'}</span>
          </button>
        </div>
        <button
          type="button"
          data-testid="btn-open-deck-manager-from-rail"
          onClick={() => setDeckModalOpen(true)}
          className="w-full inline-flex items-center justify-center gap-1 py-1 text-[10px] rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 font-medium cursor-pointer"
        >
          <FolderOpen className="w-3 h-3" />
          <span>{isTh ? 'จัดการชุดสื่อ / PDF / .thaigeodeck' : 'Manage / PDF / .thaigeodeck'}</span>
        </button>
        <div className="flex items-center justify-between pt-0.5">
          <button
            type="button"
            data-testid="btn-rail-prev"
            disabled={activeSlideIndex === 0}
            onClick={prevSlide}
            className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono-math font-semibold text-slate-600 dark:text-slate-300">
            {activeSlideIndex + 1} / {activeDeck.slides.length}
          </span>
          <button
            type="button"
            data-testid="btn-rail-next"
            disabled={activeSlideIndex >= activeDeck.slides.length - 1}
            onClick={nextSlide}
            className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
