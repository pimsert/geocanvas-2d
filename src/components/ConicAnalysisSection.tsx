import { useState } from 'react';
import type { EvaluatedGeneralConic } from '../geometry/evaluation/evaluator';
import type { ConicClassificationKind } from '../geometry/constructions/generalConic';
import {
  DEFAULT_CONSTRUCTED_LINE_STYLE,
  DEFAULT_DERIVED_POINT_STYLE,
  generateNextNamedSeries,
  generateNextPointName,
  generateObjectId,
  isNumericKind,
  type ConicFeatureRole,
  type GeneralConicObject,
  type GeoObjectDefinition,
  type ObjectId,
} from '../geometry/model/document';
import { getDependencyGraph } from '../geometry/dependencies/dependencyGraph';
import { evaluateDocument } from '../geometry/evaluation/evaluator';
import { extractReferencedSymbols, parseExpression } from '../mathematics/expressionEngine';
import { renderSafeLatexHtml } from '../mathematics/latexSafety';
import {
  collectConicEquationSymbols,
  extractQuadraticFromEquation,
  splitConicEquation,
} from '../mathematics/quadraticPolynomial';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

const CLASSIFICATION_LABELS: Record<ConicClassificationKind, { th: string; en: string }> = {
  circle: { th: 'วงกลม (Circle)', en: 'Circle' },
  ellipse: { th: 'วงรี (Ellipse)', en: 'Ellipse' },
  hyperbola: { th: 'ไฮเพอร์โบลา (Hyperbola)', en: 'Hyperbola' },
  parabola: { th: 'พาราโบลา (Parabola)', en: 'Parabola' },
  intersecting_lines: { th: 'เส้นตรงสองเส้นตัดกัน', en: 'Intersecting Lines' },
  parallel_lines: { th: 'เส้นตรงขนานสองเส้น', en: 'Parallel Lines' },
  repeated_line: { th: 'เส้นตรงซ้อนทับ (กำลังสอง)', en: 'Repeated Line' },
  single_line: { th: 'เส้นตรงเดี่ยว', en: 'Single Line' },
  single_point: { th: 'จุดเดี่ยว (เสื่อมสภาพ)', en: 'Single Point' },
  empty_set: { th: 'เซตว่าง (ไม่มีจุดจริง)', en: 'Empty Set (No Real Locus)' },
  entire_plane: { th: 'ระนาบทั้งหมด (0 = 0)', en: 'Entire Plane (0 = 0)' },
};

function fmt(n: number | null | undefined, digits = 3): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const cleaned = Math.abs(n) < 1e-10 ? 0 : n;
  return cleaned.toFixed(digits);
}

function SafeLatex({ latex }: { latex: string }) {
  const rendered = renderSafeLatexHtml(latex, false);
  if (!rendered.ok) {
    return <span className="font-mono-math text-[11px] break-all">{latex}</span>;
  }
  return (
    <span
      className="inline-block max-w-full overflow-x-auto align-middle"
      dangerouslySetInnerHTML={{ __html: rendered.html }}
    />
  );
}

interface ConicAnalysisSectionProps {
  conic: GeneralConicObject;
  evaluation: EvaluatedGeneralConic | undefined;
}

