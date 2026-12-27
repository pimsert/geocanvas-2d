import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Circle,
  Copy,
  Dot,
  Eye,
  EyeOff,
  Folder,
  FunctionSquare,
  Hexagon,
  Minus,
  MoreVertical,
  MoveUpRight,
  Pause,
  Pentagon,
  Play,
  Ruler,
  PanelLeftClose,
  Search,
  Slash,
  SlidersHorizontal,
  Spline,
  Target,
  Trash2,
  Triangle,
  Type,
} from 'lucide-react';
import type { EvaluatedObject } from '../geometry/evaluation/evaluator';
import {
  isCircleKind,
  isConicKind,
  isLinearKind,
  isPointKind,
  isPolygonKind,
  type GeoObjectDefinition,
} from '../geometry/model/document';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';

function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '—';
  const cleaned = Math.abs(n) < 1e-9 ? 0 : n;
  return cleaned.toFixed(digits);
}

function getKindIcon(kind: GeoObjectDefinition['kind']) {
  if (kind === 'free_point') return Dot;
  if (isPointKind(kind)) return Target;
  if (kind === 'segment_two_points') return Minus;
  if (kind === 'ray_two_points') return MoveUpRight;
  if (kind === 'vector_two_points') return ArrowUpRight;
  if (isLinearKind(kind)) return Slash;
  if (isCircleKind(kind)) return Circle;
  if (kind === 'triangle') return Triangle;
  if (kind === 'regular_polygon') return Hexagon;
  if (isPolygonKind(kind)) return Pentagon;
  if (kind === 'numeric_slider') return SlidersHorizontal;
  if (kind === 'numeric_expression' || kind === 'function_plot' || kind === 'parametric_curve') {
    return FunctionSquare;
  }
  if (kind === 'measurement') return Ruler;
  if (isConicKind(kind)) return Spline;
  if (kind === 'transformed_object') return Target;
  return Type;
}

