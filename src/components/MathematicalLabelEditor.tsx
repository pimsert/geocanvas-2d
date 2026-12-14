import { useRef, useState } from 'react';
import { Lock, RotateCcw, Unlock } from 'lucide-react';
import {
  DIRECTION_OFFSETS,
  normalizeLatexCaptionSource,
} from '../geometry/labels/labelEngine';
import {
  COLOR_PALETTE,
  type GeoObjectDefinition,
  type LabelContentMode,
  type LabelDirection,
  type LabelPlacementMode,
} from '../geometry/model/document';
import {
  renderAnnotationToSafeHtml,
  validateAnnotationContent,
} from '../mathematics/latexSafety';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

const MATH_TEMPLATES: Array<{ label: string; snippet: string; title: string }> = [
  { label: 'a₁', snippet: 'a_1', title: 'Subscript' },
  { label: 'x²', snippet: 'x^2', title: 'Superscript' },
  { label: 'a/b', snippet: '\\frac{a}{b}', title: 'Fraction' },
  { label: '√x', snippet: '\\sqrt{x}', title: 'Square root' },
  { label: 'θ', snippet: '\\theta', title: 'Theta' },
  { label: 'π', snippet: '\\pi', title: 'Pi' },
  { label: '→', snippet: '\\overrightarrow{AB}', title: 'Vector' },
  { label: '∠', snippet: '\\angle ABC', title: 'Angle' },
  { label: '∞', snippet: '\\infty', title: 'Infinity' },
  { label: '∫', snippet: '\\int_0^1 x^2\\,dx', title: 'Integral' },
  { label: '∑', snippet: '\\sum_{i=1}^{n}', title: 'Summation' },
  { label: '≤', snippet: '\\leq', title: 'Less or equal' },
  { label: '∈', snippet: '\\in', title: 'Element of' },
  { label: 'ℝ', snippet: '\\mathbb{R}', title: 'Real numbers' },
];

const DIR_GRID: Array<LabelDirection | null> = [
  'top_left',
  'top',
  'top_right',
  'left',
  null,
  'right',
  'bottom_left',
  'bottom',
  'bottom_right',
];

const DIR_ARROWS: Record<LabelDirection, string> = {
  top_left: '↖',
  top: '↑',
  top_right: '↗',
  left: '←',
  right: '→',
  bottom_left: '↙',
  bottom: '↓',
  bottom_right: '↘',
};

interface MathematicalLabelEditorProps {
  obj: GeoObjectDefinition;
}

