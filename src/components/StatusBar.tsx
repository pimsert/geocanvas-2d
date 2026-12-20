import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';

export function StatusBar() {
  const locale = useUIStore((s) => s.locale);
  const selectedCount = useUIStore((s) => s.selectedIds.length);
  const objectCount = useDocumentStore((s) => s.document.constructionOrder.length);
  const historyCount = useDocumentStore((s) => s.undoStack.length);
  const pointerCoords = useRuntimeStore((s) => s.pointerCoords);
  const zoomPercent = useRuntimeStore((s) => s.zoomPercent);
  const axisScaleRatio = useRuntimeStore((s) => s.axisScaleRatio);

  const t = MESSAGES[locale];

  return (
    <footer
      data-testid="status-bar"
      className="h-7 bg-slate-100 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 px-3 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 shrink-0"
    >
      <div className="flex items-center gap-3 truncate">
        <span data-testid="status-objects">
          {t.statusBar.objects}: <strong className="font-mono-math">{objectCount}</strong>
        </span>
        {selectedCount > 0 && (
          <span
            data-testid="status-selection-count"
            className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-semibold"
          >
            {locale === 'th' ? `เลือก ${selectedCount}` : `${selectedCount} selected`}
          </span>
        )}
        <span data-testid="status-history" className="hidden sm:inline">
          {t.statusBar.history}: <strong className="font-mono-math">{historyCount}</strong>
        </span>
        <span data-testid="status-scale" className="hidden md:inline">
          {t.statusBar.scaleLocked} ({axisScaleRatio.toFixed(2)})
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0 font-mono-math">
        <span data-testid="status-coords">
          {pointerCoords
            ? `(${pointerCoords[0].toFixed(2)}, ${pointerCoords[1].toFixed(2)})`
            : '(0.00, 0.00)'}
        </span>
        <span data-testid="status-zoom">{zoomPercent}%</span>
      </div>
    </footer>
  );
}
