import { useState } from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import type { EvaluatedInequalityRegion } from '../geometry/evaluation/evaluator';
import type {
  GeoObjectDefinition,
  HatchPattern,
  RegionCombineMode,
} from '../geometry/model/document';
import { parseInequalityString } from '../mathematics/inequalityExpression';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

type InequalityRegionDef = Extract<GeoObjectDefinition, { kind: 'inequality_region' }>;

interface InequalityRegionSectionProps {
  region: InequalityRegionDef;
  evaluation?: EvaluatedInequalityRegion;
}

const HATCH_PRESETS: Array<{ id: HatchPattern; th: string; en: string }> = [
  { id: 'solid', th: 'สีทึบโปร่งแสง', en: 'Solid Fill' },
  { id: 'transparent', th: 'โปร่งใสอ่อน', en: 'Light Tint' },
  { id: 'diagonal_fwd', th: 'ลายเฉียง /', en: 'Diagonal /' },
  { id: 'diagonal_bwd', th: 'ลายเฉียง \\', en: 'Diagonal \\' },
  { id: 'crosshatch', th: 'ลายตารางเฉียง ×', en: 'Crosshatch ×' },
  { id: 'horizontal', th: 'ลายแนวนอน —', en: 'Horizontal' },
  { id: 'vertical', th: 'ลายแนวตั้ง |', en: 'Vertical' },
  { id: 'grid', th: 'ลายตาราง +', en: 'Grid +' },
  { id: 'dots', th: 'ลายจุด ·', en: 'Dots ·' },
  { id: 'none', th: 'ไม่แรเงา (ขอบเท่านั้น)', en: 'Boundary Only' },
];