export function formatEvaluatedSummary(
  def: GeoObjectDefinition,
  ev: EvaluatedObject | undefined,
  liveCoord?: readonly [number, number]
): string {
  if (ev && ev.status !== 'defined') {
    return ev.reason ? `undefined (${ev.reason})` : 'undefined';
  }

  if (isPointKind(def.kind)) {
    const x =
      liveCoord?.[0] ??
      (ev && 'x' in ev && ev.x !== undefined ? ev.x : def.kind === 'free_point' ? def.x : NaN);
    const y =
      liveCoord?.[1] ??
      (ev && 'y' in ev && ev.y !== undefined ? ev.y : def.kind === 'free_point' ? def.y : NaN);
    return Number.isFinite(x) && Number.isFinite(y) ? `(${fmt(x)}, ${fmt(y)})` : '—';
  }

  if (def.kind === 'segment_two_points') {
    return ev && 'length' in ev && ev.length !== undefined ? `L = ${fmt(ev.length)}` : '—';
  }
  if (def.kind === 'vector_two_points') {
    return ev && 'dx' in ev && ev.dx !== undefined && ev.dy !== undefined
      ? `⟨${fmt(ev.dx)}, ${fmt(ev.dy)}⟩ • |v| = ${fmt(ev.length ?? 0)}`
      : '—';
  }
  if (isLinearKind(def.kind)) {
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
  if (isCircleKind(def.kind)) {
    return ev && 'radius' in ev && ev.radius !== undefined
      ? `r = ${fmt(ev.radius)} • A = ${fmt(ev.area ?? 0)}`
      : '—';
  }
  if (isPolygonKind(def.kind)) {
    return ev && 'area' in ev && 'perimeter' in ev && ev.area !== undefined
      ? `A = ${fmt(ev.area)} • P = ${fmt(ev.perimeter ?? 0)}`
      : '—';
  }
  if (def.kind === 'text_annotation') {
    return def.text.length > 28 ? `${def.text.slice(0, 28)}…` : def.text;
  }
  if (def.kind === 'numeric_slider') {
    const val = ev && ev.kind === 'numeric_slider' && ev.value !== undefined ? ev.value : def.value;
    return `${def.name} = ${fmt(val, 2)} [${def.min}, ${def.max}]`;
  }
  if (def.kind === 'numeric_expression') {
    const val = ev && ev.kind === 'numeric_expression' ? ev.value : undefined;
    return val !== undefined ? `${def.expression} = ${fmt(val, 3)}` : def.expression;
  }
  if (def.kind === 'measurement') {
    if (ev && ev.kind === 'measurement' && ev.value !== undefined) {
      if (def.metric === 'angle_three_points' || def.metric === 'angle_three_points_ccw' || def.metric === 'angle_three_points_reflex' || def.metric === 'angle_lines') {
        return `${fmt(ev.angleDeg ?? ev.value, 2)}°`;
      }
      return fmt(ev.value, 3);
    }
    return '—';
  }
  if (def.kind === 'transformed_object' && ev && ev.kind === 'transformed_object') {
    if (ev.shapeKind === 'point' && ev.x !== undefined && ev.y !== undefined) {
      return `(${fmt(ev.x)}, ${fmt(ev.y)})`;
    }
    if (ev.shapeKind === 'circle' && ev.radius !== undefined) {
      return `r = ${fmt(ev.radius)}`;
    }
    if (ev.shapeKind === 'polygon' && ev.area !== undefined) {
      return `A = ${fmt(ev.area)} • P = ${fmt(ev.perimeter ?? 0)}`;
    }
    if (ev.length !== undefined) {
      return `L = ${fmt(ev.length)}`;
    }
    return def.op;
  }
  if (def.kind === 'function_plot') {
    return `${def.name}(${def.paramName}) = ${def.expression}`;
  }
  if (def.kind === 'circular_arc') {
    return ev?.kind === 'circular_arc' && ev.arc ? `r = ${fmt(ev.arc.radius)} • ${fmt(Math.abs(ev.arc.sweep)*180/Math.PI)}°` : '—';
  }
  if (def.kind === 'circular_sector') {
    return ev?.kind === 'circular_sector' && ev.arc ? `A = ${fmt(ev.area ?? 0)} • ${fmt(Math.abs(ev.arc.sweep)*180/Math.PI)}°` : '—';
  }
  if (def.kind === 'parametric_curve') {
    return `(${def.xExpr}, ${def.yExpr})`;
  }
  if (def.kind === 'conic_parabola') {
    return ev && ev.kind === 'conic_parabola' && ev.conicVertex
      ? `V(${fmt(ev.conicVertex[0])}, ${fmt(ev.conicVertex[1])})`
      : 'Parabola';
  }
  if (def.kind === 'conic_ellipse') {
    return ev && ev.kind === 'conic_ellipse' && ev.semiMajorA !== undefined && ev.semiMinorB !== undefined
      ? `a = ${fmt(ev.semiMajorA)} • b = ${fmt(ev.semiMinorB)}`
      : 'Ellipse';
  }
  if (def.kind === 'conic_hyperbola') {
    return ev && ev.kind === 'conic_hyperbola' && ev.semiMajorA !== undefined && ev.semiMinorB !== undefined
      ? `a = ${fmt(ev.semiMajorA)} • b = ${fmt(ev.semiMinorB)}`
      : 'Hyperbola';
  }
  if (def.kind === 'general_conic') {
    if (ev && ev.kind === 'general_conic' && ev.analysis) {
      const a = ev.analysis;
      if (a.classification === 'circle' && a.radius !== null) {
        return `circle • r = ${fmt(a.radius)}`;
      }
      if ((a.classification === 'ellipse' || a.classification === 'hyperbola') && a.semiMajor !== null && a.semiMinor !== null) {
        return `${a.classification} • a=${fmt(a.semiMajor)}, b=${fmt(a.semiMinor)}`;
      }
      if (a.classification === 'parabola' && a.focalParameter !== null) {
        return `parabola • p = ${fmt(a.focalParameter)}`;
      }
      return a.classification.replace(/_/g, ' ');
    }
    return def.inputMode === 'equation' ? (def.equation ?? 'Conic') : 'General Conic';
  }
  if (def.kind === 'conic_five_points' || def.kind === 'parabola_four_points') {
    if (
      ev &&
      (ev.kind === 'conic_five_points' || ev.kind === 'parabola_four_points') &&
      ev.analysis
    ) {
      const cls = ev.analysis.classification.replace(/_/g, ' ');
      if (def.kind === 'parabola_four_points') {
        return `${cls} (#${def.branchIndex + 1}/${ev.solutionCount ?? 1})`;
      }
      return cls;
    }
    return def.kind === 'conic_five_points' ? '5-pt conic' : '4-pt parabola';
  }
  if (def.kind === 'conic_feature') {
    if (ev && ev.kind === 'conic_feature') {
      if (ev.shapeKind === 'point' && ev.x !== undefined && ev.y !== undefined) {
        return `${def.role}: (${fmt(ev.x)}, ${fmt(ev.y)})`;
      }
      if (ev.shapeKind === 'line') {
        return def.role.replace(/_/g, ' ');
      }
    }
    return def.role.replace(/_/g, ' ');
  }
  if (def.kind === 'polar_curve') {
    const lhs = def.variant === 'r_squared' ? 'r²' : 'r';
    return `${lhs} = ${def.expression}`;
  }
  if (def.kind === 'implicit_curve') {
    return def.equation;
  }
  if (def.kind === 'inequality_region') {
    const joiner = def.combineMode === 'union' ? ' ∨ ' : ' ∧ ';
    return def.constraints.join(joiner);
  }
  if (def.kind === 'numerical_analysis') {
    const prec = def.displayPrecision ?? 4;
    if (ev && ev.kind === 'numerical_analysis' && ev.value !== null && ev.value !== undefined) {
      return `${def.name} ≈ ${fmt(ev.value, prec)}`;
    }
    return `${def.op} (undefined)`;
  }
  return '—';
}

export function ObjectExplorer() {
  const locale = useUIStore((s) => s.locale);
  const toggleExplorer = useUIStore((s) => s.toggleExplorer);
  const selectedId = useUIStore((s) => s.selectedId);
  const selectedIds = useUIStore((s) => s.selectedIds);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const toggleSelectedId = useUIStore((s) => s.toggleSelectedId);
  const setSelectedIds = useUIStore((s) => s.setSelectedIds);
  const clearSelection = useUIStore((s) => s.clearSelection);
  const setPendingDeleteId = useUIStore((s) => s.setPendingDeleteId);
  const openContextMenu = useUIStore((s) => s.openContextMenu);

  const objects = useDocumentStore((s) => s.document.objects);
  const order = useDocumentStore((s) => s.document.constructionOrder);
  const groups = useDocumentStore((s) => s.document.groups);
  const setObjectVisibility = useDocumentStore((s) => s.setObjectVisibility);
  const commitSliderValue = useDocumentStore((s) => s.commitSliderValue);
  const setSliderAnimation = useDocumentStore((s) => s.setSliderAnimation);
  const getCascadeDeleteIds = useDocumentStore((s) => s.getCascadeDeleteIds);
  const deleteObject = useDocumentStore((s) => s.deleteObject);
  const deleteMultipleObjects = useDocumentStore((s) => s.deleteMultipleObjects);
  const batchSetVisibility = useDocumentStore((s) => s.batchSetVisibility);
  const cloneSubgraph = useDocumentStore((s) => s.cloneSubgraph);
  const createGroup = useDocumentStore((s) => s.createGroup);
  const ungroup = useDocumentStore((s) => s.ungroup);
  const setGroupVisibility = useDocumentStore((s) => s.setGroupVisibility);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'points' | 'lines' | 'circles' | 'algebra' | 'hidden' | 'undefined' | 'locked'
  >('all');
  const isTh = locale === 'th';

  const transientCoords = useRuntimeStore((s) => s.transientCoords);
  const transientOverrides = useRuntimeStore((s) => s.transientOverrides);
  const setTransientSliderValue = useRuntimeStore((s) => s.setTransientSliderValue);
  const clearTransientSliderValue = useRuntimeStore((s) => s.clearTransientSliderValue);
  const evaluations = useRuntimeStore((s) => s.evaluations);

  const sliderDragStartRef = useRef<Record<string, number>>({});
  const sliderPointerActiveRef = useRef<Record<string, boolean>>({});
  const animDirectionRef = useRef<Record<string, 1 | -1>>({});

  // Bounded animation loop for active numeric sliders; cleans up on unmount or pause
  const hasAnimatingSlider = order.some((id) => {
    const o = objects[id];
    return o?.kind === 'numeric_slider' && o.animate;
  });

  useEffect(() => {
    if (!hasAnimatingSlider) return;
    let rafId = 0;
    let lastTime = performance.now();

    const stepFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const docObjs = useDocumentStore.getState().document.objects;
      const rt = useRuntimeStore.getState();

      for (const obj of Object.values(docObjs)) {
        if (obj.kind !== 'numeric_slider' || !obj.animate) continue;
        const range = obj.max - obj.min;
        if (range <= 0) continue;
        const cur = rt.transientOverrides[obj.id]?.value ?? obj.value;
        const dir = animDirectionRef.current[obj.id] ?? 1;
        const speedPerSec = (range / 5) * obj.speed;
        let next = cur + dir * speedPerSec * dt;

        if (obj.animationMode === 'oscillate') {
          if (next >= obj.max) {
            next = obj.max;
            animDirectionRef.current[obj.id] = -1;
          } else if (next <= obj.min) {
            next = obj.min;
            animDirectionRef.current[obj.id] = 1;
          }
        } else {
          if (next > obj.max) next = obj.min;
        }
        rt.setTransientSliderValue(obj.id, next);
      }

      rafId = requestAnimationFrame(stepFrame);
    };

    rafId = requestAnimationFrame(stepFrame);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [hasAnimatingSlider]);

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
        <div className="flex items-center gap-1.5">
          <span
            data-testid="explorer-count"
            className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
          >
            {order.length}
          </span>
          <button
            type="button"
            onClick={toggleExplorer}
            data-testid="btn-toggle-explorer"
            title={t.menus.toggleExplorer}
            aria-label={t.menus.toggleExplorer}
            className="p-1 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Phase 5: Search & Filter bar */}
      <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            data-testid="explorer-search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isTh ? 'ค้นหาชื่อหรือชนิดวัตถุ...' : 'Search name or type...'}
            className="w-full pl-7 pr-2 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
        <select
          data-testid="explorer-filter"
          value={filterMode}
          onChange={(e) => setFilterMode(e.target.value as typeof filterMode)}
          className="w-full px-2 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        >
          <option value="all">{isTh ? 'ทั้งหมด (All)' : 'All Objects'}</option>
          <option value="points">{isTh ? 'จุด (Points)' : 'Points'}</option>
          <option value="lines">{isTh ? 'เส้น (Lines & Rays)' : 'Lines & Rays'}</option>
          <option value="circles">{isTh ? 'วงกลม & ภาคตัดกรวย' : 'Circles & Conics'}</option>
          <option value="algebra">{isTh ? 'พีชคณิต & กราฟ' : 'Algebra & Functions'}</option>
          <option value="hidden">{isTh ? 'ซ่อนอยู่ (Hidden)' : 'Hidden'}</option>
          <option value="undefined">{isTh ? 'ไม่นิยาม (Undefined)' : 'Undefined'}</option>
          <option value="locked">{isTh ? 'ล็อกตำแหน่ง (Locked)' : 'Locked'}</option>
        </select>

        {selectedIds.length > 0 && (
          <div
            data-testid="multi-select-bar"
            className="flex flex-wrap items-center justify-between gap-1 pt-1 text-[10px]"
          >
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
              {selectedIds.length} {isTh ? 'รายการ' : 'selected'}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="btn-clone-selected"
                title={isTh ? 'โคลนวัตถุที่เลือก' : 'Clone selected'}
                onClick={() => {
                  const cloned = cloneSubgraph(selectedIds);
                  if (cloned.length > 0) setSelectedIds(cloned);
                }}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 cursor-pointer"
              >
                <Copy className="w-2.5 h-2.5" />
                <span>{isTh ? 'โคลน' : 'Clone'}</span>
              </button>
              {selectedIds.length > 1 && (
                <>
                  <button
                    type="button"
                    data-testid="btn-group-selected"
                    onClick={() => {
                      const count = Object.keys(groups ?? {}).length + 1;
                      createGroup(isTh ? `กลุ่ม ${count}` : `Group ${count}`, selectedIds);
                    }}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    <Folder className="w-2.5 h-2.5" />
                    <span>{isTh ? 'จัดกลุ่ม' : 'Group'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="btn-hide-selected"
                    onClick={() => batchSetVisibility(selectedIds, false)}
                    className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    {isTh ? 'ซ่อน' : 'Hide'}
                  </button>
                  <button
                    type="button"
                    data-testid="btn-delete-selected"
                    onClick={() => {
                      deleteMultipleObjects(selectedIds);
                      clearSelection();
                    }}
                    className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-600 border border-rose-200 dark:border-rose-800 cursor-pointer"
                  >
                    {isTh ? 'ลบ' : 'Del'}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Organizational Groups (UI-only, zero mathematical dependency cycles) */}
      {groups && Object.keys(groups).length > 0 && (
        <div className="px-2 pt-2 space-y-1 border-b border-slate-200 dark:border-slate-800 pb-2">
          {Object.values(groups).map((g) => (
            <div
              key={g.id}
              data-testid={`group-row-${g.id}`}
              className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px]"
            >
              <button
                type="button"
                onClick={() => setSelectedIds(g.objectIds)}
                className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200 truncate cursor-pointer"
              >
                <Folder className="w-3 h-3 text-indigo-500 shrink-0" />
                <span className="truncate">{g.name}</span>
                <span className="text-[10px] text-slate-400">({g.objectIds.length})</span>
              </button>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setGroupVisibility(g.id, true)}
                  title={isTh ? 'แสดงกลุ่ม' : 'Show group'}
                  className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setGroupVisibility(g.id, false)}
                  title={isTh ? 'ซ่อนกลุ่ม' : 'Hide group'}
                  className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <EyeOff className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => ungroup(g.id)}
                  title={isTh ? 'ยกเลิกกลุ่ม' : 'Ungroup'}
                  className="px-1 text-[10px] text-rose-500 hover:underline cursor-pointer"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {order.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 text-slate-400 dark:text-slate-500">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.explorer.emptyTitle}
            </p>
            <p className="text-[11px] mt-1 leading-relaxed">{t.explorer.emptySubtitle}</p>
          </div>
        ) : (
          order
            .filter((id) => {
              const obj = objects[id];
              if (!obj) return false;
              const ev = evaluations[id];
              const q = searchQuery.trim().toLowerCase();
              if (q) {
                const kindLabel = t.kinds[obj.kind].toLowerCase();
                if (!obj.name.toLowerCase().includes(q) && !kindLabel.includes(q) && !obj.kind.includes(q)) {
                  return false;
                }
              }
              if (filterMode === 'points') return isPointKind(obj.kind);
              if (filterMode === 'lines') return isLinearKind(obj.kind);
              if (filterMode === 'circles') return isCircleKind(obj.kind) || isConicKind(obj.kind);
              if (filterMode === 'algebra') {
                return (
                  obj.kind === 'numeric_slider' ||
                  obj.kind === 'numeric_expression' ||
                  obj.kind === 'measurement' ||
                  obj.kind === 'function_plot' ||
                  obj.kind === 'parametric_curve'
                );
              }
              if (filterMode === 'hidden') return !obj.visible;
              if (filterMode === 'undefined') return ev !== undefined && ev.status !== 'defined';
              if (filterMode === 'locked') return obj.locked;
              return true;
            })
            .map((id) => {
            const obj = objects[id];
            if (!obj) return null;
            const ev = evaluations[id];
            const isUndefined = ev !== undefined && ev.status !== 'defined';
            const isSelfIntersecting =
              ev !== undefined && 'isSelfIntersecting' in ev && ev.isSelfIntersecting === true;
            const live = transientCoords[id];
            const isSelected = selectedIds.includes(id) || selectedId === id;
            const Icon = getKindIcon(obj.kind);

            return (
              <div
                key={id}
                role="button"
                tabIndex={0}
                data-testid={`explorer-item-${id}`}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey || e.shiftKey) {
                    toggleSelectedId(id);
                  } else {
                    setSelectedId(id);
                  }
                }}
                onContextMenu={(e) => {
                  const ui = useUIStore.getState();
                  if (ui.presentationMode) return;
                  e.preventDefault();
                  e.stopPropagation();
                  const preserveMulti = ui.selectedIds.length > 1 && ui.selectedIds.includes(id);
                  if (!preserveMulti) {
                    setSelectedId(id);
                  }
                  openContextMenu({
                    objectId: id,
                    x: e.clientX,
                    y: e.clientY,
                    source: 'explorer',
                  });
                }}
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
                    {obj.kind === 'numeric_slider' && (
                      <div
                        className="mt-1.5 flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          data-testid={`slider-play-${id}`}
                          aria-label={obj.animate ? 'Pause slider' : 'Play slider'}
                          onClick={() => {
                            if (obj.animate) {
                              const finalVal = transientOverrides[id]?.value ?? obj.value;
                              setSliderAnimation(id, false);
                              commitSliderValue(id, obj.value, finalVal);
                              clearTransientSliderValue(id);
                            } else {
                              setSliderAnimation(id, true);
                            }
                          }}
                          className="w-5 h-5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          {obj.animate ? (
                            <Pause className="w-3 h-3" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                        </button>
                        <input
                          type="range"
                          data-testid={`slider-input-${id}`}
                          min={obj.min}
                          max={obj.max}
                          step={obj.step}
                          disabled={obj.locked}
                          value={transientOverrides[id]?.value ?? obj.value}
                          onPointerDown={() => {
                            sliderPointerActiveRef.current[id] = true;
                            if (sliderDragStartRef.current[id] === undefined) {
                              sliderDragStartRef.current[id] = obj.value;
                            }
                          }}
                          onChange={(e) => {
                            const nextVal = Number(e.target.value);
                            if (sliderPointerActiveRef.current[id]) {
                              if (sliderDragStartRef.current[id] === undefined) {
                                sliderDragStartRef.current[id] = obj.value;
                              }
                              setTransientSliderValue(id, nextVal);
                            } else {
                              const startVal = sliderDragStartRef.current[id] ?? obj.value;
                              delete sliderDragStartRef.current[id];
                              commitSliderValue(id, startVal, nextVal);
                              clearTransientSliderValue(id);
                            }
                          }}
                          onPointerUp={(e) => {
                            delete sliderPointerActiveRef.current[id];
                            const startVal = sliderDragStartRef.current[id];
                            if (startVal !== undefined) {
                              delete sliderDragStartRef.current[id];
                              const endVal = Number(e.currentTarget.value);
                              commitSliderValue(id, startVal, endVal);
                              clearTransientSliderValue(id);
                            }
                          }}
                          onPointerCancel={(e) => {
                            delete sliderPointerActiveRef.current[id];
                            const startVal = sliderDragStartRef.current[id];
                            if (startVal !== undefined) {
                              delete sliderDragStartRef.current[id];
                              const endVal = Number(e.currentTarget.value);
                              commitSliderValue(id, startVal, endVal);
                              clearTransientSliderValue(id);
                            }
                          }}
                          onBlur={(e) => {
                            delete sliderPointerActiveRef.current[id];
                            const startVal = sliderDragStartRef.current[id];
                            if (startVal !== undefined) {
                              delete sliderDragStartRef.current[id];
                              const endVal = Number(e.currentTarget.value);
                              commitSliderValue(id, startVal, endVal);
                              clearTransientSliderValue(id);
                            }
                          }}
                          className="w-full accent-indigo-600 cursor-pointer"
                        />
                      </div>
                    )}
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
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ui = useUIStore.getState();
                      const preserveMulti = ui.selectedIds.length > 1 && ui.selectedIds.includes(id);
                      if (!preserveMulti) {
                        setSelectedId(id);
                      }
                      openContextMenu({
                        objectId: id,
                        x: rect.right,
                        y: rect.bottom + 4,
                        source: 'explorer',
                      });
                    }}
                    title={isTh ? 'เมนูเพิ่มเติม' : 'More Actions'}
                    aria-label={isTh ? 'เมนูเพิ่มเติม' : 'More Actions'}
                    data-testid={`explorer-menu-${id}`}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <MoreVertical className="w-3.5 h-3.5" />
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
