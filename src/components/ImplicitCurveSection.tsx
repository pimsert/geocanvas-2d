import { useState } from 'react';
import type { EvaluatedImplicitCurve } from '../geometry/evaluation/evaluator';
import type { ImplicitContourStatus } from '../geometry/constructions/implicitContour';
import { getDependencyGraph } from '../geometry/dependencies/dependencyGraph';
import {
  isNumericKind,
  type ImplicitCurveObject,
  type ObjectId,
} from '../geometry/model/document';
import { compileImplicitEquation } from '../mathematics/implicitExpression';
import { renderSafeLatexHtml } from '../mathematics/latexSafety';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

const STATUS_LABELS: Record<ImplicitContourStatus, { th: string; en: string }> = {
  contour_detected: { th: 'เส้นโค้งประมาณเชิงตัวเลข (Sampled)', en: 'Approximate Sampled Curve' },
  no_contour_detected: { th: 'ไม่พบเส้นโค้งในช่วงที่สุ่ม', en: 'No Contour Detected in Domain' },
  possible_unresolved_zero_set: { th: 'อาจมีรากซ้ำหรือจุดโดดเดี่ยวที่ยังไม่คลี่คลาย', en: 'Possible Unresolved Zero Set' },
  constant_zero_field: { th: 'ฟังก์ชันเป็นศูนย์ตลอดโดเมน', en: 'Constant Zero Field' },
  constant_nonzero_field: { th: 'ค่าคงที่ไม่เป็นศูนย์ (ไม่มีคำตอบจริง)', en: 'Constant Nonzero Field' },
  invalid_domain_everywhere: { th: 'นิพจน์ไม่นิยามตลอดโดเมน', en: 'Undefined Across Sampled Domain' },
};

interface ImplicitCurveSectionProps {
  curve: ImplicitCurveObject;
  evaluation: EvaluatedImplicitCurve | undefined;
}

export function ImplicitCurveSection({ curve, evaluation }: ImplicitCurveSectionProps) {
  const locale = useUIStore((s) => s.locale);
  const doc = useDocumentStore((s) => s.document);
  const updateObject = useDocumentStore((s) => s.updateObject);
  const isTh = locale === 'th';

  const [eqDraft, setEqDraft] = useState(curve.equation);
  const [editError, setEditError] = useState<string | null>(null);

  const applyEquation = () => {
    const trimmed = eqDraft.trim();
    const compiled = compileImplicitEquation(trimmed);
    if (!compiled.ok) {
      setEditError(compiled.message);
      return;
    }
    const parentIds: ObjectId[] = [];
    for (const sym of compiled.compiled.referencedSymbols) {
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
    setEditError(null);
    updateObject(curve.id, (obj) =>
      obj.kind === 'implicit_curve'
        ? { ...obj, equation: trimmed, parents: parentIds }
        : obj
    );
  };

  const latexPreview = renderSafeLatexHtml(
    curve.equation.includes('=')
      ? curve.equation.replace(/\*/g, '\\cdot ')
      : `${curve.equation.replace(/\*/g, '\\cdot ')} = 0`,
    false
  );

  const status = evaluation?.status === 'defined' ? evaluation.contourStatus : undefined;
  const stats = evaluation?.status === 'defined' ? evaluation.stats : undefined;
  const warnings = evaluation?.status === 'defined' ? evaluation.warnings ?? [] : [];

  return (
    <div
      data-testid="implicit-curve-section"
      className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
          {isTh ? 'เส้นโค้งสมการโดยนัย F(x,y)=0' : 'Implicit Curve F(x,y)=0'}
        </span>
      </div>

      {latexPreview.ok && (
        <div
          data-testid="implicit-latex-preview"
          className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: latexPreview.html }}
        />
      )}

      <div className="space-y-1.5">
        <label className="block text-[10px] font-semibold text-slate-500">
          {isTh ? 'สมการโดยนัย (F(x,y) = 0 หรือ LHS = RHS)' : 'Implicit Equation (F(x,y)=0 or LHS=RHS)'}
        </label>
        <input
          type="text"
          data-testid="implicit-equation-input"
          value={eqDraft}
          onChange={(e) => setEqDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyEquation();
          }}
          className="w-full px-2 py-1.5 text-xs font-mono-math rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
        />
        <button
          type="button"
          data-testid="implicit-apply-btn"
          onClick={applyEquation}
          className="w-full py-1 rounded-md text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
        >
          {isTh ? 'อัปเดตสมการโดยนัย' : 'Apply Implicit Equation'}
        </button>
      </div>

      {editError && (
        <div
          data-testid="implicit-edit-error"
          className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md px-2 py-1.5"
        >
          {editError}
        </div>
      )}

      {/* Sampling Quality Preset */}
      <div>
        <span className="block text-[10px] font-semibold text-slate-500 mb-1">
          {isTh ? 'ความละเอียดการสุ่ม (Grid Quality)' : 'Sampling Quality'}
        </span>
        <div className="grid grid-cols-3 gap-1 text-[10px]">
          {(['draft', 'standard', 'high'] as const).map((q) => (
            <button
              key={q}
              type="button"
              data-testid={`implicit-quality-${q}`}
              onClick={() =>
                updateObject(curve.id, (obj) =>
                  obj.kind === 'implicit_curve' ? { ...obj, quality: q } : obj
                )
              }
              className={`py-1 rounded border cursor-pointer ${
                (curve.quality ?? 'standard') === q
                  ? 'bg-rose-600 text-white border-rose-600 font-semibold'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
              }`}
            >
              {q === 'draft' ? '40²' : q === 'standard' ? '64²' : '96²'}
            </button>
          ))}
        </div>
      </div>

      {/* Topology, Residual & Approximation Status */}
      {status && stats && (
        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-2 text-[10px] space-y-1 text-slate-600 dark:text-slate-300">
          <div
            data-testid="implicit-status-badge"
            className="font-semibold text-slate-800 dark:text-slate-100"
          >
            {isTh ? STATUS_LABELS[status].th : STATUS_LABELS[status].en}
          </div>
          <div className="font-mono-math">
            {isTh ? 'องค์ประกอบ' : 'Components'}: {stats.componentCount} (
            {stats.closedLoopCount} {isTh ? 'วงปิด' : 'closed'}, {stats.openBranchCount}{' '}
            {isTh ? 'เปิด' : 'open'})
          </div>
          <div className="font-mono-math">
            Grid: {stats.gridX}×{stats.gridY} • Evals: {stats.fieldEvaluations} •{' '}
            {stats.computeMs.toFixed(1)} ms
          </div>
          {stats.poleRejectionCount > 0 && (
            <div className="text-amber-700 dark:text-amber-300">
              {isTh
                ? `• กรองจุดขั้ว/ไม่ต่อเนื่องออก ${stats.poleRejectionCount} จุด`
                : `• Rejected ${stats.poleRejectionCount} pole/discontinuity candidate(s)`}
            </div>
          )}
          {warnings.map((w, idx) => (
            <div key={idx} className="text-amber-700 dark:text-amber-300">
              ⚠ {w}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