export function ConicAnalysisSection({ conic, evaluation }: ConicAnalysisSectionProps) {
  const locale = useUIStore((s) => s.locale);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const updateObject = useDocumentStore((s) => s.updateObject);
  const commitBatchCreate = useDocumentStore((s) => s.commitBatchCreate);
  const doc = useDocumentStore((s) => s.document);
  const isTh = locale === 'th';

  const [eqDraft, setEqDraft] = useState(
    conic.equation ??
      (conic.coeffExprs
        ? `${conic.coeffExprs.A}*x^2 + ${conic.coeffExprs.B}*x*y + ${conic.coeffExprs.C}*y^2 + ${conic.coeffExprs.D}*x + ${conic.coeffExprs.E}*y + ${conic.coeffExprs.F} = 0`
        : '5*x^2 + 6*x*y + 5*y^2 = 8')
  );
  const [coeffDrafts, setCoeffDrafts] = useState<{
    A: string;
    B: string;
    C: string;
    D: string;
    E: string;
    F: string;
  }>(conic.coeffExprs ?? { A: '1', B: '0', C: '1', D: '0', E: '0', F: '-4' });
  const [editError, setEditError] = useState<string | null>(null);

  const analysis = evaluation?.status === 'defined' ? evaluation.analysis : undefined;

  const findNumericParent = (sym: string): { id: ObjectId; value?: number } | null => {
    const ref = Object.values(doc.objects).find((o) => o.name === sym);
    if (!ref || !isNumericKind(ref.kind)) return null;
    const evals = evaluateDocument(doc);
    const ev = evals.get(ref.id);
    const val = ev && ev.status === 'defined' && 'value' in ev ? ev.value : undefined;
    return { id: ref.id, value: val };
  };

  const applyEquationEdit = () => {
    const trimmed = eqDraft.trim();
    const split = splitConicEquation(trimmed);
    if (!split.ok) {
      setEditError(split.message);
      return;
    }
    const syms = collectConicEquationSymbols(trimmed);
    const parentIds: ObjectId[] = [];
    const vars: Record<string, number> = {};
    for (const sym of syms) {
      const ref = findNumericParent(sym);
      if (!ref) {
        setEditError(isTh ? `ไม่พบตัวแปรตัวเลข "${sym}"` : `Unknown numeric variable "${sym}"`);
        return;
      }
      if (!parentIds.includes(ref.id)) parentIds.push(ref.id);
      if (ref.value !== undefined) vars[sym] = ref.value;
    }
    if (getDependencyGraph(doc).wouldCreateCycle(conic.id, parentIds)) {
      setEditError(isTh ? 'การอ้างอิงนี้ทำให้เกิดวงจรพึ่งพา (Cycle)' : 'Dependency cycle detected');
      return;
    }
    const dryRun = extractQuadraticFromEquation(trimmed, { variables: vars });
    if (!dryRun.ok) {
      setEditError(dryRun.message);
      return;
    }
    setEditError(null);
    updateObject(conic.id, (obj) =>
      obj.kind === 'general_conic'
        ? {
            ...obj,
            inputMode: 'equation',
            equation: trimmed,
            coeffExprs: undefined,
            parents: parentIds,
          }
        : obj
    );
  };

  const applyCoefficientsEdit = () => {
    const parentSet = new Set<ObjectId>();
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
    const cleaned = {
      A: coeffDrafts.A.trim(),
      B: coeffDrafts.B.trim(),
      C: coeffDrafts.C.trim(),
      D: coeffDrafts.D.trim(),
      E: coeffDrafts.E.trim(),
      F: coeffDrafts.F.trim(),
    };
    for (const letter of letters) {
      const parsed = parseExpression(cleaned[letter]);
      if (!parsed.ok) {
        setEditError(`Coeff ${letter}: ${parsed.message}`);
        return;
      }
      const syms = extractReferencedSymbols(parsed.ast);
      for (const sym of syms) {
        const ref = findNumericParent(sym);
        if (!ref) {
          setEditError(
            isTh ? `ไม่พบตัวแปรตัวเลข "${sym}" ในสัมประสิทธิ์ ${letter}` : `Unknown numeric variable "${sym}" in ${letter}`
          );
          return;
        }
        parentSet.add(ref.id);
      }
    }
    const parentIds = Array.from(parentSet);
    if (getDependencyGraph(doc).wouldCreateCycle(conic.id, parentIds)) {
      setEditError(isTh ? 'การอ้างอิงนี้ทำให้เกิดวงจรพึ่งพา (Cycle)' : 'Dependency cycle detected');
      return;
    }
    setEditError(null);
    updateObject(conic.id, (obj) =>
      obj.kind === 'general_conic'
        ? {
            ...obj,
            inputMode: 'coefficients',
            coeffExprs: cleaned,
            equation: undefined,
            parents: parentIds,
          }
        : obj
    );
  };

  const switchMode = (nextMode: 'equation' | 'coefficients') => {
    setEditError(null);
    if (nextMode === 'coefficients' && analysis) {
      const c = analysis.originalCoefficients;
      const nextCoeffs = {
        A: String(Number(c.A.toFixed(6))),
        B: String(Number(c.B.toFixed(6))),
        C: String(Number(c.C.toFixed(6))),
        D: String(Number(c.D.toFixed(6))),
        E: String(Number(c.E.toFixed(6))),
        F: String(Number(c.F.toFixed(6))),
      };
      setCoeffDrafts(nextCoeffs);
      updateObject(conic.id, (obj) =>
        obj.kind === 'general_conic'
          ? {
              ...obj,
              inputMode: 'coefficients',
              coeffExprs: nextCoeffs,
              equation: undefined,
              parents: [],
            }
          : obj
      );
    } else if (nextMode === 'equation') {
      const nextEq = conic.equation ?? eqDraft;
      setEqDraft(nextEq);
      updateObject(conic.id, (obj) =>
        obj.kind === 'general_conic'
          ? {
              ...obj,
              inputMode: 'equation',
              equation: nextEq,
              coeffExprs: undefined,
            }
          : obj
      );
    }
  };

  const createLinkedFeature = (role: ConicFeatureRole) => {
    const existingNames = Object.values(doc.objects).map((o) => o.name);
    const isLine =
      role === 'major_axis' ||
      role === 'minor_axis' ||
      role === 'directrix_0' ||
      role === 'directrix_1' ||
      role === 'asymptote_0' ||
      role === 'asymptote_1';
    const name = isLine
      ? generateNextNamedSeries('cf', existingNames)
      : generateNextPointName(existingNames);
    const obj: GeoObjectDefinition = {
      id: generateObjectId('cfeat'),
      name,
      kind: 'conic_feature',
      parents: [conic.id],
      conicId: conic.id,
      role,
      visible: true,
      auxiliary: false,
      locked: true,
      style: isLine ? { ...DEFAULT_CONSTRUCTED_LINE_STYLE } : { ...DEFAULT_DERIVED_POINT_STYLE },
    };
    commitBatchCreate([obj], `Create conic feature ${role}`);
    setSelectedId(obj.id);
  };

  const overlayFlags: Array<{
    key:
      | 'showPrincipalAxes'
      | 'showCenter'
      | 'showVertices'
      | 'showFoci'
      | 'showDirectrices'
      | 'showAsymptotes';
    th: string;
    en: string;
  }> = [
    { key: 'showPrincipalAxes', th: 'แกนหลัก (Axes)', en: 'Principal Axes' },
    { key: 'showCenter', th: 'จุดศูนย์กลาง/ยอด', en: 'Center / Vertex' },
    { key: 'showVertices', th: 'จุดยอด (Vertices)', en: 'Vertices' },
    { key: 'showFoci', th: 'จุดโฟกัส (Foci)', en: 'Foci' },
    { key: 'showDirectrices', th: 'เส้นไดเรกตริกซ์', en: 'Directrices' },
    { key: 'showAsymptotes', th: 'เส้นกำกับ (Asymptotes)', en: 'Asymptotes' },
  ];

  return (
    <div
      data-testid="conic-analysis-section"
      className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          {isTh ? 'วิเคราะห์ภาคตัดกรวยทั่วไป' : 'General Conic Analysis'}
        </span>
        <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-[10px]">
          <button
            type="button"
            data-testid="conic-mode-equation"
            onClick={() => switchMode('equation')}
            className={`px-2 py-0.5 cursor-pointer ${
              conic.inputMode === 'equation'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {isTh ? 'สมการ' : 'Eq'}
          </button>
          <button
            type="button"
            data-testid="conic-mode-coefficients"
            onClick={() => switchMode('coefficients')}
            className={`px-2 py-0.5 cursor-pointer ${
              conic.inputMode === 'coefficients'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            A–F
          </button>
        </div>
      </div>

      {/* Equation or Coefficient Editors */}
      {conic.inputMode === 'equation' ? (
        <div className="space-y-1.5">
          <input
            type="text"
            data-testid="conic-equation-input"
            value={eqDraft}
            onChange={(e) => setEqDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyEquationEdit();
            }}
            className="w-full px-2 py-1.5 text-xs font-mono-math rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <button
            type="button"
            data-testid="conic-apply-equation-btn"
            onClick={applyEquationEdit}
            className="w-full py-1 rounded-md text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
          >
            {isTh ? 'อัปเดตสมการ' : 'Apply Equation'}
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="grid grid-cols-3 gap-1.5">
            {(['A', 'B', 'C', 'D', 'E', 'F'] as const).map((letter) => (
              <label key={letter} className="block">
                <span className="block text-[10px] font-semibold text-slate-500">{letter}</span>
                <input
                  type="text"
                  data-testid={`conic-coeff-${letter}`}
                  value={coeffDrafts[letter]}
                  onChange={(e) => {
                    setCoeffDrafts({ ...coeffDrafts, [letter]: e.target.value });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') applyCoefficientsEdit();
                  }}
                  className="w-full px-1.5 py-1 text-[11px] font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            data-testid="conic-apply-coeffs-btn"
            onClick={applyCoefficientsEdit}
            className="w-full py-1 rounded-md text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
          >
            {isTh ? 'อัปเดตสัมประสิทธิ์ A–F' : 'Apply Coefficients'}
          </button>
        </div>
      )}

      {editError && (
        <div
          data-testid="conic-edit-error"
          className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md px-2 py-1.5"
        >
          {editError}
        </div>
      )}

      {/* Classification & Analytic Report */}
      {analysis ? (
        <div className="space-y-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-2.5 text-[11px]">
          <div className="flex items-center justify-between gap-1 flex-wrap">
            <span
              data-testid="conic-classification-badge"
              className="px-2 py-0.5 rounded-full font-bold bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300"
            >
              {isTh
                ? CLASSIFICATION_LABELS[analysis.classification].th
                : CLASSIFICATION_LABELS[analysis.classification].en}
            </span>
            {analysis.confidence === 'uncertain_near_degenerate' && (
              <span
                data-testid="conic-near-degenerate-badge"
                className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold"
              >
                {isTh ? 'ใกล้เสื่อมสภาพ' : 'Near-Degenerate'}
              </span>
            )}
          </div>

          <div>
            <span className="block text-[10px] text-slate-500">
              {isTh ? 'สมการรูปมาตรฐาน (Canonical):' : 'Canonical Form:'}
            </span>
            <div data-testid="conic-canonical-eq" className="mt-0.5 text-slate-900 dark:text-slate-100">
              <SafeLatex latex={analysis.canonicalLatex} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] font-mono-math text-slate-700 dark:text-slate-300 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
            <div>λ₁ = {fmt(analysis.eigenvalues[0])}</div>
            <div>λ₂ = {fmt(analysis.eigenvalues[1])}</div>
            <div>θ = {fmt((analysis.rotationAngleRad * 180) / Math.PI, 2)}°</div>
            <div>rank(Q) = {analysis.rankQ}</div>
            {analysis.center && (
              <div className="col-span-2">
                {isTh ? 'ศูนย์กลาง' : 'Center'}: ({fmt(analysis.center[0])}, {fmt(analysis.center[1])})
              </div>
            )}
            {analysis.vertex && (
              <div className="col-span-2">
                {isTh ? 'จุดยอด' : 'Vertex'}: ({fmt(analysis.vertex[0])}, {fmt(analysis.vertex[1])})
              </div>
            )}
            {analysis.radius !== null && <div>r = {fmt(analysis.radius)}</div>}
            {analysis.semiMajor !== null && <div>a = {fmt(analysis.semiMajor)}</div>}
            {analysis.semiMinor !== null && <div>b = {fmt(analysis.semiMinor)}</div>}
            {analysis.focalParameter !== null && <div>p = {fmt(analysis.focalParameter)}</div>}
            {analysis.eccentricity !== null && <div>e = {fmt(analysis.eccentricity)}</div>}
            {analysis.area !== null && <div>Area = {fmt(analysis.area)}</div>}
          </div>

          {analysis.foci.length > 0 && (
            <div className="text-[10px] font-mono-math text-slate-600 dark:text-slate-300">
              {isTh ? 'โฟกัส' : 'Foci'}:{' '}
              {analysis.foci.map((f, i) => `F${i + 1}(${fmt(f[0], 2)}, ${fmt(f[1], 2)})`).join(', ')}
            </div>
          )}

          {analysis.warnings.length > 0 && (
            <ul className="text-[10px] text-amber-700 dark:text-amber-300 list-disc pl-4 space-y-0.5">
              {analysis.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="text-[11px] text-rose-600 dark:text-rose-400">
          {evaluation?.status === 'undefined' ? evaluation.reason : 'Undefined conic'}
        </div>
      )}

      {/* Visual Overlay Toggles */}
      <div className="space-y-1">
        <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          {isTh ? 'แสดงองค์ประกอบวิเคราะห์' : 'Analytic Overlays'}
        </span>
        <div className="grid grid-cols-2 gap-1">
          {overlayFlags.map((flag) => (
            <label
              key={flag.key}
              className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <input
                type="checkbox"
                data-testid={`conic-toggle-${flag.key}`}
                checked={Boolean(conic[flag.key])}
                onChange={(e) => {
                  const checked = e.target.checked;
                  updateObject(conic.id, (obj) =>
                    obj.kind === 'general_conic' ? { ...obj, [flag.key]: checked } : obj
                  );
                }}
                className="rounded border-slate-300 text-indigo-600"
              />
              <span className="truncate">{isTh ? flag.th : flag.en}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Create Linked Conic Feature Objects in DAG */}
      {analysis && (
        <div className="space-y-1">
          <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {isTh ? 'สร้างวัตถุอ้างอิงพลวัต (Linked Feature)' : 'Create Linked Feature'}
          </span>
          <div className="flex flex-wrap gap-1">
            {(analysis.center || analysis.vertex) && (
              <button
                type="button"
                data-testid="conic-create-feature-center"
                onClick={() => createLinkedFeature('center')}
                className="px-2 py-0.5 rounded text-[10px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 cursor-pointer"
              >
                + {isTh ? 'ศูนย์กลาง/ยอด' : 'Center/Vertex'}
              </button>
            )}
            {analysis.foci.length >= 1 && (
              <button
                type="button"
                data-testid="conic-create-feature-focus_0"
                onClick={() => createLinkedFeature('focus_0')}
                className="px-2 py-0.5 rounded text-[10px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 cursor-pointer"
              >
                + F₁
              </button>
            )}
            {analysis.foci.length >= 2 && (
              <button
                type="button"
                data-testid="conic-create-feature-focus_1"
                onClick={() => createLinkedFeature('focus_1')}
                className="px-2 py-0.5 rounded text-[10px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 cursor-pointer"
              >
                + F₂
              </button>
            )}
            {analysis.principalAxes.length >= 1 && (
              <button
                type="button"
                data-testid="conic-create-feature-major_axis"
                onClick={() => createLinkedFeature('major_axis')}
                className="px-2 py-0.5 rounded text-[10px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 cursor-pointer"
              >
                + {isTh ? 'แกนเอก' : 'Major Axis'}
              </button>
            )}
            {analysis.asymptotes.length >= 1 && (
              <button
                type="button"
                data-testid="conic-create-feature-asymptote_0"
                onClick={() => createLinkedFeature('asymptote_0')}
                className="px-2 py-0.5 rounded text-[10px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 cursor-pointer"
              >
                + {isTh ? 'เส้นกำกับ 1' : 'Asymptote 1'}
              </button>
            )}
            {analysis.directrices.length >= 1 && (
              <button
                type="button"
                data-testid="conic-create-feature-directrix_0"
                onClick={() => createLinkedFeature('directrix_0')}
                className="px-2 py-0.5 rounded text-[10px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 cursor-pointer"
              >
                + {isTh ? 'ไดเรกตริกซ์ 1' : 'Directrix 1'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
