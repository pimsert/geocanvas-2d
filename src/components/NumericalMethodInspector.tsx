import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type {
  EvaluatedNumericalAnalysis,
  EvaluatedNumericalIntersection,
  EvaluatedNumericalTangent,
} from '../geometry/evaluation/evaluator';
import type { GeoObjectDefinition } from '../geometry/model/document';
import type { QuadratureMethod } from '../mathematics/numerical/numericalTypes';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

type NumAnalysisDef = Extract<GeoObjectDefinition, { kind: 'numerical_analysis' }>;
type NumTangentDef = Extract<GeoObjectDefinition, { kind: 'numerical_tangent' }>;
type NumIntersectDef = Extract<GeoObjectDefinition, { kind: 'numerical_intersection' }>;

interface NumericalMethodInspectorProps {
  obj: NumAnalysisDef | NumTangentDef | NumIntersectDef;
  evaluation?:
    | EvaluatedNumericalAnalysis
    | EvaluatedNumericalTangent
    | EvaluatedNumericalIntersection;
}

const OP_LABELS: Record<NumAnalysisDef['op'], { th: string; en: string }> = {
  signed_integral: { th: 'ปริพันธ์จำกัดเขต (Signed Integral)', en: 'Definite Signed Integral' },
  geometric_area: { th: 'พื้นที่เรขาคณิตใต้เส้นโค้ง', en: 'Geometric Area vs x-axis' },
  area_between: { th: 'พื้นที่ระหว่างสองเส้นโค้ง', en: 'Area Between Curves' },
  polar_area: { th: 'พื้นที่เชิงขั้ว (Swept Polar Area)', en: 'Polar Swept Area' },
  region_area: { th: 'พื้นที่อาณาบริเวณอสมการ', en: 'Inequality Region Area' },
  arc_length: { th: 'ความยาวส่วนโค้ง (Arc Length)', en: 'Curve Arc Length' },
  derivative_at: { th: 'อนุพันธ์เชิงตัวเลขที่จุด', en: 'Numerical Derivative at Point' },
};

const METHODS: Array<{ id: QuadratureMethod; th: string; en: string }> = [
  { id: 'adaptive_simpson', th: 'Adaptive Simpson', en: 'Adaptive Simpson' },
  { id: 'simpson', th: 'Composite Simpson', en: 'Composite Simpson' },
  { id: 'trapezoid', th: 'Trapezoid (สี่เหลี่ยมคางหมู)', en: 'Composite Trapezoid' },
  { id: 'midpoint', th: 'Midpoint (สี่เหลี่ยมผืนผ้า)', en: 'Composite Midpoint' },
];