export function InequalityRegionSection({
  region,
  evaluation,
}: InequalityRegionSectionProps) {
  const locale = useUIStore((s) => s.locale);
  const isTh = locale === 'th';
  const updateObject = useDocumentStore((s) => s.updateObject);
  const updatePointStyle = useDocumentStore((s) => s.updatePointStyle);
  const doc = useDocumentStore((s) => s.document);

  const [newConstraint, setNewConstraint] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resolveParents = (constraints: string[]): string[] => {
    const symbolToId = new Map<string, string>();
    for (const obj of Object.values(doc.objects)) {
      if (obj.kind === 'numeric_slider' || obj.kind === 'numeric_expression' || obj.kind === 'measurement') {
        symbolToId.set(obj.name, obj.id);
      }
    }
    const parentIds = new Set<string>();
    for (const c of constraints) {
      const parsed = parseInequalityString(c);
      if (parsed.ok) {
        for (const sym of parsed.referencedSymbols) {
          const pid = symbolToId.get(sym);
          if (pid) parentIds.add(pid);
        }
      }
    }
    return [...parentIds];
  };

  const commitConstraints = (nextConstraints: string[]) => {
    for (const c of nextConstraints) {
      const parsed = parseInequalityString(c);
      if (!parsed.ok) {
        setErrorMsg(parsed.message);
        return false;
      }
    }
    setErrorMsg(null);
    const parents = resolveParents(nextConstraints);
    updateObject(region.id, (obj) =>
      obj.kind === 'inequality_region'
        ? { ...obj, constraints: nextConstraints, parents }
        : obj
    );
    return true;
  };

  const handleAddConstraint = () => {
    const trimmed = newConstraint.trim();
    if (!trimmed) return;
    if (region.constraints.length >= 6) {
      setErrorMsg(isTh ? 'จำกัดสูงสุด 6 เงื่อนไขต่ออาณาบริเวณ' : 'Maximum 6 constraints per region.');
      return;
    }
    if (commitConstraints([...region.constraints, trimmed])) {
      setNewConstraint('');
    }
  };

  const handleRemoveConstraint = (index: number) => {
    if (region.constraints.length <= 1) return;
    const next = region.constraints.filter((_: string, i: number) => i !== index);
    commitConstraints(next);
  };

  const hatchPattern: HatchPattern = region.hatchPattern ?? 'solid';
  const quality = region.quality ?? 'standard';
  const showBoundary = region.showBoundary ?? true;

  return (
    <div
      data-testid="inspector-inequality-region-section"
      className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          {isTh ? 'อสมการและอาณาบริเวณ' : 'Inequality Region'}
        </span>
        {evaluation?.status === 'defined' && evaluation.regionData && (
          <span
            data-testid="region-eval-badge"
            className="text-[10px] font-mono-math px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
          >
            {evaluation.regionData.fillPolygons.length} {isTh ? 'เซลล์' : 'cells'}
          </span>
        )}
      </div>

      {/* Combine Mode (AND / OR) */}
      {region.constraints.length > 1 && (
        <div>
          <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            {isTh ? 'การรวมเงื่อนไข (Boolean)' : 'Boolean Combine Mode'}
          </span>
          <div className="grid grid-cols-2 gap-1">
            {(['intersection', 'union'] as RegionCombineMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                data-testid={`region-combine-${mode}`}
                onClick={() =>
                  updateObject(region.id, (obj) =>
                    obj.kind === 'inequality_region' ? { ...obj, combineMode: mode } : obj
                  )
                }
                className={`px-2 py-1 text-[11px] font-medium rounded border cursor-pointer ${
                  region.combineMode === mode
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}
              >
                {mode === 'intersection'
                  ? isTh ? 'อินเตอร์เซกชัน (AND)' : 'Intersection (AND)'
                  : isTh ? 'ยูเนียน (OR)' : 'Union (OR)'}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Constraints list */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          {isTh ? 'เงื่อนไข' : 'Constraints'} ({region.constraints.length})
        </span>
        {region.constraints.map((c: string, idx: number) => (
          <div key={`${idx}:${c}`} className="flex items-center gap-1">
            <input
              type="text"
              data-testid={`region-constraint-${idx}`}
              defaultValue={c}
              onBlur={(e) => {
                const v = e.currentTarget.value.trim();
                if (v && v !== c) {
                  const next = [...region.constraints];
                  next[idx] = v;
                  if (!commitConstraints(next)) {
                    e.currentTarget.value = c;
                  }
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
              className="flex-1 min-w-0 px-2 py-1 text-xs font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            {region.constraints.length > 1 && (
              <button
                type="button"
                data-testid={`region-constraint-remove-${idx}`}
                onClick={() => handleRemoveConstraint(idx)}
                className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950 rounded cursor-pointer"
                title={isTh ? 'ลบเงื่อนไข' : 'Remove constraint'}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}

        {/* Add constraint */}
        {region.constraints.length < 6 && (
          <div className="flex items-center gap-1 pt-0.5">
            <input
              type="text"
              data-testid="region-add-constraint-input"
              value={newConstraint}
              onChange={(e) => {
                setNewConstraint(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddConstraint();
              }}
              placeholder={isTh ? 'เพิ่มเงื่อนไข เช่น y >= x' : 'Add constraint e.g. y >= x'}
              className="flex-1 min-w-0 px-2 py-1 text-xs font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <button
              type="button"
              data-testid="region-add-constraint-btn"
              onClick={handleAddConstraint}
              className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-medium cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>{isTh ? 'เพิ่ม' : 'Add'}</span>
            </button>
          </div>
        )}

        {errorMsg && (
          <p data-testid="region-constraint-error" className="text-[11px] text-rose-600 dark:text-rose-400">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Vector Hatch Pattern */}
      <div>
        <label
          htmlFor="region-hatch-select"
          className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
        >
          {isTh ? 'ลายแรเงาเวกเตอร์ (Hatch Pattern)' : 'Vector Hatch Pattern'}
        </label>
        <select
          id="region-hatch-select"
          data-testid="region-hatch-select"
          value={hatchPattern}
          onChange={(e) =>
            updateObject(region.id, (obj) =>
              obj.kind === 'inequality_region'
                ? { ...obj, hatchPattern: e.target.value as HatchPattern }
                : obj
            )
          }
          className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
        >
          {HATCH_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {isTh ? p.th : p.en}
            </option>
          ))}
        </select>
      </div>

      {/* Fill opacity & Boundary toggle */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {isTh ? 'ความทึบสีพื้น' : 'Fill Opacity'}
          </span>
          <span className="text-[11px] font-mono-math text-slate-500">
            {Math.round(region.style.fillOpacity * 100)}%
          </span>
        </div>
        <input
          type="range"
          data-testid="region-fill-opacity"
          min={0}
          max={0.7}
          step={0.05}
          value={region.style.fillOpacity}
          onChange={(e) => updatePointStyle(region.id, { fillOpacity: Number(e.target.value) })}
          className="w-full accent-indigo-600 cursor-pointer"
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            data-testid="region-show-boundary"
            checked={showBoundary}
            onChange={(e) =>
              updateObject(region.id, (obj) =>
                obj.kind === 'inequality_region' ? { ...obj, showBoundary: e.target.checked } : obj
              )
            }
            className="accent-indigo-600"
          />
          <span>{isTh ? 'แสดงเส้นขอบ (ทึบ/ประ)' : 'Show Boundary (Solid/Dashed)'}</span>
        </label>
      </div>

      {/* Quality */}
      <div>
        <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
          {isTh ? 'ความละเอียดการคำนวณ' : 'Sampling Quality'}
        </span>
        <div className="grid grid-cols-3 gap-1">
          {(['draft', 'standard', 'high'] as const).map((q) => (
            <button
              key={q}
              type="button"
              data-testid={`region-quality-${q}`}
              onClick={() =>
                updateObject(region.id, (obj) =>
                  obj.kind === 'inequality_region' ? { ...obj, quality: q } : obj
                )
              }
              className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                quality === q
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
              }`}
            >
              {q === 'draft' ? (isTh ? 'ร่าง' : 'Draft') : q === 'high' ? (isTh ? 'สูง' : 'High') : (isTh ? 'มาตรฐาน' : 'Standard')}
            </button>
          ))}
        </div>
      </div>

      {/* Diagnostic warnings */}
      {evaluation?.regionData?.warnings && evaluation.regionData.warnings.length > 0 && (
        <div
          data-testid="region-warnings"
          className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300 space-y-1"
        >
          {evaluation.regionData.warnings.map((w: string, i: number) => (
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
