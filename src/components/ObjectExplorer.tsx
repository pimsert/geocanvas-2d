import {
  AlertTriangle,
  ArrowUpRight,
  Circle,
  Dot,
  Eye,
  EyeOff,
  Hexagon,
  Minus,
  MoveUpRight,
  Pentagon,
  Slash,
  Target,
  Trash2,
  Triangle,
  Type,
} from 'lucide-react';
import type { EvaluatedObject } from '../geometry/evaluation/evaluator';
import type { GeoObjectDefinition } from '../geometry/model/document';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';

function fmt(n: number, digits = 2): string {
  const cleaned = Math.abs(n) < 1e-9 ? 0 : n;
  return cleaned.toFixed(digits);
}

function getKindIcon(kind: GeoObjectDefinition['kind']) {
  switch (kind) {
    case 'free_point':
      return Dot;
    case 'point_on_object':
      return Target;
    case 'line_two_points':
      return Slash;
    case 'segment_two_points':
      return Minus;
    case 'ray_two_points':
      return MoveUpRight;
    case 'vector_two_points':
      return ArrowUpRight;
    case 'circle_center_point':
    case 'circle_center_radius':
    case 'circle_three_points':
      return Circle;
    case 'triangle':
      return Triangle;
    case 'polygon':
      return Pentagon;
    case 'regular_polygon':
      return Hexagon;
    case 'text_annotation':
      return Type;
  }
}

export function formatEvaluatedSummary(
  def: GeoObjectDefinition,
  ev: EvaluatedObject | undefined,
  liveCoord?: readonly [number, number]
): string {
  if (ev && ev.status !== 'defined') {
    return ev.reason ? `undefined (${ev.reason})` : 'undefined';
  }

  switch (def.kind) {
    case 'free_point': {
      const x = liveCoord ? liveCoord[0] : ev && 'x' in ev && ev.x !== undefined ? ev.x : def.x;
      const y = liveCoord ? liveCoord[1] : ev && 'y' in ev && ev.y !== undefined ? ev.y : def.y;
      return `(${fmt(x)}, ${fmt(y)})`;
    }
    case 'point_on_object': {
      const x = liveCoord ? liveCoord[0] : ev && 'x' in ev && ev.x !== undefined ? ev.x : 0;
      const y = liveCoord ? liveCoord[1] : ev && 'y' in ev && ev.y !== undefined ? ev.y : 0;
      return `(${fmt(x)}, ${fmt(y)})`;
    }
    case 'segment_two_points':
      return ev && 'length' in ev && ev.length !== undefined ? `L = ${fmt(ev.length)}` : '—';
    case 'vector_two_points':
      return ev && 'dx' in ev && ev.dx !== undefined && ev.dy !== undefined
        ? `⟨${fmt(ev.dx)}, ${fmt(ev.dy)}⟩ • |v| = ${fmt(ev.length ?? 0)}`
        : '—';
    case 'line_two_points':
    case 'ray_two_points': {
      if (ev && 'stdform' in ev && ev.stdform) {
        const [c, a, b] = ev.stdform;
        if (Math.abs(b) < 1e-7 && Math.abs(a) > 1e-9) return `x = ${fmt(-c / a)}`;
        if (Math.abs(b) > 1e-9) {
          const m = -a / b;
          const k = -c / b;
          const sign = k >= 0 ? '+' : '-';
          return `y = ${fmt(m)}x ${sign} ${fmt(Math.abs(k))}`;
        }
      }
      return '—';
    }
    case 'circle_center_point':
    case 'circle_center_radius':
    case 'circle_three_points':
      return ev && 'radius' in ev && ev.radius !== undefined
        ? `r = ${fmt(ev.radius)} • A = ${fmt(ev.area ?? 0)}`
        : '—';
    case 'triangle':
    case 'polygon':
    case 'regular_polygon':
      return ev && 'area' in ev && 'perimeter' in ev && ev.area !== undefined
        ? `A = ${fmt(ev.area)} • P = ${fmt(ev.perimeter ?? 0)}`
        : '—';
    case 'text_annotation':
      return def.text.length > 28 ? `${def.text.slice(0, 28)}…` : def.text;
  }
}

export function ObjectExplorer() {
  const locale = useUIStore((s) => s.locale);
  const selectedId = useUIStore((s) => s.selectedId);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const setPendingDeleteId = useUIStore((s) => s.setPendingDeleteId);

  const objects = useDocumentStore((s) => s.document.objects);
  const order = useDocumentStore((s) => s.document.constructionOrder);
  const setObjectVisibility = useDocumentStore((s) => s.setObjectVisibility);
  const getCascadeDeleteIds = useDocumentStore((s) => s.getCascadeDeleteIds);
  const deleteObject = useDocumentStore((s) => s.deleteObject);

  const transientCoords = useRuntimeStore((s) => s.transientCoords);
  const evaluations = useRuntimeStore((s) => s.evaluations);

  const t = MESSAGES[locale];

  const handleRequestDelete = (id: string) => {
    const affected = getCascadeDeleteIds(id);
    if (affected.length > 1) {
      setPendingDeleteId(id);
    } else {
      if (selectedId === id) setSelectedId(null);
      deleteObject(id);
    }
  };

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
            <p className="text-[11px] mt-1 leading-relaxed">{t.explorer.emptySubtitle}</p>
          </div>
        ) : (
          order.map((id) => {
            const obj = objects[id];
            if (!obj) return null;
            const ev = evaluations[id];
            const isUndefined = ev !== undefined && ev.status !== 'defined';
            const isSelfIntersecting =
              ev !== undefined && 'isSelfIntersecting' in ev && ev.isSelfIntersecting === true;
            const live = transientCoords[id];
            const isSelected = selectedId === id;
            const Icon = getKindIcon(obj.kind);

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
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className="mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${obj.kind === 'free_point' || obj.kind === 'point_on_object' ? obj.style.fillColor : obj.style.strokeColor}18`,
                      color:
                        obj.kind === 'free_point' || obj.kind === 'point_on_object'
                          ? obj.style.fillColor
                          : obj.style.strokeColor,
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate"
                        data-testid={`explorer-name-${id}`}
                      >
                        {obj.name}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                        {t.kinds[obj.kind]}
                      </span>
                      {isUndefined && (
                        <span
                          data-testid={`explorer-undef-${id}`}
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                        >
                          <AlertTriangle className="w-2.5 h-2.5" />
                          {t.explorer.undefinedStatus}
                        </span>
                      )}
                      {isSelfIntersecting && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          {t.explorer.selfIntersecting}
                        </span>
                      )}
                    </div>
                    <div
                      className="text-[11px] font-mono-math text-slate-500 dark:text-slate-400 truncate"
                      data-testid={`explorer-coords-${id}`}
                    >
                      {formatEvaluatedSummary(obj, ev, live)}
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
                    {obj.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRequestDelete(id);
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
