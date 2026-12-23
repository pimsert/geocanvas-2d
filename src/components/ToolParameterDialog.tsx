import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Compass } from 'lucide-react';
import { useUIStore, type PendingToolParamRequest } from '../stores/uiStore';
import { useDocumentStore } from '../stores/documentStore';
import {
  buildAngleGivenSizeObjects,
  buildDilateObject,
  buildDynamicCircleFromExpression,
  buildRegularPolygonObjects,
  buildRotateObject,
  buildSegmentGivenLengthObjects,
  isAngleMeasurementObject,
  isNumericSourceObject,
  isSegmentLikeObject,
} from '../geometry/constructions/parameterConstructions';
import { MAX_REGULAR_SIDES, MIN_REGULAR_SIDES, type GeoObjectDefinition, type RegularPolygonOrientation } from '../geometry/model/document';

export const ToolParameterDialog: React.FC<{ onResetTool?: () => void }> = ({ onResetTool }) => {
  const req = useUIStore((s) => s.pendingToolParam);
  const setPendingToolParam = useUIStore((s) => s.setPendingToolParam);
  const setPickingCircleRadiusForCenter = useUIStore((s) => s.setPickingCircleRadiusForCenter);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const locale = useUIStore((s) => s.locale);
  const doc = useDocumentStore((s) => s.document);

  if (!req) return null;

  return (
    <ToolParameterDialogInner
      key={`${req.kind}:${JSON.stringify(req)}`}
      req={req}
      doc={doc}
      locale={locale}
      onClose={() => {
        setPendingToolParam(null);
        onResetTool?.();
      }}
      onPickCanvasSegment={(centerId, centerName, stagedPoints) => {
        setPendingToolParam(null);
        setPickingCircleRadiusForCenter({ centerId, centerName, stagedPoints });
      }}
      onCommit={(items, selectId, description) => {
        useDocumentStore.getState().commitBatchCreate(items, description);
        setSelectedId(selectId);
        setPendingToolParam(null);
        onResetTool?.();
      }}
    />
  );
};

interface InnerProps {
  req: PendingToolParamRequest;
  doc: ReturnType<typeof useDocumentStore.getState>['document'];
  locale: 'th' | 'en';
  onClose: () => void;
  onPickCanvasSegment: (
    centerId: string,
    centerName: string,
    stagedPoints: NonNullable<Extract<PendingToolParamRequest, { kind: 'circle_center_radius' }>['stagedPoints']>
  ) => void;
  onCommit: (items: GeoObjectDefinition[], selectId: string, description: string) => void;
}

