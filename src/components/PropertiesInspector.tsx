import { Eye, EyeOff, Trash2 } from 'lucide-react';
import { POINT_COLOR_PALETTE } from '../geometry/model/document';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';

export function PropertiesInspector() {
  const locale = useUIStore((s) => s.locale);
  const selectedId = useUIStore((s) => s.selectedId);
  const setSelectedId = useUIStore((s) => s.setSelectedId);

  const selectedObj = useDocumentStore((s) =>
    selectedId ? s.document.objects[selectedId] ?? null : null
  );
  const renameObject = useDocumentStore((s) => s.renameObject);
  const setObjectVisibility = useDocumentStore((s) => s.setObjectVisibility);
  const updatePointStyle = useDocumentStore((s) => s.updatePointStyle);
  const deleteObject = useDocumentStore((s) => s.deleteObject);

  const liveCoords = useRuntimeStore((s) =>
    selectedId ? s.transientCoords[selectedId] : undefined
  );

  const t = MESSAGES[locale];

  const commitRename = (rawValue: string, inputEl?: HTMLInputElement) => {
    if (!selectedObj) return;
    const trimmed = rawValue.trim();
    if (trimmed && trimmed !== selectedObj.name) {
      renameObject(selectedObj.id, trimmed);
    } else if (inputEl) {
      inputEl.value = selectedObj.name;
    }
  };

  return (
    <aside
      aria-label={t.inspector.title}
      data-testid="properties-inspector"
      className="w-64 lg:w-72 h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col shrink-0"
    >
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t.inspector.title}
        </h2>
      </div>

      {!selectedObj ? (
        <div className="flex-1 flex items-center justify-center p-5 text-center text-xs text-slate-400 dark:text-slate-500 leading-relaxed">
          {t.inspector.empty}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {/* Stable ID */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {t.inspector.objectId}
            </label>
            <div
              data-testid="inspector-stable-id"
              className="text-[11px] font-mono-math text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 truncate"
            >
              {selectedObj.id}
            </div>
          </div>

          {/* Label Name */}
          <div>
            <label
              htmlFor="inspector-name-input"
              className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
            >
              {t.inspector.name}
            </label>
            <input
              key={`${selectedObj.id}:${selectedObj.name}`}
              id="inspector-name-input"
              data-testid="inspector-name-input"
              type="text"
              defaultValue={selectedObj.name}
              maxLength={32}
              onBlur={(e) => commitRename(e.currentTarget.value, e.currentTarget)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitRename(e.currentTarget.value, e.currentTarget);
                }
              }}
              className="w-full px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Live Coordinates */}
          <div>
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {t.inspector.coordinates}
            </span>
            <div
              data-testid="inspector-coords"
              className="text-xs font-mono-math px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            >
              ({(liveCoords ? liveCoords[0] : selectedObj.x).toFixed(3)},{' '}
              {(liveCoords ? liveCoords[1] : selectedObj.y).toFixed(3)})
            </div>
          </div>

          {/* Color Swatches */}
          <div>
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              {t.inspector.color}
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {POINT_COLOR_PALETTE.map((hex) => {
                const active = selectedObj.style.fillColor === hex;
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Color ${hex}`}
                    data-testid={`inspector-color-${hex}`}
                    onClick={() => updatePointStyle(selectedObj.id, { fillColor: hex })}
                    className={`w-6 h-6 rounded-full border-2 transition cursor-pointer ${
                      active
                        ? 'border-slate-900 dark:border-white scale-110'
                        : 'border-white dark:border-slate-800'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Point Size */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="inspector-size-range"
                className="text-[11px] font-semibold text-slate-500 dark:text-slate-400"
              >
                {t.inspector.size}
              </label>
              <span className="text-[11px] font-mono-math text-slate-500 dark:text-slate-400">
                {selectedObj.style.pointSize.toFixed(1)}
              </span>
            </div>
            <input
              id="inspector-size-range"
              data-testid="inspector-size-range"
              type="range"
              min={2.5}
              max={9}
              step={0.5}
              value={selectedObj.style.pointSize}
              onChange={(e) =>
                updatePointStyle(selectedObj.id, { pointSize: Number(e.target.value) })
              }
              className="w-full accent-indigo-600 cursor-pointer"
            />
          </div>

          {/* Visibility & Delete */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setObjectVisibility(selectedObj.id, !selectedObj.visible)}
              data-testid="inspector-toggle-vis"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              {selectedObj.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{selectedObj.visible ? t.inspector.visible : t.inspector.hidden}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const id = selectedObj.id;
                setSelectedId(null);
                deleteObject(id);
              }}
              data-testid="inspector-delete"
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.inspector.delete}</span>
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
