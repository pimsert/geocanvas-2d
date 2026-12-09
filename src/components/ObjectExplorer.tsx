import { Eye, EyeOff, Trash2 } from 'lucide-react';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';

function formatCoord(n: number): string {
  const cleaned = Math.abs(n) < 1e-9 ? 0 : n;
  return cleaned.toFixed(2);
}

export function ObjectExplorer() {
  const locale = useUIStore((s) => s.locale);
  const selectedId = useUIStore((s) => s.selectedId);
  const setSelectedId = useUIStore((s) => s.setSelectedId);

  const objects = useDocumentStore((s) => s.document.objects);
  const order = useDocumentStore((s) => s.document.constructionOrder);
  const setObjectVisibility = useDocumentStore((s) => s.setObjectVisibility);
  const deleteObject = useDocumentStore((s) => s.deleteObject);

  const transientCoords = useRuntimeStore((s) => s.transientCoords);

  const t = MESSAGES[locale];

  return (
    <aside
      aria-label={t.explorer.title}
      data-testid="object-explorer"
      className="w-64 lg:w-72 h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0"
    >
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t.explorer.title}
        </h2>
        <span
          data-testid="explorer-count"
          className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
        >
          {order.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {order.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 text-slate-400 dark:text-slate-500">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.explorer.emptyTitle}
            </p>
            <p className="text-[11px] mt-1 leading-relaxed">
              {t.explorer.emptySubtitle}
            </p>
          </div>
        ) : (
          order.map((id) => {
            const obj = objects[id];
            if (!obj) return null;
            const live = transientCoords[id];
            const x = live ? live[0] : obj.x;
            const y = live ? live[1] : obj.y;
            const isSelected = selectedId === id;

            return (
              <div
                key={id}
                role="button"
                tabIndex={0}
                data-testid={`explorer-item-${id}`}
                onClick={() => setSelectedId(id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(id);
                  }
                }}
                className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                } ${!obj.visible ? 'opacity-55' : ''}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white dark:border-slate-900"
                    style={{ backgroundColor: obj.style.fillColor }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate"
                        data-testid={`explorer-name-${id}`}
                      >
                        {obj.name}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">
                        {t.explorer.freePoint}
                      </span>
                    </div>
                    <div
                      className="text-[11px] font-mono-math text-slate-500 dark:text-slate-400"
                      data-testid={`explorer-coords-${id}`}
                    >
                      ({formatCoord(x)}, {formatCoord(y)})
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setObjectVisibility(id, !obj.visible);
                    }}
                    title={obj.visible ? t.explorer.hideObject : t.explorer.showObject}
                    aria-label={obj.visible ? t.explorer.hideObject : t.explorer.showObject}
                    data-testid={`explorer-vis-${id}`}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {obj.visible ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (selectedId === id) setSelectedId(null);
                      deleteObject(id);
                    }}
                    title={t.explorer.deleteObject}
                    aria-label={t.explorer.deleteObject}
                    data-testid={`explorer-del-${id}`}
                    className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