export function MathematicalLabelEditor({ obj }: MathematicalLabelEditorProps) {
  const locale = useUIStore((s) => s.locale);
  const updatePointStyle = useDocumentStore((s) => s.updatePointStyle);
  const isTh = locale === 'th';

  const mode: LabelContentMode = obj.style.labelMode ?? 'name';
  const placementMode: LabelPlacementMode = obj.style.labelPlacementMode ?? 'default';
  const [captionDraft, setCaptionDraft] = useState(obj.style.labelCaption ?? '');
  const [captionError, setCaptionError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isCustomCaption =
    mode === 'caption_plain' || mode === 'caption_latex' || mode === 'caption_mixed';

  const commitCaption = (raw: string, nextMode: LabelContentMode = mode) => {
    const trimmed = raw.trim();
    if (nextMode === 'caption_latex' && trimmed) {
      const norm = normalizeLatexCaptionSource(trimmed);
      const check = validateAnnotationContent(norm, 'latex');
      if (!check.ok) {
        setCaptionError(check.message);
        return;
      }
    } else if (nextMode === 'caption_mixed' && trimmed) {
      const check = validateAnnotationContent(trimmed, 'mixed');
      if (!check.ok) {
        setCaptionError(check.message);
        return;
      }
    }
    setCaptionError(null);
    updatePointStyle(obj.id, { labelMode: nextMode, labelCaption: trimmed });
  };

  const insertTemplate = (snippet: string) => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? captionDraft.length;
    const end = el?.selectionEnd ?? captionDraft.length;
    const next = captionDraft.slice(0, start) + snippet + captionDraft.slice(end);
    setCaptionDraft(next);
    if (!isCustomCaption) {
      commitCaption(next, 'caption_latex');
    }
  };

  // Live preview
  const previewResult = (() => {
    if (!isCustomCaption || !captionDraft.trim()) return null;
    if (mode === 'caption_latex') {
      return renderAnnotationToSafeHtml(normalizeLatexCaptionSource(captionDraft), 'latex');
    }
    return renderAnnotationToSafeHtml(
      captionDraft,
      mode === 'caption_mixed' ? 'mixed' : 'plain'
    );
  })();

  return (
    <div
      data-testid="math-label-editor"
      className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          {isTh ? 'ป้ายกำกับและสูตร LaTeX' : 'Mathematical Label'}
        </span>
        <label className="flex items-center gap-1 text-[11px] cursor-pointer">
          <input
            type="checkbox"
            data-testid="label-visible-toggle"
            checked={obj.style.labelVisible}
            onChange={(e) => updatePointStyle(obj.id, { labelVisible: e.target.checked })}
            className="rounded border-slate-300 text-indigo-600"
          />
          <span>{isTh ? 'แสดง' : 'Show'}</span>
        </label>
      </div>

      {/* Label Content Mode */}
      <div>
        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
          {isTh ? 'โหมดป้ายกำกับ (แยกจากชื่ออ้างอิง)' : 'Label Mode (Independent of ID/Name)'}
        </label>
        <select
          data-testid="label-mode-select"
          value={mode}
          onChange={(e) => {
            const nextMode = e.target.value as LabelContentMode;
            setCaptionError(null);
            updatePointStyle(obj.id, { labelMode: nextMode });
          }}
          className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
        >
          <option value="name">{isTh ? 'ชื่อวัตถุ (Name)' : 'Object Name'}</option>
          <option value="value">{isTh ? 'ค่าทางคณิตศาสตร์ (Value)' : 'Object Value'}</option>
          <option value="name_value">{isTh ? 'ชื่อและค่า (Name = Value)' : 'Name & Value'}</option>
          <option value="caption_plain">{isTh ? 'ข้อความกำหนดเอง (Plain)' : 'Custom Plain Text'}</option>
          <option value="caption_latex">{isTh ? 'สูตร LaTeX ($a_1$, \\frac{...})' : 'Custom LaTeX'}</option>
          <option value="caption_mixed">{isTh ? 'ไทย/อังกฤษ + LaTeX ($...$)' : 'Mixed Text & LaTeX'}</option>
        </select>
      </div>

      {/* Caption Editor + Template Bar */}
      {isCustomCaption && (
        <div className="space-y-1.5">
          <input
            ref={inputRef}
            type="text"
            data-testid="label-caption-input"
            placeholder={
              mode === 'caption_latex'
                ? '$\\frac{ax+b}{\\sin x}$'
                : mode === 'caption_mixed'
                  ? 'จุดศูนย์กลาง $O=(0,0)$'
                  : 'Caption...'
            }
            value={captionDraft}
            maxLength={300}
            onChange={(e) => setCaptionDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitCaption(captionDraft);
            }}
            className="w-full px-2 py-1.5 text-xs font-mono-math rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />

          {/* Compact Math Insert Toolbar */}
          <div className="flex flex-wrap gap-1" data-testid="label-math-templates">
            {MATH_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                title={tpl.title}
                onClick={() => insertTemplate(tpl.snippet)}
                className="px-1.5 py-0.5 text-[10px] font-mono-math rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          {previewResult && previewResult.ok && (
            <div
              data-testid="label-latex-preview"
              className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: previewResult.html }}
            />
          )}

          {(captionError || (previewResult && !previewResult.ok)) && (
            <div
              data-testid="label-caption-error"
              className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md px-2 py-1"
            >
              {captionError ?? (previewResult && !previewResult.ok ? previewResult.error : '')}
            </div>
          )}

          <button
            type="button"
            data-testid="label-apply-caption-btn"
            onClick={() => commitCaption(captionDraft)}
            className="w-full py-1 rounded-md text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
          >
            {isTh ? 'ใช้ป้ายกำกับนี้' : 'Apply Label'}
          </button>
        </div>
      )}

      {/* Placement Mode: Default / Auto / Manual */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-slate-500">
            {isTh ? 'การจัดวางตำแหน่ง (ลากบนกระดานได้)' : 'Placement (Drag on Board)'}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="label-lock-btn"
              title={isTh ? 'ล็อกตำแหน่งป้ายกำกับ' : 'Lock Label Position'}
              onClick={() =>
                updatePointStyle(obj.id, { labelLocked: !obj.style.labelLocked })
              }
              className={`p-1 rounded border text-[10px] cursor-pointer ${
                obj.style.labelLocked
                  ? 'bg-amber-100 dark:bg-amber-900/50 border-amber-400 text-amber-800 dark:text-amber-300'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
              }`}
            >
              {obj.style.labelLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            </button>
            <button
              type="button"
              data-testid="label-reset-btn"
              title={isTh ? 'รีเซ็ตตำแหน่งป้ายกำกับ' : 'Reset Label Position'}
              onClick={() =>
                updatePointStyle(obj.id, {
                  labelPlacementMode: 'default',
                  labelDirection: undefined,
                  labelOffsetX: 8,
                  labelOffsetY: 10,
                  labelLocked: false,
                })
              }
              className="p-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 text-[10px]">
          {(['default', 'auto', 'manual'] as const).map((pm) => (
            <button
              key={pm}
              type="button"
              data-testid={`label-placement-${pm}`}
              onClick={() => updatePointStyle(obj.id, { labelPlacementMode: pm })}
              className={`py-1 rounded border cursor-pointer ${
                placementMode === pm
                  ? 'bg-indigo-600 text-white border-indigo-600 font-semibold'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
              }`}
            >
              {pm === 'default' ? (isTh ? 'ปกติ' : 'Default') : pm === 'auto' ? (isTh ? 'อัตโนมัติ' : 'Auto') : (isTh ? 'กำหนดเอง' : 'Manual')}
            </button>
          ))}
        </div>

        {/* 8-Direction Selector + Manual Offset X / Y */}
        <div className="flex items-center gap-2">
          <div className="grid grid-cols-3 gap-0.5 shrink-0" data-testid="label-direction-grid">
            {DIR_GRID.map((dir, i) =>
              dir === null ? (
                <div
                  key={i}
                  className="w-6 h-6 flex items-center justify-center text-[10px] text-slate-400"
                >
                  •
                </div>
              ) : (
                <button
                  key={dir}
                  type="button"
                  data-testid={`label-dir-${dir}`}
                  title={dir}
                  onClick={() => {
                    const [ox, oy] = DIRECTION_OFFSETS[dir];
                    updatePointStyle(obj.id, {
                      labelPlacementMode: 'manual',
                      labelDirection: dir,
                      labelOffsetX: ox,
                      labelOffsetY: oy,
                    });
                  }}
                  className={`w-6 h-6 rounded border text-[11px] flex items-center justify-center cursor-pointer ${
                    obj.style.labelDirection === dir
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {DIR_ARROWS[dir]}
                </button>
              )
            )}
          </div>

          <div className="flex-1 grid grid-cols-2 gap-1">
            <label className="block">
              <span className="block text-[9px] text-slate-500">Offset X (px)</span>
              <input
                type="number"
                min={-400}
                max={400}
                data-testid="label-offset-x"
                disabled={Boolean(obj.style.labelLocked)}
                value={Math.round(obj.style.labelOffsetX)}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) {
                    updatePointStyle(obj.id, {
                      labelPlacementMode: 'manual',
                      labelOffsetX: Math.max(-400, Math.min(400, v)),
                    });
                  }
                }}
                className="w-full px-1.5 py-0.5 text-[11px] font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </label>
            <label className="block">
              <span className="block text-[9px] text-slate-500">Offset Y (px)</span>
              <input
                type="number"
                min={-400}
                max={400}
                data-testid="label-offset-y"
                disabled={Boolean(obj.style.labelLocked)}
                value={Math.round(obj.style.labelOffsetY)}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) {
                    updatePointStyle(obj.id, {
                      labelPlacementMode: 'manual',
                      labelOffsetY: Math.max(-400, Math.min(400, v)),
                    });
                  }
                }}
                className="w-full px-1.5 py-0.5 text-[11px] font-mono-math rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </label>
            <label className="col-span-2 block">
              <span className="block text-[9px] text-slate-500">
                {isTh ? 'ขนาดตัวอักษร' : 'Font Size'}: {obj.style.fontSize}px
              </span>
              <input
                type="range"
                min={10}
                max={28}
                data-testid="label-font-size"
                value={obj.style.fontSize}
                onChange={(e) => updatePointStyle(obj.id, { fontSize: Number(e.target.value) })}
                className="w-full accent-indigo-600"
              />
            </label>
          </div>
        </div>

        {/* Label Color swatches */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {COLOR_PALETTE.slice(0, 7).map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => updatePointStyle(obj.id, { labelColor: hex })}
              className={`w-4 h-4 rounded-full border cursor-pointer ${
                obj.style.labelColor === hex ? 'ring-2 ring-indigo-500 border-white' : 'border-slate-300'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
