import { useState } from 'react';
import type { EvaluatedPolarCurve } from '../geometry/evaluation/evaluator';
import { getDependencyGraph } from '../geometry/dependencies/dependencyGraph';
import {
  DEFAULT_DERIVED_POINT_STYLE,
  generateNextPointName,
  generateObjectId,
  isNumericKind,
  type GeoObjectDefinition,
  type ObjectId,
  type PolarCurveObject,
} from '../geometry/model/document';
import { extractReferencedSymbols, parseExpression } from '../mathematics/expressionEngine';
import { renderSafeLatexHtml } from '../mathematics/latexSafety';
import { degToRad, POLAR_LIMITS, radToDeg } from '../mathematics/polar';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

interface PolarCurveSectionProps {
  curve: PolarCurveObject;
  evaluation: EvaluatedPolarCurve | undefined;
}

export function PolarCurveSection({ curve, evaluation }: PolarCurveSectionProps) {
  const locale = useUIStore((s) => s.locale);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const doc = useDocumentStore((s) => s.document);
  const updateObject = useDocumentStore((s) => s.updateObject);
  const commitBatchCreate = useDocumentStore((s) => s.commitBatchCreate);
  const setGridMode = useDocumentStore((s) => s.setGridMode);
  const setPolarAngleStepDeg = useDocumentStore((s) => s.setPolarAngleStepDeg);
  const setPolarAngleUnit = useDocumentStore((s) => s.setPolarAngleUnit);
  const isTh = locale === 'th';

  const unit = curve.angleUnit ?? 'rad';
  const toDisplay = (rad: number) =>
    unit === 'deg' ? Number(radToDeg(rad).toFixed(2)) : Number(rad.toFixed(4));

  const [exprDraft, setExprDraft] = useState(curve.expression);
  const [minDraft, setMinDraft] = useState(String(toDisplay(curve.thetaMin)));
  const [maxDraft, setMaxDraft] = useState(String(toDisplay(curve.thetaMax)));
  const [budgetDraft, setBudgetDraft] = useState(
    String(curve.sampleBudget ?? POLAR_LIMITS.DEFAULT_SAMPLE_BUDGET)
  );
  const [editError, setEditError] = useState<string | null>(null);

  const applyChanges = () => {
    const trimmed = exprDraft.trim();
    const parsed = parseExpression(trimmed);
    if (!parsed.ok) {
      setEditError(parsed.message);
      return;
    }
    const syms = extractReferencedSymbols(parsed.ast, new Set(['theta']));
    const parentIds: ObjectId[] = [];
    for (const sym of syms) {
      const ref = Object.values(doc.objects).find((o) => o.name === sym);
      if (!ref || (!isNumericKind(ref.kind) && ref.kind !== 'function_plot')) {
        setEditError(
          isTh ? `ไม่พบตัวแปรตัวเลข "${sym}"` : `Unknown numeric variable "${sym}"`
        );
        return;
      }
      if (!parentIds.includes(ref.id)) parentIds.push(ref.id);
    }
    if (getDependencyGraph(doc).wouldCreateCycle(curve.id, parentIds)) {
      setEditError(isTh ? 'การอ้างอิงนี้ทำให้เกิดวงจรพึ่งพา (Cycle)' : 'Dependency cycle detected');
      return;
    }

    const rawMin = Number(minDraft);
    const rawMax = Number(maxDraft);
    if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
      setEditError(isTh ? 'ขอบเขตมุมต้องเป็นจำนวนจริง' : 'Angular domain must be finite numbers');
      return;
    }
    const tMin = unit === 'deg' ? degToRad(rawMin) : rawMin;
    const tMax = unit === 'deg' ? degToRad(rawMax) : rawMax;
    if (tMax <= tMin) {
      setEditError(isTh ? 'ค่ามุมสิ้นสุดต้องมากกว่ามุมเริ่มต้น' : 'thetaMax must be greater than thetaMin');
      return;
    }
    if (tMax - tMin > POLAR_LIMITS.MAX_DOMAIN_SPAN_RAD + 1e-6) {
      setEditError(
        isTh
          ? 'ช่วงมุมกว้างเกินขีดจำกัดที่อนุญาต (สูงสุด 40π เรเดียน)'
          : 'Angular span exceeds maximum allowed (40π rad)'
      );
      return;
    }

    const budget = Math.max(
      POLAR_LIMITS.MIN_SAMPLE_BUDGET,
      Math.min(POLAR_LIMITS.MAX_SAMPLES_PER_BRANCH, Math.round(Number(budgetDraft) || 240))
    );
    setEditError(null);
    updateObject(curve.id, (obj) =>
      obj.kind === 'polar_curve'
        ? {
            ...obj,
            expression: trimmed,
            parents: parentIds,
            thetaMin: tMin,
            thetaMax: tMax,
            sampleBudget: budget,
          }
        : obj
    );
  };

  const createPolarPoint = () => {
    const existingNames = Object.values(doc.objects).map((o) => o.name);
    const name = generateNextPointName(existingNames);
    const obj: GeoObjectDefinition = {
      id: generateObjectId('ppt'),
      name,
      kind: 'polar_point',
      parents: [curve.id],
      curveId: curve.id,
      thetaExpr: 'pi/4',
      branch: 'positive',
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_DERIVED_POINT_STYLE },
    };
    commitBatchCreate([obj], `Create polar point ${name}`);
    setSelectedId(obj.id);
  };

  const latexPreview = renderSafeLatexHtml(
    `${curve.variant === 'r_squared' ? 'r^2' : 'r'} = ${curve.expression.replace(/\*/g, '\\cdot ').replace(/\btheta\b/g, '\\theta').replace(/\bpi\b/g, '\\pi')}`,
    false
  );

  const gridMode = doc.viewport.gridMode ?? 'cartesian';
  const angleStep = doc.viewport.polarAngleStepDeg ?? 30;
  const gridUnit = doc.viewport.polarAngleUnit ?? 'rad';

  return (
    <div
      data-testid="polar-curve-section"
      className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
          {isTh ? 'กราฟพิกัดเชิงขั้ว (Polar)' : 'Polar Curve'}
        </span>
        <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-[10px]">
          <button
            type="button"
            data-testid="polar-variant-explicit"
            onClick={() =>
              updateObject(curve.id, (obj) =>
                obj.kind === 'polar_curve' ? { ...obj, variant: 'explicit' } : obj
              )
            }
            className={`px-2 py-0.5 cursor-pointer ${
              curve.variant === 'explicit'
                ? 'bg-teal-600 text-white font-semibold'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            r = f(θ)
          </button>
          <button
            type="button"
            data-testid="polar-variant-r_squared"
            onClick={() =>
              updateObject(curve.id, (obj) =>
                obj.kind === 'polar_curve' ? { ...obj, variant: 'r_squared' } : obj
              )
            }
            className={`px-2 py-0.5 cursor-pointer ${
              curve.variant === 'r_squared'
                ? 'bg-teal-600 text-white font-semibold'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            r² = g(θ)
          </button>
        </div>
      </div>

      {latexPreview.ok && (
        <div
          data-testid="polar-latex-preview"
          className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: latexPreview.html }}
        />
      )}

      <div className="space-y-1.5">
        <label className="block text-[10px] font-semibold text-slate-500">
          {curve.variant === 'r_squared' ? 'r² = g(theta)' : 'r = f(theta)'}
        </label>
        <input
          type="text"
          data-testid="polar-expression-input"
          value={exprDraft}
          onChange={(e) => setExprDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyChanges();
          }}
          className="w-full px-2 py-1.5 text-xs font-mono-math rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
        />

        <div className="grid grid-cols-2 gap-1.5">
          <label className="block">
            <span className="block text-[10px] text-slate-500">
              θ min ({unit})
            </span>
            <input
              type="number"
              step="any"
              data-testid="polar-domain-min"
              value={minDraft}
              onChange={(e) => setMinDraft(e.target.value)}
              className="w-full px-1.5 py-1 text-[11px] font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </label>
          <label className="block">
            <span className="block text-[10px] text-slate-500">
              θ max ({unit})
            </span>
            <input
              type="number"
              step="any"
              data-testid="polar-domain-max"
              value={maxDraft}
              onChange={(e) => setMaxDraft(e.target.value)}
              className="w-full px-1.5 py-1 text-[11px] font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-1.5 items-end">
          <label className="block">
            <span className="block text-[10px] text-slate-500">
              {isTh ? 'หน่วยมุม' : 'Angle Unit'}
            </span>
            <select
              data-testid="polar-angle-unit-select"
              value={unit}
              onChange={(e) => {
                const nextUnit = e.target.value as 'rad' | 'deg';
                updateObject(curve.id, (obj) =>
                  obj.kind === 'polar_curve' ? { ...obj, angleUnit: nextUnit } : obj
                );
              }}
              className="w-full px-1.5 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="rad">{isTh ? 'เรเดียน (rad)' : 'Radians (rad)'}</option>
              <option value="deg">{isTh ? 'องศา (deg)' : 'Degrees (deg)'}</option>
            </select>
          </label>
          <label className="block">
            <span className="block text-[10px] text-slate-500">
              {isTh ? 'งบจุดสุ่ม (32–1200)' : 'Samples (32–1200)'}
            </span>
            <input
              type="number"
              min={32}
              max={1200}
              step={32}
              data-testid="polar-sample-budget"
              value={budgetDraft}
              onChange={(e) => setBudgetDraft(e.target.value)}
              className="w-full px-1.5 py-1 text-[11px] font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </label>
        </div>

        <button
          type="button"
          data-testid="polar-apply-btn"
          onClick={applyChanges}
          className="w-full py-1 rounded-md text-[11px] font-semibold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
        >
          {isTh ? 'อัปเดตกราฟเชิงขั้ว' : 'Apply Polar Curve'}
        </button>
      </div>

      {editError && (
        <div
          data-testid="polar-edit-error"
          className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md px-2 py-1.5"
        >
          {editError}
        </div>
      )}

      {/* Negative radius highlight toggle */}
      <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
        <input
          type="checkbox"
          data-testid="polar-toggle-negative-radius"
          checked={Boolean(curve.showNegativeRadiusStyle)}
          onChange={(e) => {
            const checked = e.target.checked;
            updateObject(curve.id, (obj) =>
              obj.kind === 'polar_curve' ? { ...obj, showNegativeRadiusStyle: checked } : obj
            );
          }}
          className="rounded border-slate-300 text-teal-600"
        />
        <span>{isTh ? 'เน้นช่วงรัศมีติดลบ (r < 0 เส้นประ)' : 'Highlight r < 0 (dashed)'}</span>
      </label>

      {/* Sampling & Approximation Status */}
      {evaluation?.status === 'defined' && evaluation.budgetStatus && (
        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-2 text-[10px] space-y-1 text-slate-600 dark:text-slate-300">
          <div className="font-mono-math">
            {isTh ? 'จุดสุ่ม' : 'Points'}: {evaluation.budgetStatus.totalPoints} •{' '}
            {isTh ? 'การคำนวณ' : 'Evals'}: {evaluation.budgetStatus.totalEvaluations}
          </div>
          {evaluation.metadata?.hasNegativeRadius && (
            <div className="text-rose-600 dark:text-rose-400">
              {isTh ? '• พบช่วงรัศมีติดลบ (r < 0)' : '• Contains negative-radius (r < 0) segments'}
            </div>
          )}
          {evaluation.budgetStatus.warnings.map((w, idx) => (
            <div key={idx} className="text-amber-700 dark:text-amber-300">
              ⚠ {w}
            </div>
          ))}
        </div>
      )}

      {/* Create linked PolarPoint */}
      <button
        type="button"
        data-testid="polar-create-point-btn"
        onClick={createPolarPoint}
        className="w-full py-1 rounded-md text-[11px] font-medium bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 cursor-pointer"
      >
        + {isTh ? 'สร้างจุดบนเส้นโค้งที่ θ = π/4' : 'Create PolarPoint at θ = π/4'}
      </button>

      {/* Viewport Polar Grid Controls */}
      <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
        <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          {isTh ? 'ตารางพิกัด (Grid Mode)' : 'Coordinate Grid Mode'}
        </span>
        <div className="grid grid-cols-3 gap-1 text-[10px]">
          {(['cartesian', 'polar', 'both'] as const).map((m) => (
            <button
              key={m}
              type="button"
              data-testid={`grid-mode-${m}`}
              onClick={() => setGridMode(m)}
              className={`py-1 rounded border cursor-pointer ${
                gridMode === m
                  ? 'bg-indigo-600 text-white border-indigo-600 font-semibold'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
              }`}
            >
              {m === 'cartesian' ? (isTh ? 'ฉาก' : 'Cart') : m === 'polar' ? (isTh ? 'เชิงขั้ว' : 'Polar') : (isTh ? 'คู่' : 'Both')}
            </button>
          ))}
        </div>
        {(gridMode === 'polar' || gridMode === 'both') && (
          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
            <select
              data-testid="polar-grid-step-select"
              value={angleStep}
              onChange={(e) => setPolarAngleStepDeg(Number(e.target.value) as 15 | 30 | 45)}
              className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value={15}>15° (π/12)</option>
              <option value={30}>30° (π/6)</option>
              <option value={45}>45° (π/4)</option>
            </select>
            <select
              data-testid="polar-grid-unit-select"
              value={gridUnit}
              onChange={(e) => setPolarAngleUnit(e.target.value as 'rad' | 'deg')}
              className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="rad">π rad</option>
              <option value="deg">deg °</option>
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