export function NumericalMethodInspector({ obj, evaluation }: NumericalMethodInspectorProps) {
  const locale = useUIStore((s) => s.locale);
  const isTh = locale === 'th';
  const updateObject = useDocumentStore((s) => s.updateObject);

  const numStatus = evaluation?.numericalStatus ?? 'uncertain';
  const warnings = evaluation?.warnings ?? [];
  const evalCount = evaluation?.evaluations ?? 0;

  return (
    <div
      data-testid="numerical-method-inspector"
      className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          {isTh ? 'การวิเคราะห์เชิงตัวเลข' : 'Numerical Analysis'}
        </span>
        <span
          data-testid="numerical-status-badge"
          className={`inline-flex items-center gap-1 text-[10px] font-mono-math px-1.5 py-0.5 rounded ${
            numStatus === 'converged'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
              : numStatus === 'approximate'
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
          }`}
        >
          {numStatus === 'converged' ? (
            <CheckCircle2 className="w-3 h-3" />
          ) : (
            <Info className="w-3 h-3" />
          )}
          <span>{numStatus}</span>
        </span>
      </div>

      {obj.kind === 'numerical_analysis' && (
        <>
          <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
            {isTh ? OP_LABELS[obj.op]?.th : OP_LABELS[obj.op]?.en}
          </div>

          {/* Quadrature method selector for integration/area ops */}
          {(obj.op === 'signed_integral' ||
            obj.op === 'geometric_area' ||
            obj.op === 'area_between' ||
            obj.op === 'polar_area') && (
            <div>
              <label
                htmlFor="num-method-select"
                className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
              >
                {isTh ? 'วิธีประมาณค่า (Method)' : 'Quadrature Method'}
              </label>
              <select
                id="num-method-select"
                data-testid="num-method-select"
                value={obj.method ?? 'adaptive_simpson'}
                onChange={(e) => {
                  const nextMethod = e.target.value as QuadratureMethod;
                  updateObject(obj.id, (o) =>
                    o.kind === 'numerical_analysis'
                      ? {
                          ...o,
                          method: nextMethod,
                          showMethodViz: nextMethod !== 'adaptive_simpson',
                        }
                      : o
                  );
                }}
                className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {isTh ? m.th : m.en}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Subdivisions control (for non-adaptive quadrature or region_area base grid) */}
          {((obj.method && obj.method !== 'adaptive_simpson') || obj.op === 'region_area') && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {obj.op === 'region_area'
                    ? isTh ? 'กริดพื้นฐาน (Base Grid)' : 'Base Grid'
                    : isTh ? 'จำนวนช่วงย่อย (n)' : 'Subdivisions (n)'}
                </span>
                <span className="text-[11px] font-mono-math text-slate-600 dark:text-slate-300">
                  {obj.subdivisions ?? (obj.op === 'region_area' ? 48 : 24)}
                </span>
              </div>
              <input
                type="range"
                data-testid="num-subdivisions-range"
                min={obj.op === 'region_area' ? 24 : 4}
                max={obj.op === 'region_area' ? 72 : 120}
                step={2}
                value={obj.subdivisions ?? (obj.op === 'region_area' ? 48 : 24)}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  updateObject(obj.id, (o) =>
                    o.kind === 'numerical_analysis' ? { ...o, subdivisions: n } : o
                  );
                }}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>
          )}

          {/* Interval bounds editor */}
          {(obj.op === 'signed_integral' ||
            obj.op === 'geometric_area' ||
            obj.op === 'area_between' ||
            obj.op === 'polar_area' ||
            obj.op === 'arc_length') && (
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  {isTh ? 'ขอบล่าง (a)' : 'Lower (a)'}
                </label>
                <input
                  type="text"
                  data-testid="num-interval-min"
                  defaultValue={obj.intervalMinExpr ?? ''}
                  onBlur={(e) => {
                    const v = e.currentTarget.value.trim();
                    if (v && v !== obj.intervalMinExpr) {
                      updateObject(obj.id, (o) =>
                        o.kind === 'numerical_analysis' ? { ...o, intervalMinExpr: v } : o
                      );
                    }
                  }}
                  className="w-full px-2 py-1 text-xs font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  {isTh ? 'ขอบบน (b)' : 'Upper (b)'}
                </label>
                <input
                  type="text"
                  data-testid="num-interval-max"
                  defaultValue={obj.intervalMaxExpr ?? ''}
                  onBlur={(e) => {
                    const v = e.currentTarget.value.trim();
                    if (v && v !== obj.intervalMaxExpr) {
                      updateObject(obj.id, (o) =>
                        o.kind === 'numerical_analysis' ? { ...o, intervalMaxExpr: v } : o
                      );
                    }
                  }}
                  className="w-full px-2 py-1 text-xs font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>
          )}

          {/* Display precision */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isTh ? 'ทศนิยมที่แสดง' : 'Display Decimals'}
            </span>
            <select
              data-testid="num-precision-select"
              value={obj.displayPrecision ?? 4}
              onChange={(e) => {
                const prec = Number(e.target.value);
                updateObject(obj.id, (o) =>
                  o.kind === 'numerical_analysis' ? { ...o, displayPrecision: prec } : o
                );
              }}
              className="px-2 py-0.5 text-xs font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {[2, 3, 4, 5, 6, 8].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </>
      )}

      {/* Diagnostics summary */}
      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] font-mono-math space-y-0.5 text-slate-700 dark:text-slate-300">
        <div>
          {isTh ? 'จำนวนการประเมินค่า:' : 'Evaluations:'} {evalCount}
        </div>
        {evaluation?.kind === 'numerical_analysis' && evaluation.estimatedError !== null && evaluation.estimatedError !== undefined && (
          <div>
            {isTh ? 'ค่าคลาดเคลื่อนโดยประมาณ:' : 'Est. Error:'} {evaluation.estimatedError.toExponential(2)}
          </div>
        )}
        {evaluation?.kind === 'numerical_tangent' && (
          <div>
            {evaluation.isVertical
              ? isTh ? 'เส้นตั้งฉากแนวดิ่ง (Vertical)' : 'Vertical line (x = const)'
              : `${isTh ? 'ความชัน' : 'Slope'}: ${evaluation.slope !== null && evaluation.slope !== undefined ? evaluation.slope.toFixed(5) : '—'}`}
          </div>
        )}
        {evaluation?.kind === 'numerical_intersection' && evaluation.residual1 !== undefined && evaluation.residual2 !== undefined && (
          <div>
            |F₁|={evaluation.residual1.toExponential(1)} · |F₂|={evaluation.residual2.toExponential(1)}
          </div>
        )}
      </div>

      {/* Explicit approximation / domain / clipping warnings */}
      {warnings.length > 0 && (
        <div
          data-testid="numerical-warnings"
          className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300 space-y-1"
        >
          {warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
