import { Eye, EyeOff, Lock, PanelRightClose, Trash2, Unlock } from 'lucide-react';
import {
  COLOR_PALETTE,
  MAX_REGULAR_SIDES,
  MIN_REGULAR_SIDES,
  isCircleKind,
  isConicKind,
  isLinearKind,
  isPointKind,
  isPolygonKind,
} from '../geometry/model/document';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';
import { ConicAnalysisSection } from './ConicAnalysisSection';
import { ImplicitCurveSection } from './ImplicitCurveSection';
import { InequalityRegionSection } from './InequalityRegionSection';
import { MathematicalLabelEditor } from './MathematicalLabelEditor';
import { NumericalMethodInspector } from './NumericalMethodInspector';
import { isUserLockedForBulkDelete, supportsObjectLabel } from './ObjectContextMenu';
import { formatEvaluatedSummary } from './ObjectExplorer';
import { PolarCurveSection } from './PolarCurveSection';

export function PropertiesInspector() {
  const locale = useUIStore((s) => s.locale);
  const toggleInspector = useUIStore((s) => s.toggleInspector);
  const selectedId = useUIStore((s) => s.selectedId);
  const selectedIds = useUIStore((s) => s.selectedIds);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const clearSelection = useUIStore((s) => s.clearSelection);
  const setPendingDeleteId = useUIStore((s) => s.setPendingDeleteId);
  const setPendingDeleteIds = useUIStore((s) => s.setPendingDeleteIds);

  const allObjects = useDocumentStore((s) => s.document.objects);
  const selectedObj = selectedId ? allObjects[selectedId] ?? null : null;
  const renameObject = useDocumentStore((s) => s.renameObject);
  const setObjectVisibility = useDocumentStore((s) => s.setObjectVisibility);
  const setObjectLocked = useDocumentStore((s) => s.setObjectLocked);
  const updatePointStyle = useDocumentStore((s) => s.updatePointStyle);
  const batchUpdateStyle = useDocumentStore((s) => s.batchUpdateStyle);
  const batchUpdateColor = useDocumentStore((s) => s.batchUpdateColor);
  const batchSetVisibility = useDocumentStore((s) => s.batchSetVisibility);
  const cloneSubgraph = useDocumentStore((s) => s.cloneSubgraph);
  const deleteMultipleObjects = useDocumentStore((s) => s.deleteMultipleObjects);
  const updateObject = useDocumentStore((s) => s.updateObject);
  const getCascadeDeleteIds = useDocumentStore((s) => s.getCascadeDeleteIds);
  const getMultiCascadeDeleteIds = useDocumentStore((s) => s.getMultiCascadeDeleteIds);
  const deleteObject = useDocumentStore((s) => s.deleteObject);

  const liveCoords = useRuntimeStore((s) =>
    selectedId ? s.transientCoords[selectedId] : undefined
  );
  const evaluation = useRuntimeStore((s) =>
    selectedId ? s.evaluations[selectedId] : undefined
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

  const handleRequestDelete = () => {
    if (!selectedObj) return;
    const affected = getCascadeDeleteIds(selectedObj.id);
    if (affected.length > 1) {
      setPendingDeleteId(selectedObj.id);
    } else {
      const id = selectedObj.id;
      setSelectedId(null);
      deleteObject(id);
    }
  };

  const isPt = selectedObj ? isPointKind(selectedObj.kind) : false;
  const isLin = selectedObj
    ? isLinearKind(selectedObj.kind) ||
      selectedObj.kind === 'function_plot' ||
      selectedObj.kind === 'parametric_curve' ||
      selectedObj.kind === 'polar_curve' ||
      selectedObj.kind === 'implicit_curve' ||
      isConicKind(selectedObj.kind)
    : false;
  const isCir = selectedObj ? isCircleKind(selectedObj.kind) : false;
  const isPoly = selectedObj ? isPolygonKind(selectedObj.kind) : false;
  const isTxt = selectedObj?.kind === 'text_annotation';

  return (
    <aside
      aria-label={t.inspector.title}
      data-testid="properties-inspector"
      className="w-64 lg:w-72 h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col shrink-0"
    >
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t.inspector.title}
        </h2>
        <button
          type="button"
          onClick={toggleInspector}
          data-testid="btn-toggle-inspector"
          title={t.menus.toggleInspector}
          aria-label={t.menus.toggleInspector}
          className="p-1 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
        >
          <PanelRightClose className="w-3.5 h-3.5" />
        </button>
      </div>

      {selectedIds.length > 1 ? (() => {
        const multiObjs = selectedIds
          .map((id) => allObjects[id])
          .filter((o): o is NonNullable<typeof o> => Boolean(o));
        const visSet = new Set(multiObjs.map((o) => o.visible));
        const visMixed = visSet.size > 1;
        const labelObjs = multiObjs.filter((o) => supportsObjectLabel(o.kind));
        const labelIds = labelObjs.map((o) => o.id);
        const labelVisSet = new Set(labelObjs.map((o) => o.style.labelVisible));
        const labelVisMixed = labelVisSet.size > 1;
        const colorSet = new Set(
          multiObjs.map((o) => (isPointKind(o.kind) ? o.style.fillColor : o.style.strokeColor))
        );
        const colorMixed = colorSet.size > 1;
        const lockedCount = multiObjs.filter((o) => isUserLockedForBulkDelete(o)).length;
        const deletableIds = multiObjs
          .filter((o) => !isUserLockedForBulkDelete(o))
          .map((o) => o.id);

        return (
          <div data-testid="inspector-multi-selection" className="flex-1 overflow-y-auto p-3.5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {multiObjs.length} {locale === 'th' ? 'วัตถุที่เลือกพร้อมกัน' : 'objects selected'}
              </div>
              <button
                type="button"
                onClick={clearSelection}
                className="text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                {locale === 'th' ? 'ล้าง' : 'Clear'}
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {t.inspector.color}
                </span>
                {colorMixed && (
                  <span
                    data-testid="multi-color-mixed"
                    className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                  >
                    {locale === 'th' ? 'หลายสี' : 'Mixed'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {COLOR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    data-testid={`multi-color-${hex}`}
                    onClick={() => batchUpdateColor(selectedIds, hex)}
                    className="w-6 h-6 rounded-full border-2 border-white dark:border-slate-800 hover:scale-110 transition cursor-pointer"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {locale === 'th' ? 'การแสดงวัตถุ' : 'Object Visibility'}
                </span>
                {visMixed && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    {locale === 'th' ? 'ผสม' : 'Mixed'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="multi-show-all"
                  onClick={() => batchSetVisibility(selectedIds, true)}
                  className="flex-1 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  {t.inspector.visible}
                </button>
                <button
                  type="button"
                  data-testid="multi-hide-all"
                  onClick={() => batchSetVisibility(selectedIds, false)}
                  className="flex-1 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  {t.inspector.hidden}
                </button>
              </div>
            </div>

            {labelIds.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {locale === 'th' ? 'ป้ายชื่อ (Labels)' : 'Labels'}
                  </span>
                  {labelVisMixed && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      {locale === 'th' ? 'ผสม' : 'Mixed'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="multi-show-labels"
                    onClick={() => batchUpdateStyle(labelIds, { labelVisible: true })}
                    className="flex-1 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    {locale === 'th' ? 'แสดงป้ายชื่อ' : 'Show Labels'}
                  </button>
                  <button
                    type="button"
                    data-testid="multi-hide-labels"
                    onClick={() => batchUpdateStyle(labelIds, { labelVisible: false })}
                    className="flex-1 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    {locale === 'th' ? 'ซ่อนป้ายชื่อ' : 'Hide Labels'}
                  </button>
                </div>
                <button
                  type="button"
                  data-testid="multi-label-match-color"
                  onClick={() => batchUpdateStyle(labelIds, { labelColorMode: 'inherit_object' })}
                  className="w-full py-1.5 rounded-lg text-[11px] font-medium border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 cursor-pointer"
                >
                  {locale === 'th' ? 'ใช้สีป้ายชื่อตามสีวัตถุ' : 'Match Label Color to Object'}
                </button>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                data-testid="multi-clone-btn"
                onClick={() => {
                  const cloned = cloneSubgraph(selectedIds);
                  if (cloned.length > 0) useUIStore.getState().setSelectedIds(cloned);
                }}
                className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                {locale === 'th' ? 'โคลนทั้งหมด' : 'Clone All'}
              </button>
              <button
                type="button"
                data-testid="multi-delete-btn"
                disabled={deletableIds.length === 0}
                onClick={() => {
                  const cascadeIds = getMultiCascadeDeleteIds(deletableIds);
                  const delSet = new Set(deletableIds);
                  const hasExtraDependents = cascadeIds.some((cid) => !delSet.has(cid));
                  if (hasExtraDependents) {
                    setPendingDeleteIds(deletableIds);
                  } else {
                    deleteMultipleObjects(deletableIds);
                    clearSelection();
                  }
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-40 cursor-pointer"
              >
                {t.inspector.delete}
                {lockedCount > 0 ? ` (${deletableIds.length})` : ''}
              </button>
            </div>
          </div>
        );
      })() : !selectedObj ? (
        <div className="flex-1 flex items-center justify-center p-5 text-center text-xs text-slate-400 dark:text-slate-500 leading-relaxed">
          {t.inspector.empty}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
          {/* Compact Reference Name + Stable ID Header (distinct from Displayed Label) */}
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                {locale === 'th' ? 'ชื่ออ้างอิง (Reference)' : 'Reference Name'}
              </div>
              <div
                data-testid="inspector-reference-name"
                className="text-xs font-mono-math font-bold text-slate-800 dark:text-slate-100 truncate"
              >
                {selectedObj.name}
              </div>
            </div>
            <div
              data-testid="inspector-stable-id"
              title={selectedObj.id}
              className="text-[10px] font-mono-math text-slate-400 dark:text-slate-500 truncate max-w-[120px]"
            >
              {selectedObj.id}
            </div>
          </div>

          {/* Primary Displayed Label (GeoGebra-style single field with auto LaTeX detection) */}
          {!isTxt && <MathematicalLabelEditor key={selectedObj.id} obj={selectedObj} />}

          {/* Parent Objects (Clickable Dependency Navigation) */}
          {selectedObj.parents.length > 0 && (
            <div>
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {t.inspector.parents}
              </span>
              <div className="flex flex-wrap gap-1" data-testid="inspector-parents">
                {selectedObj.parents.map((pid) => {
                  const parentObj = allObjects[pid];
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => setSelectedId(pid)}
                      className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 cursor-pointer"
                    >
                      {parentObj?.name ?? pid}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Coordinates / Mathematical Value */}
          <div>
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {isPt ? t.inspector.coordinates : t.inspector.measurement}
            </span>
            <div
              data-testid="inspector-coords"
              className="text-xs font-mono-math px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            >
              {isPt && (liveCoords || (evaluation && 'x' in evaluation && evaluation.x !== undefined))
                ? `(${(liveCoords ? liveCoords[0] : (evaluation as { x: number }).x).toFixed(3)}, ${(liveCoords ? liveCoords[1] : (evaluation as { y: number }).y).toFixed(3)})`
                : formatEvaluatedSummary(selectedObj, evaluation, liveCoords)}
            </div>
          </div>

          {/* Angle Type Selector (Phase A5.2: Interior / Reflex / CCW / CW) */}
          {selectedObj.kind === 'measurement' &&
            (selectedObj.metric === 'angle_three_points' ||
              selectedObj.metric === 'angle_three_points_ccw' ||
              selectedObj.metric === 'angle_three_points_cw' ||
              selectedObj.metric === 'angle_three_points_reflex') && (
              <div>
                <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {locale === 'th' ? 'ประเภทมุม' : 'Angle Type'}
                </span>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'angle_three_points', th: 'มุมเล็ก (0–180°)', en: 'Interior (0–180°)' },
                      { id: 'angle_three_points_reflex', th: 'มุมกลับ (180–360°)', en: 'Reflex (180–360°)' },
                      { id: 'angle_three_points_ccw', th: 'ทวนเข็ม (0–360°)', en: 'CCW (0–360°)' },
                      { id: 'angle_three_points_cw', th: 'ตามเข็ม (0–360°)', en: 'CW (0–360°)' },
                    ] as const
                  ).map((opt) => {
                    const active = selectedObj.metric === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`inspector-angle-type-${opt.id}`}
                        onClick={() => {
                          useDocumentStore.getState().updateObject(selectedObj.id, (cur) =>
                            cur.kind === 'measurement' ? { ...cur, metric: opt.id } : cur
                          );
                        }}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium border transition ${
                          active
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        {locale === 'th' ? opt.th : opt.en}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

          {/* Angle Marker Mode (Phase A5.1: Auto / Arc / Right-angle square) */}
          {selectedObj.kind === 'measurement' &&
            (selectedObj.metric === 'angle_three_points' ||
              selectedObj.metric === 'angle_three_points_ccw' ||
              selectedObj.metric === 'angle_three_points_cw' ||
              selectedObj.metric === 'angle_three_points_reflex' ||
              selectedObj.metric === 'angle_lines') && (
              <div>
                <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {locale === 'th' ? 'รูปแบบสัญลักษณ์มุม' : 'Angle Marker Style'}
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'auto', th: 'อัตโนมัติ', en: 'Auto' },
                      { id: 'arc', th: 'ส่วนโค้ง', en: 'Arc' },
                      { id: 'right_angle', th: 'มุมฉาก ∟', en: 'Right ∟' },
                    ] as const
                  ).map((opt) => {
                    const currentMode =
                      selectedObj.angleMarkerMode ??
                      (selectedObj.emphasizeRightAngle ? 'auto' : 'arc');
                    const active = currentMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`inspector-angle-marker-${opt.id}`}
                        onClick={() => {
                          useDocumentStore.getState().updateObject(selectedObj.id, (cur) =>
                            cur.kind === 'measurement'
                              ? {
                                  ...cur,
                                  angleMarkerMode: opt.id,
                                  emphasizeRightAngle: opt.id !== 'arc',
                                }
                              : cur
                          );
                        }}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium border transition ${
                          active
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        {locale === 'th' ? opt.th : opt.en}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

          {/* Type-specific parameters: General Conic Analysis (Phase A1) */}
          {selectedObj.kind === 'general_conic' && (
            <ConicAnalysisSection
              key={`${selectedObj.id}:${selectedObj.inputMode}:${selectedObj.equation ?? ''}:${selectedObj.coeffExprs ? Object.values(selectedObj.coeffExprs).join(',') : ''}`}
              conic={selectedObj}
              evaluation={evaluation?.kind === 'general_conic' ? evaluation : undefined}
            />
          )}

          {/* Type-specific parameters: Polar Curve (Phase A2) */}
          {selectedObj.kind === 'polar_curve' && (
            <PolarCurveSection
              key={`${selectedObj.id}:${selectedObj.variant}:${selectedObj.expression}:${selectedObj.thetaMin}:${selectedObj.thetaMax}:${selectedObj.angleUnit ?? 'rad'}`}
              curve={selectedObj}
              evaluation={evaluation?.kind === 'polar_curve' ? evaluation : undefined}
            />
          )}

          {/* Type-specific parameters: Implicit Curve (Phase A3) */}
          {selectedObj.kind === 'implicit_curve' && (
            <ImplicitCurveSection
              key={`${selectedObj.id}:${selectedObj.equation}:${selectedObj.quality ?? 'standard'}`}
              curve={selectedObj}
              evaluation={evaluation?.kind === 'implicit_curve' ? evaluation : undefined}
            />
          )}

          {/* Type-specific parameters: Inequality Region (Phase A4) */}
          {selectedObj.kind === 'inequality_region' && (
            <InequalityRegionSection
              key={`${selectedObj.id}:${selectedObj.constraints.join('|')}:${selectedObj.combineMode}:${selectedObj.hatchPattern ?? 'solid'}`}
              region={selectedObj}
              evaluation={evaluation?.kind === 'inequality_region' ? evaluation : undefined}
            />
          )}

          {/* Type-specific parameters: Numerical Analysis / Tangent / Intersection (Phase A5) */}
          {(selectedObj.kind === 'numerical_analysis' ||
            selectedObj.kind === 'numerical_tangent' ||
            selectedObj.kind === 'numerical_intersection') && (
            <NumericalMethodInspector
              key={`${selectedObj.id}:${selectedObj.kind}`}
              obj={selectedObj}
              evaluation={
                evaluation &&
                (evaluation.kind === 'numerical_analysis' ||
                  evaluation.kind === 'numerical_tangent' ||
                  evaluation.kind === 'numerical_intersection')
                  ? evaluation
                  : undefined
              }
            />
          )}

          {/* Type-specific parameters: Fixed Radius */}
          {selectedObj.kind === 'circle_center_radius' && (
            <div>
              <label
                htmlFor="inspector-radius-input"
                className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
              >
                {t.inspector.radius}
              </label>
              <input
                id="inspector-radius-input"
                data-testid="inspector-radius-input"
                type="number"
                min={0.1}
                max={10000}
                step={0.5}
                value={selectedObj.radius}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val) && val > 0) {
                    updateObject(selectedObj.id, (obj) =>
                      obj.kind === 'circle_center_radius' ? { ...obj, radius: val } : obj
                    );
                  }
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono-math rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          )}

          {/* Type-specific parameters: Regular Polygon sides & orientation */}
          {selectedObj.kind === 'regular_polygon' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="inspector-sides-input"
                  className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                >
                  {t.inspector.sides}
                </label>
                <input
                  id="inspector-sides-input"
                  data-testid="inspector-sides-input"
                  type="number"
                  min={MIN_REGULAR_SIDES}
                  max={MAX_REGULAR_SIDES}
                  value={selectedObj.sides}
                  onChange={(e) => {
                    const n = Math.round(Number(e.target.value));
                    if (n >= MIN_REGULAR_SIDES && n <= MAX_REGULAR_SIDES) {
                      updateObject(selectedObj.id, (obj) =>
                        obj.kind === 'regular_polygon' ? { ...obj, sides: n } : obj
                      );
                    }
                  }}
                  className="w-full px-2 py-1 text-xs font-mono-math rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {t.inspector.orientation}
                </span>
                <button
                  type="button"
                  data-testid="inspector-orient-toggle"
                  onClick={() =>
                    updateObject(selectedObj.id, (obj) =>
                      obj.kind === 'regular_polygon'
                        ? { ...obj, orientation: obj.orientation === 'ccw' ? 'cw' : 'ccw' }
                        : obj
                    )
                  }
                  className="w-full px-2 py-1 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer"
                >
                  {selectedObj.orientation.toUpperCase()}
                </button>
              </div>
            </div>
          )}

          {/* Type-specific parameters: Numeric Slider */}
          {selectedObj.kind === 'numeric_slider' && (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Min</label>
                  <input
                    type="number"
                    data-testid="inspector-slider-min"
                    value={selectedObj.min}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v < selectedObj.max) {
                        updateObject(selectedObj.id, (o) =>
                          o.kind === 'numeric_slider'
                            ? { ...o, min: v, value: Math.max(v, o.value) }
                            : o
                        );
                      }
                    }}
                    className="w-full px-1.5 py-1 text-xs font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Max</label>
                  <input
                    type="number"
                    data-testid="inspector-slider-max"
                    value={selectedObj.max}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v > selectedObj.min) {
                        updateObject(selectedObj.id, (o) =>
                          o.kind === 'numeric_slider'
                            ? { ...o, max: v, value: Math.min(v, o.value) }
                            : o
                        );
                      }
                    }}
                    className="w-full px-1.5 py-1 text-xs font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Step</label>
                  <input
                    type="number"
                    step={0.1}
                    min={0.001}
                    data-testid="inspector-slider-step"
                    value={selectedObj.step}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v > 0) {
                        updateObject(selectedObj.id, (o) =>
                          o.kind === 'numeric_slider' ? { ...o, step: v } : o
                        );
                      }
                    }}
                    className="w-full px-1.5 py-1 text-xs font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  Animation Mode
                </label>
                <select
                  data-testid="inspector-slider-mode"
                  value={selectedObj.animationMode}
                  onChange={(e) => {
                    const mode = e.target.value as 'oscillate' | 'repeat';
                    updateObject(selectedObj.id, (o) =>
                      o.kind === 'numeric_slider' ? { ...o, animationMode: mode } : o
                    );
                  }}
                  className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="oscillate">Oscillate</option>
                  <option value="repeat">Repeat</option>
                </select>
              </div>
            </div>
          )}

          {/* Type-specific parameters: Expression or Function */}
          {(selectedObj.kind === 'numeric_expression' || selectedObj.kind === 'function_plot') && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Expression
              </label>
              <input
                key={`${selectedObj.id}:${selectedObj.expression}`}
                type="text"
                data-testid="inspector-expr-input"
                defaultValue={selectedObj.expression}
                onBlur={(e) => {
                  const next = e.currentTarget.value.trim();
                  if (next && next !== selectedObj.expression) {
                    updateObject(selectedObj.id, (o) =>
                      o.kind === 'numeric_expression' || o.kind === 'function_plot'
                        ? { ...o, expression: next }
                        : o
                    );
                  }
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono-math rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          )}

          {/* Type-specific parameters: Conic Through 5 Points & Parabola Through 4 Points (Phase A5.1) */}
          {(selectedObj.kind === 'conic_five_points' || selectedObj.kind === 'parabola_four_points') && (
            <div className="p-2.5 rounded-lg border border-orange-200 dark:border-orange-900 bg-orange-50/50 dark:bg-orange-950/30 space-y-2">
              <div className="text-[11px] font-semibold text-orange-800 dark:text-orange-300">
                {selectedObj.kind === 'conic_five_points'
                  ? locale === 'th'
                    ? 'ภาคตัดกรวยผ่าน 5 จุด (5-Point Conic)'
                    : '5-Point Dynamic Conic'
                  : locale === 'th'
                    ? 'พาราโบลาผ่าน 4 จุด (4-Point Parabola)'
                    : '4-Point Dynamic Parabola'}
              </div>
              {evaluation &&
                (evaluation.kind === 'conic_five_points' ||
                  evaluation.kind === 'parabola_four_points') &&
                evaluation.analysis && (
                  <div className="text-[11px] font-mono-math text-slate-700 dark:text-slate-200 space-y-0.5">
                    <div>
                      {locale === 'th' ? 'ชนิด' : 'Type'}:{' '}
                      <span className="font-semibold" data-testid="inspector-conic-classification">
                        {evaluation.analysis.classification}
                      </span>
                    </div>
                    {evaluation.maxPointResidual !== undefined && (
                      <div>
                        {locale === 'th' ? 'ค่าคลาดเคลื่อนสูงสุด' : 'Max residual'}:{' '}
                        {evaluation.maxPointResidual.toExponential(2)}
                      </div>
                    )}
                    {evaluation.kind === 'parabola_four_points' &&
                      evaluation.solutionCount !== undefined && (
                        <div>
                          {locale === 'th' ? 'จำนวนคำตอบพาราโบลา' : 'Real parabola branches'}:{' '}
                          <span data-testid="inspector-parabola-solutions">
                            {evaluation.solutionCount}
                          </span>
                        </div>
                      )}
                    {evaluation.warnings && evaluation.warnings.length > 0 && (
                      <div
                        data-testid="inspector-conic-warnings"
                        className="mt-1 text-[10px] text-amber-700 dark:text-amber-300 leading-snug"
                      >
                        {evaluation.warnings.join(' ')}
                      </div>
                    )}
                  </div>
                )}

              {selectedObj.kind === 'parabola_four_points' && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-600 dark:text-slate-300">
                    {locale === 'th' ? 'สาขา:' : 'Branch:'}
                  </span>
                  {([0, 1] as const).map((bIdx) => (
                    <button
                      key={bIdx}
                      type="button"
                      data-testid={`inspector-parabola-branch-${bIdx}`}
                      onClick={() =>
                        updateObject(selectedObj.id, (o) =>
                          o.kind === 'parabola_four_points' ? { ...o, branchIndex: bIdx } : o
                        )
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-medium border cursor-pointer ${
                        selectedObj.branchIndex === bIdx
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {locale === 'th' ? `สาขา ${bIdx + 1}` : `Branch ${bIdx + 1}`}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Type-specific parameters: Text Annotation */}
          {isTxt && (
            <div>
              <label
                htmlFor="inspector-text-input"
                className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
              >
                {t.inspector.textContent}
              </label>
              <textarea
                key={`${selectedObj.id}:${selectedObj.text}`}
                id="inspector-text-input"
                data-testid="inspector-text-input"
                rows={2}
                maxLength={500}
                defaultValue={selectedObj.text}
                onBlur={(e) => {
                  const next = e.currentTarget.value.trim();
                  if (next && next !== selectedObj.text) {
                    updateObject(selectedObj.id, (obj) =>
                      obj.kind === 'text_annotation' ? { ...obj, text: next } : obj
                    );
                  }
                }}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          )}

          {/* Primary Color Swatches */}
          <div>
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              {t.inspector.color}
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {COLOR_PALETTE.map((hex) => {
                const currentHex = isPt ? selectedObj.style.fillColor : selectedObj.style.strokeColor;
                const active = currentHex === hex;
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Color ${hex}`}
                    data-testid={`inspector-color-${hex}`}
                    onClick={() =>
                      updatePointStyle(
                        selectedObj.id,
                        isPt
                          ? { fillColor: hex }
                          : isCir || isPoly
                            ? { strokeColor: hex, fillColor: hex }
                            : { strokeColor: hex }
                      )
                    }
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

          {/* Point Size (Points only) */}
          {isPt && (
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
          )}

          {/* Stroke Width, Line Style & Stroke Opacity (Lines, Circles, Polygons, Curves & Conics; never overrides inequality strict boundaries) */}
          {(isLin ||
            isCir ||
            isPoly ||
            selectedObj.kind === 'function_plot' ||
            selectedObj.kind === 'parametric_curve' ||
            selectedObj.kind === 'polar_curve' ||
            selectedObj.kind === 'implicit_curve' ||
            selectedObj.kind === 'general_conic' ||
            selectedObj.kind === 'conic_five_points' ||
            selectedObj.kind === 'parabola_four_points' ||
            selectedObj.kind === 'conic_parabola' ||
            selectedObj.kind === 'conic_ellipse' ||
            selectedObj.kind === 'conic_hyperbola' ||
            (selectedObj.kind === 'transformed_object' && !isPt) ||
            (selectedObj.kind === 'conic_feature' && !isPt)) && (
            <>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="inspector-stroke-range"
                    className="text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                  >
                    {t.inspector.strokeWidth}
                  </label>
                  <span className="text-[11px] font-mono-math text-slate-500 dark:text-slate-400">
                    {selectedObj.style.strokeWidth.toFixed(1)}
                  </span>
                </div>
                <input
                  id="inspector-stroke-range"
                  data-testid="inspector-stroke-range"
                  type="range"
                  min={1}
                  max={6}
                  step={0.5}
                  value={selectedObj.style.strokeWidth}
                  onChange={(e) =>
                    updatePointStyle(selectedObj.id, { strokeWidth: Number(e.target.value) })
                  }
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="inspector-stroke-opacity-range"
                    className="text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                  >
                    {locale === 'th' ? 'ความทึบเส้น' : 'Stroke Opacity'}
                  </label>
                  <span className="text-[11px] font-mono-math text-slate-500 dark:text-slate-400">
                    {Math.round((selectedObj.style.strokeOpacity ?? 1) * 100)}%
                  </span>
                </div>
                <input
                  id="inspector-stroke-opacity-range"
                  data-testid="inspector-stroke-opacity-range"
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={selectedObj.style.strokeOpacity ?? 1}
                  onChange={(e) =>
                    updatePointStyle(selectedObj.id, { strokeOpacity: Number(e.target.value) })
                  }
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>

              <div>
                <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {t.inspector.lineStyle}
                </span>
                <div className="grid grid-cols-2 gap-1">
                  {([0, 1, 2, 3] as const).map((d) => {
                    const labels = [
                      t.inspector.solid,
                      t.inspector.dotted,
                      t.inspector.dashed,
                      t.inspector.dashDot,
                    ];
                    return (
                      <button
                        key={d}
                        type="button"
                        data-testid={`inspector-dash-${d}`}
                        onClick={() => updatePointStyle(selectedObj.id, { dash: d })}
                        className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                          selectedObj.style.dash === d
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {labels[d]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Fill Opacity (Circle, Polygon) */}
          {(isCir || isPoly) && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="inspector-opacity-range"
                  className="text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                >
                  {t.inspector.fillOpacity}
                </label>
                <span className="text-[11px] font-mono-math text-slate-500 dark:text-slate-400">
                  {Math.round(selectedObj.style.fillOpacity * 100)}%
                </span>
              </div>
              <input
                id="inspector-opacity-range"
                data-testid="inspector-opacity-range"
                type="range"
                min={0}
                max={0.8}
                step={0.05}
                value={selectedObj.style.fillOpacity}
                onChange={(e) =>
                  updatePointStyle(selectedObj.id, { fillOpacity: Number(e.target.value) })
                }
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>
          )}

          {/* Advanced Reference Rename (kept separate from Displayed Label) */}
          <details className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 px-2.5 py-1.5">
            <summary
              data-testid="inspector-advanced-toggle"
              className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none"
            >
              {locale === 'th' ? 'คุณสมบัติขั้นสูง (เปลี่ยนชื่ออ้างอิง)' : 'Advanced Properties (Rename Reference)'}
            </summary>
            <div className="mt-2 space-y-1">
              <label
                htmlFor="inspector-name-input"
                className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400"
              >
                {locale === 'th'
                  ? 'ชื่ออ้างอิงในคำสั่ง/สูตร (ไม่เปลี่ยนป้ายที่กำหนดเอง)'
                  : 'Mathematical Reference Name (for commands/formulas)'}
              </label>
              <input
                key={`${selectedObj.id}:${selectedObj.name}`}
                id="inspector-name-input"
                data-testid="inspector-name-input"
                type="text"
                defaultValue={selectedObj.name}
                maxLength={48}
                onBlur={(e) => commitRename(e.currentTarget.value, e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitRename(e.currentTarget.value, e.currentTarget);
                  }
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono-math rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </details>

          {/* Lock toggle (Points only) */}
          {isPt && (
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                data-testid="inspector-lock-toggle"
                onClick={() => setObjectLocked(selectedObj.id, !selectedObj.locked)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer"
              >
                {selectedObj.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                <span>{t.inspector.locked}</span>
              </button>
            </div>
          )}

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
              onClick={handleRequestDelete}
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