const ToolParameterDialogInner: React.FC<InnerProps> = ({
  req,
  doc,
  locale,
  onClose,
  onPickCanvasSegment,
  onCommit,
}) => {
  const isTh = locale === 'th';
  const inputRef = useRef<HTMLInputElement>(null);

  const [expr, setExpr] = useState<string>(() => {
    if (req.kind === 'regular_polygon') return String(req.initialSides);
    return req.initialExpr;
  });
  const [unitMode, setUnitMode] = useState<'deg' | 'rad'>('deg');
  const [direction, setDirection] = useState<'ccw' | 'cw'>('ccw');
  const [polyOrient, setPolyOrient] = useState<RegularPolygonOrientation>(
    req.kind === 'regular_polygon' ? req.initialOrientation : 'ccw'
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 10);
    const onWinKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onWinKeyDown, true);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('keydown', onWinKeyDown, true);
    };
  }, [onClose]);

  // Available clickable reference chips from the current document
  const referenceChips = useMemo(() => {
    const objs = Object.values(doc.objects).filter((o) => !o.auxiliary);
    if (req.kind === 'circle_center_radius' || req.kind === 'segment_given_length') {
      return objs
        .filter((o) => isNumericSourceObject(o) || isSegmentLikeObject(doc, o))
        .map((o) => ({
          name: o.name,
          tag: isSegmentLikeObject(doc, o) ? (isTh ? 'ส่วนเส้น' : 'seg') : isTh ? 'ค่า' : 'val',
        }));
    }
    if (req.kind === 'angle_given_size' || req.kind === 'rotate') {
      return objs
        .filter((o) => isAngleMeasurementObject(o) || o.kind === 'numeric_slider' || o.kind === 'numeric_expression')
        .map((o) => ({
          name: o.name,
          tag: isAngleMeasurementObject(o) ? '∠' : isTh ? 'ตัวแปร' : 'var',
        }));
    }
    if (req.kind === 'dilate') {
      return objs
        .filter((o) => isNumericSourceObject(o))
        .map((o) => ({
          name: o.name,
          tag: isTh ? 'ตัวแปร' : 'var',
        }));
    }
    return [];
  }, [doc, req.kind, isTh]);

  const handleApply = (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);

    if (req.kind === 'circle_center_radius') {
      const res = buildDynamicCircleFromExpression({
        centerId: req.centerId,
        rawExpr: expr,
        doc,
        locale,
        stagedPoints: req.stagedPoints,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const numVal = Number(expr);
      if (Number.isFinite(numVal) && numVal > 0) {
        useUIStore.getState().setCircleRadiusInput(numVal);
      }
      onCommit(res.items, res.selectId, res.description);
      return;
    }

    if (req.kind === 'regular_polygon') {
      const sides = Number(expr);
      const res = buildRegularPolygonObjects({
        p1Id: req.p1Id,
        p2Id: req.p2Id,
        sides,
        orientation: polyOrient,
        doc,
        locale,
        stagedPoints: req.stagedPoints,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      useUIStore.getState().setRegularSidesInput(Math.round(sides));
      useUIStore.getState().setRegularOrientationInput(polyOrient);
      onCommit(res.items, res.selectId, res.description);
      return;
    }

    if (req.kind === 'rotate') {
      const res = buildRotateObject({
        targetId: req.targetId,
        centerId: req.centerId,
        rawExpr: expr,
        unitMode,
        direction,
        doc,
        locale,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      useUIStore.getState().setRotateAngleInput(expr.trim());
      onCommit(res.items, res.selectId, res.description);
      return;
    }

    if (req.kind === 'dilate') {
      const res = buildDilateObject({
        targetId: req.targetId,
        centerId: req.centerId,
        rawExpr: expr,
        doc,
        locale,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      useUIStore.getState().setDilateFactorInput(expr.trim());
      onCommit(res.items, res.selectId, res.description);
      return;
    }

    if (req.kind === 'angle_given_size') {
      const res = buildAngleGivenSizeObjects({
        armId: req.armId,
        vertexId: req.vertexId,
        rawExpr: expr,
        unitMode,
        direction,
        doc,
        locale,
        stagedPoints: req.stagedPoints,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onCommit(res.items, res.selectId, res.description);
      return;
    }

    if (req.kind === 'segment_given_length') {
      const res = buildSegmentGivenLengthObjects({
        startId: req.startId,
        rawExpr: expr,
        doc,
        locale,
        stagedPoints: req.stagedPoints,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onCommit(res.items, res.selectId, res.description);
    }
  };

  const title =
    req.kind === 'circle_center_radius'
      ? isTh ? 'วงกลม (กำหนดรัศมี)' : 'Circle with Radius'
      : req.kind === 'segment_given_length'
        ? isTh ? 'ส่วนของเส้นตรงตามความยาว' : 'Segment with Given Length'
        : req.kind === 'regular_polygon'
          ? isTh ? 'รูปหลายเหลี่ยมด้านเท่า' : 'Regular Polygon'
          : req.kind === 'rotate'
            ? isTh ? 'หมุนวัตถุ (Rotate)' : 'Rotate Object'
            : req.kind === 'dilate'
              ? isTh ? 'ย่อ/ขยายวัตถุ (Dilate)' : 'Dilate Object'
              : isTh ? 'สร้างมุมตามขนาด' : 'Angle with Given Size';

  const contextSummary =
    req.kind === 'circle_center_radius'
      ? `${isTh ? 'จุดศูนย์กลาง' : 'Center'}: ${req.centerName}`
      : req.kind === 'segment_given_length'
        ? `${isTh ? 'จุดเริ่มต้น' : 'Start point'}: ${req.startName}`
        : req.kind === 'regular_polygon'
          ? `${isTh ? 'จุดฐาน' : 'Base vertices'}: ${req.p1Name}, ${req.p2Name}`
          : req.kind === 'rotate' || req.kind === 'dilate'
            ? `${req.targetName}  •  ${isTh ? 'จุดศูนย์กลาง' : 'Center'}: ${req.centerName}`
            : `${isTh ? 'จุดแขน' : 'Arm'}: ${req.armName}  •  ${isTh ? 'จุดยอด' : 'Vertex'}: ${req.vertexName}`;

  const inputLabel =
    req.kind === 'circle_center_radius'
      ? isTh ? 'รัศมี (ตัวเลข, ตัวแปร, ส่วนของเส้นตรง หรือนิพจน์ เช่น 3, r, L/2, s1+s2)' : 'Radius (number, variable, segment, or expression e.g. 3, r, L/2)'
      : req.kind === 'segment_given_length'
        ? isTh ? 'ความยาว (ตัวเลข, ตัวแปร, ส่วนของเส้นตรง หรือนิพจน์ เช่น 4, L, L/2, 2*a)' : 'Length (number, variable, segment, or expression e.g. 4, L, L/2)'
        : req.kind === 'regular_polygon'
          ? isTh ? `จำนวนด้าน (${MIN_REGULAR_SIDES}–${MAX_REGULAR_SIDES})` : `Number of sides (${MIN_REGULAR_SIDES}–${MAX_REGULAR_SIDES})`
          : req.kind === 'dilate'
            ? isTh ? 'อัตราส่วนขยาย (เช่น 2, -1.5, k, a/2)' : 'Scale factor (e.g. 2, -1.5, k, a/2)'
            : isTh ? 'ขนาดมุม (เช่น 45°, 90°, 270°, pi/3, ang1, ang1/2)' : 'Angle size (e.g. 45°, 90°, 270°, pi/3, ang1, ang1/2)';

  const insertToken = (tok: string) => {
    setExpr((prev) => {
      const t = prev.trim();
      if (!t || /^[+-]?\d+(?:\.\d+)?°?$/.test(t)) return tok;
      return `${prev}${tok}`;
    });
    setError(null);
    inputRef.current?.focus();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="tool-parameter-dialog"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 backdrop-blur-[1px] p-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <form
        onSubmit={handleApply}
        className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{contextSummary}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isTh ? 'ปิด' : 'Close'}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label
            htmlFor="tool-param-input"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
          >
            {inputLabel}
          </label>
          <input
            id="tool-param-input"
            ref={inputRef}
            data-testid="tool-param-input"
            type={req.kind === 'regular_polygon' ? 'number' : 'text'}
            min={req.kind === 'regular_polygon' ? MIN_REGULAR_SIDES : undefined}
            max={req.kind === 'regular_polygon' ? MAX_REGULAR_SIDES : undefined}
            value={expr}
            onChange={(e) => {
              setExpr(e.target.value);
              setError(null);
            }}
            className="w-full px-3 py-2 text-sm font-mono-math rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          {error && (
            <p
              data-testid="tool-param-error"
              role="alert"
              className="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
            >
              {error}
            </p>
          )}
        </div>

        {(req.kind === 'rotate' || req.kind === 'angle_given_size') && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {isTh ? 'หน่วย:' : 'Unit:'}
              </span>
              {(['deg', 'rad'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  data-testid={`tool-param-unit-${u}`}
                  onClick={() => setUnitMode(u)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                    unitMode === u
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {u === 'deg' ? (isTh ? 'องศา (°)' : 'Deg (°)') : isTh ? 'เรเดียน' : 'Rad'}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="tool-param-dir-ccw"
                onClick={() => setDirection('ccw')}
                className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                  direction === 'ccw'
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {isTh ? 'ทวนเข็ม ↺' : 'CCW ↺'}
              </button>
              <button
                type="button"
                data-testid="tool-param-dir-cw"
                onClick={() => setDirection('cw')}
                className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                  direction === 'cw'
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {isTh ? 'ตามเข็ม ↻' : 'CW ↻'}
              </button>
            </div>
          </div>
        )}

        {req.kind === 'regular_polygon' && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {isTh ? 'ทิศทาง:' : 'Orientation:'}
            </span>
            {(['ccw', 'cw'] as const).map((o) => (
              <button
                key={o}
                type="button"
                data-testid={`tool-param-orient-${o}`}
                onClick={() => setPolyOrient(o)}
                className={`px-2.5 py-0.5 rounded text-[11px] font-medium border ${
                  polyOrient === o
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {o === 'ccw' ? (isTh ? 'ทวนเข็ม (CCW)' : 'CCW') : isTh ? 'ตามเข็ม (CW)' : 'CW'}
              </button>
            ))}
          </div>
        )}

        {referenceChips.length > 0 && (
          <div>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
              {isTh ? 'ตัวแปร / วัตถุอ้างอิงที่ใช้งานได้:' : 'Available variables & references:'}
            </span>
            <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
              {referenceChips.slice(0, 16).map((chip) => (
                <button
                  key={chip.name}
                  type="button"
                  data-testid={`tool-param-chip-${chip.name}`}
                  onClick={() => insertToken(chip.name)}
                  className="px-2 py-0.5 rounded-full text-[11px] font-mono-math bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-sky-50 dark:hover:bg-sky-900/40 hover:border-sky-400"
                >
                  {chip.name}
                  <span className="ml-1 text-[10px] text-slate-400">{chip.tag}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {req.kind === 'circle_center_radius' && (
          <button
            type="button"
            data-testid="tool-param-pick-segment"
            onClick={() => onPickCanvasSegment(req.centerId, req.centerName, req.stagedPoints)}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-dashed border-sky-400 dark:border-sky-600 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40"
          >
            <Compass className="w-3.5 h-3.5" />
            {isTh ? 'คลิกเลือกส่วนของเส้นตรงหรือด้านรูปหลายเหลี่ยมบนกระดาน' : 'Pick a segment or polygon edge on canvas'}
          </button>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            data-testid="tool-param-cancel"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {isTh ? 'ยกเลิก' : 'Cancel'}
          </button>
          <button
            type="submit"
            data-testid="tool-param-apply"
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700"
          >
            {isTh ? 'ตกลง' : 'Apply'}
          </button>
        </div>
      </form>
    </div>
  );
};
