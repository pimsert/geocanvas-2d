import { useState } from 'react';
import {
  ArrowUpRight,
  Circle,
  CircleDot,
  Compass,
  Crosshair,
  Disc,
  Dot,
  Equal,
  FlipHorizontal2,
  GitCommitHorizontal,
  Hexagon,
  Maximize2,
  Minus,
  MousePointer2,
  Move,
  MoveUpRight,
  Pentagon,
  Plus,
  RotateCw,
  Ruler,
  Slash,
  SlidersHorizontal,
  Spline,
  Split,
  Square,
  Target,
  TrendingUp,
  Triangle,
  Type,
  X,
} from 'lucide-react';
import {
  MAX_REGULAR_SIDES,
  MIN_REGULAR_SIDES,
} from '../geometry/model/document';
import { MESSAGES } from '../i18n/messages';
import { parseAndCompileCommand } from '../mathematics/commandRegistry';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore, type ActiveTool } from '../stores/uiStore';

interface ToolDescriptor {
  id: string;
  activeTool?: ActiveTool;
  available: boolean;
  labelKey: keyof (typeof MESSAGES)['en']['tools'];
  futureNoteKey?: 'comingPhase5';
  icon: typeof MousePointer2;
}

interface ToolGroup {
  groupId: string;
  tools: ToolDescriptor[];
}

const TOOL_GROUPS: ToolGroup[] = [
  {
    groupId: 'points',
    tools: [
      { id: 'select', activeTool: 'select', available: true, labelKey: 'select', icon: MousePointer2 },
      { id: 'point', activeTool: 'point', available: true, labelKey: 'point', icon: Dot },
      { id: 'point_on_object', activeTool: 'point_on_object', available: true, labelKey: 'point_on_object', icon: Target },
      { id: 'intersect', activeTool: 'intersect', available: true, labelKey: 'intersect', icon: X },
      { id: 'midpoint', activeTool: 'midpoint', available: true, labelKey: 'midpoint', icon: GitCommitHorizontal },
      { id: 'projection', activeTool: 'projection', available: true, labelKey: 'projection', icon: Crosshair },
    ],
  },
  {
    groupId: 'lines',
    tools: [
      { id: 'line', activeTool: 'line', available: true, labelKey: 'line', icon: Slash },
      { id: 'segment', activeTool: 'segment', available: true, labelKey: 'segment', icon: Minus },
      { id: 'ray', activeTool: 'ray', available: true, labelKey: 'ray', icon: MoveUpRight },
      { id: 'vector', activeTool: 'vector', available: true, labelKey: 'vector', icon: ArrowUpRight },
    ],
  },
  {
    groupId: 'constructions',
    tools: [
      { id: 'perpendicular', activeTool: 'perpendicular', available: true, labelKey: 'perpendicular', icon: Plus },
      { id: 'parallel', activeTool: 'parallel', available: true, labelKey: 'parallel', icon: Equal },
      { id: 'perpendicular_bisector', activeTool: 'perpendicular_bisector', available: true, labelKey: 'perpendicular_bisector', icon: Split },
      { id: 'angle_bisector_internal', activeTool: 'angle_bisector_internal', available: true, labelKey: 'angle_bisector_internal', icon: Compass },
      { id: 'angle_bisector_external', activeTool: 'angle_bisector_external', available: true, labelKey: 'angle_bisector_external', icon: Compass },
    ],
  },
  {
    groupId: 'circles',
    tools: [
      { id: 'circle_center_point', activeTool: 'circle_center_point', available: true, labelKey: 'circle_center_point', icon: Circle },
      { id: 'circle_center_radius', activeTool: 'circle_center_radius', available: true, labelKey: 'circle_center_radius', icon: CircleDot },
      { id: 'circle_three_points', activeTool: 'circle_three_points', available: true, labelKey: 'circle_three_points', icon: Disc },
      { id: 'tangent', activeTool: 'tangent', available: true, labelKey: 'tangent', icon: Slash },
    ],
  },
  {
    groupId: 'polygons',
    tools: [
      { id: 'triangle', activeTool: 'triangle', available: true, labelKey: 'triangle', icon: Triangle },
      { id: 'polygon', activeTool: 'polygon', available: true, labelKey: 'polygon', icon: Pentagon },
      { id: 'regular_polygon', activeTool: 'regular_polygon', available: true, labelKey: 'regular_polygon', icon: Hexagon },
    ],
  },
  {
    groupId: 'centers',
    tools: [
      { id: 'centroid', activeTool: 'centroid', available: true, labelKey: 'centroid', icon: Target },
      { id: 'circumcenter', activeTool: 'circumcenter', available: true, labelKey: 'circumcenter', icon: CircleDot },
      { id: 'incenter', activeTool: 'incenter', available: true, labelKey: 'incenter', icon: Disc },
      { id: 'orthocenter', activeTool: 'orthocenter', available: true, labelKey: 'orthocenter', icon: Crosshair },
      { id: 'circumcircle', activeTool: 'circumcircle', available: true, labelKey: 'circumcircle', icon: Circle },
      { id: 'incircle', activeTool: 'incircle', available: true, labelKey: 'incircle', icon: Circle },
    ],
  },
  {
    groupId: 'measure',
    tools: [
      { id: 'distance', activeTool: 'distance', available: true, labelKey: 'distance', icon: Ruler },
      { id: 'angle', activeTool: 'angle', available: true, labelKey: 'angle', icon: Compass },
      { id: 'area', activeTool: 'area', available: true, labelKey: 'area', icon: Square },
      { id: 'slope', activeTool: 'slope', available: true, labelKey: 'slope', icon: TrendingUp },
    ],
  },
  {
    groupId: 'transform',
    tools: [
      { id: 'translate', activeTool: 'translate', available: true, labelKey: 'translate', icon: Move },
      { id: 'reflect_line', activeTool: 'reflect_line', available: true, labelKey: 'reflect_line', icon: FlipHorizontal2 },
      { id: 'reflect_point', activeTool: 'reflect_point', available: true, labelKey: 'reflect_point', icon: Target },
      { id: 'rotate', activeTool: 'rotate', available: true, labelKey: 'rotate', icon: RotateCw },
      { id: 'dilate', activeTool: 'dilate', available: true, labelKey: 'dilate', icon: Maximize2 },
    ],
  },
  {
    groupId: 'algebra_conics',
    tools: [
      { id: 'slider', activeTool: 'slider', available: true, labelKey: 'slider', icon: SlidersHorizontal },
      { id: 'parabola', activeTool: 'parabola', available: true, labelKey: 'parabola', icon: Spline },
      { id: 'ellipse', activeTool: 'ellipse', available: true, labelKey: 'ellipse', icon: Circle },
      { id: 'hyperbola', activeTool: 'hyperbola', available: true, labelKey: 'hyperbola', icon: Spline },
      { id: 'general_conic', activeTool: 'general_conic', available: true, labelKey: 'general_conic', icon: Spline },
      { id: 'polar_curve', activeTool: 'polar_curve', available: true, labelKey: 'polar_curve', icon: Compass },
      { id: 'implicit_curve', activeTool: 'implicit_curve', available: true, labelKey: 'implicit_curve', icon: Spline },
      { id: 'inequality_region', activeTool: 'inequality_region', available: true, labelKey: 'inequality_region', icon: Square },
      { id: 'right_angle_marker', activeTool: 'right_angle_marker', available: true, labelKey: 'right_angle_marker', icon: Square },
      { id: 'equal_length_marker', activeTool: 'equal_length_marker', available: true, labelKey: 'equal_length_marker', icon: Equal },
      { id: 'equal_angle_marker', activeTool: 'equal_angle_marker', available: true, labelKey: 'equal_angle_marker', icon: Compass },
      { id: 'parallel_marker', activeTool: 'parallel_marker', available: true, labelKey: 'parallel_marker', icon: MoveUpRight },
      { id: 'text', activeTool: 'text', available: true, labelKey: 'text', icon: Type },
    ],
  },
];

export function Toolbar() {
  const activeTool = useUIStore((s) => s.activeTool);
  const setActiveTool = useUIStore((s) => s.setActiveTool);
  const locale = useUIStore((s) => s.locale);

  const circleRadiusInput = useUIStore((s) => s.circleRadiusInput);
  const setCircleRadiusInput = useUIStore((s) => s.setCircleRadiusInput);
  const regularSidesInput = useUIStore((s) => s.regularSidesInput);
  const setRegularSidesInput = useUIStore((s) => s.setRegularSidesInput);
  const regularOrientationInput = useUIStore((s) => s.regularOrientationInput);
  const setRegularOrientationInput = useUIStore((s) => s.setRegularOrientationInput);
  const textInput = useUIStore((s) => s.textInput);
  const setTextInput = useUIStore((s) => s.setTextInput);
  const textContentTypeInput = useUIStore((s) => s.textContentTypeInput);
  const setTextContentTypeInput = useUIStore((s) => s.setTextContentTypeInput);
  const markerCountInput = useUIStore((s) => s.markerCountInput);
  const setMarkerCountInput = useUIStore((s) => s.setMarkerCountInput);
  const rotateAngleInput = useUIStore((s) => s.rotateAngleInput);
  const setRotateAngleInput = useUIStore((s) => s.setRotateAngleInput);
  const dilateFactorInput = useUIStore((s) => s.dilateFactorInput);
  const setDilateFactorInput = useUIStore((s) => s.setDilateFactorInput);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const setInspectorOpen = useUIStore((s) => s.setInspectorOpen);

  const [conicEqInput, setConicEqInput] = useState('5*x^2 + 6*x*y + 5*y^2 = 8');
  const [conicError, setConicError] = useState<string | null>(null);
  const [polarVariantInput, setPolarVariantInput] = useState<'explicit' | 'r_squared'>('explicit');
  const [polarExprInput, setPolarExprInput] = useState('2*cos(5*theta)');
  const [polarError, setPolarError] = useState<string | null>(null);
  const [implicitEqInput, setImplicitEqInput] = useState('x^3 + y^3 = 3*x*y');
  const [implicitError, setImplicitError] = useState<string | null>(null);
  const [ineqInput, setIneqInput] = useState('x^2 + y^2 <= 4');
  const [ineqError, setIneqError] = useState<string | null>(null);

  const handleCreateInequalityRegion = () => {
    const doc = useDocumentStore.getState().document;
    const res = parseAndCompileCommand(`Inequality("${ineqInput.trim()}")`, doc);
    if (!res.ok) {
      setIneqError(res.error);
      return;
    }
    setIneqError(null);
    if (res.created && res.created.length > 0) {
      useDocumentStore.getState().commitBatchCreate(res.created, 'Create inequality region');
      if (res.selectId) {
        setSelectedId(res.selectId);
        setInspectorOpen(true);
      }
      setActiveTool('select');
    }
  };

  const handleCreateImplicitCurve = () => {
    const doc = useDocumentStore.getState().document;
    const res = parseAndCompileCommand(`Implicit("${implicitEqInput.trim()}")`, doc);
    if (!res.ok) {
      setImplicitError(res.error);
      return;
    }
    setImplicitError(null);
    if (res.created && res.created.length > 0) {
      useDocumentStore.getState().commitBatchCreate(res.created, 'Create implicit curve');
      if (res.selectId) {
        setSelectedId(res.selectId);
        setInspectorOpen(true);
      }
      setActiveTool('select');
    }
  };

  const handleCreatePolarCurve = () => {
    const doc = useDocumentStore.getState().document;
    const cmdName = polarVariantInput === 'r_squared' ? 'PolarSquared' : 'Polar';
    const res = parseAndCompileCommand(`${cmdName}("${polarExprInput.trim()}")`, doc);
    if (!res.ok) {
      setPolarError(res.error);
      return;
    }
    setPolarError(null);
    if (res.created && res.created.length > 0) {
      useDocumentStore.getState().commitBatchCreate(res.created, 'Create polar curve');
      if (res.selectId) {
        setSelectedId(res.selectId);
        setInspectorOpen(true);
      }
      setActiveTool('select');
    }
  };

  const handleCreateGeneralConic = () => {
    const doc = useDocumentStore.getState().document;
    const res = parseAndCompileCommand(`Conic("${conicEqInput.trim()}")`, doc);
    if (!res.ok) {
      setConicError(res.error);
      return;
    }
    setConicError(null);
    if (res.created && res.created.length > 0) {
      useDocumentStore.getState().commitBatchCreate(res.created, 'Create general conic');
      if (res.selectId) {
        setSelectedId(res.selectId);
        setInspectorOpen(true);
      }
      setActiveTool('select');
    }
  };

  const t = MESSAGES[locale];

  return (
    <div className="bg-slate-50/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 shrink-0 z-20">
      {/* Grouped flex-wrap toolbar eliminates horizontal clipping while keeping 1-click access */}
      <nav
        aria-label="Geometry tools"
        className="px-2.5 py-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 max-h-24 overflow-y-auto"
        data-testid="geometry-toolbar"
      >
        {TOOL_GROUPS.map((group, gIdx) => (
          <div key={group.groupId} className="flex items-center gap-1">
            {gIdx > 0 && (
              <div className="hidden sm:block w-px h-5 bg-slate-200 dark:bg-slate-700 mr-1" />
            )}
            {group.tools.map((tool) => {
              const Icon = tool.icon;
              const label = t.tools[tool.labelKey];
              const isSelected = tool.available && tool.activeTool === activeTool;
              const tooltip = tool.available
                ? label
                : `${label} (${tool.futureNoteKey ? t.tools[tool.futureNoteKey] : ''})`;

              return (
                <button
                  key={tool.id}
                  type="button"
                  disabled={!tool.available}
                  aria-pressed={tool.available ? isSelected : undefined}
                  aria-disabled={!tool.available}
                  title={tooltip}
                  data-testid={`tool-${tool.id}`}
                  onClick={() => {
                    if (tool.available && tool.activeTool) {
                      setActiveTool(tool.activeTool);
                    }
                  }}
                  className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-[11px] font-medium whitespace-nowrap border transition ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs cursor-pointer'
                      : tool.available
                        ? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer'
                        : 'bg-transparent text-slate-400 dark:text-slate-600 border-transparent opacity-60 cursor-not-allowed'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {activeTool === 'circle_center_radius' && (
        <div
          data-testid="tool-params-radius"
          className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-2 text-xs bg-white/80 dark:bg-slate-900"
        >
          <label htmlFor="param-radius-input" className="font-medium text-slate-600 dark:text-slate-300">
            {t.tools.radiusLabel}:
          </label>
          <input
            id="param-radius-input"
            data-testid="param-radius-input"
            type="number"
            min={0.1}
            max={10000}
            step={0.5}
            value={circleRadiusInput}
            onChange={(e) => setCircleRadiusInput(Number(e.target.value))}
            className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-math text-xs"
          />
        </div>
      )}

      {activeTool === 'regular_polygon' && (
        <div
          data-testid="tool-params-regular"
          className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-3 text-xs bg-white/80 dark:bg-slate-900 flex-wrap"
        >
          <div className="flex items-center gap-1.5">
            <label htmlFor="param-sides-input" className="font-medium text-slate-600 dark:text-slate-300">
              {t.tools.sidesLabel} ({MIN_REGULAR_SIDES}–{MAX_REGULAR_SIDES}):
            </label>
            <input
              id="param-sides-input"
              data-testid="param-sides-input"
              type="number"
              min={MIN_REGULAR_SIDES}
              max={MAX_REGULAR_SIDES}
              step={1}
              value={regularSidesInput}
              onChange={(e) => {
                const n = Math.max(
                  MIN_REGULAR_SIDES,
                  Math.min(MAX_REGULAR_SIDES, Math.round(Number(e.target.value) || 3))
                );
                setRegularSidesInput(n);
              }}
              className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-math text-xs"
            />
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="param-orient-ccw"
              onClick={() => setRegularOrientationInput('ccw')}
              className={`px-2 py-1 rounded border text-xs cursor-pointer ${
                regularOrientationInput === 'ccw'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
              }`}
            >
              {t.tools.ccw}
            </button>
            <button
              type="button"
              data-testid="param-orient-cw"
              onClick={() => setRegularOrientationInput('cw')}
              className={`px-2 py-1 rounded border text-xs cursor-pointer ${
                regularOrientationInput === 'cw'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
              }`}
            >
              {t.tools.cw}
            </button>
          </div>
        </div>
      )}

      {activeTool === 'text' && (
        <div
          data-testid="tool-params-text"
          className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs bg-white/80 dark:bg-slate-900"
        >
          <label htmlFor="param-text-input" className="font-medium text-slate-600 dark:text-slate-300">
            {t.tools.textLabel}:
          </label>
          <input
            id="param-text-input"
            data-testid="param-text-input"
            type="text"
            maxLength={500}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            className="w-64 max-w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          />
          <select
            data-testid="param-text-type"
            value={textContentTypeInput}
            onChange={(e) => setTextContentTypeInput(e.target.value as 'plain' | 'latex' | 'mixed')}
            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          >
            <option value="mixed">Mixed (Thai + $LaTeX$)</option>
            <option value="latex">Pure LaTeX</option>
            <option value="plain">Plain Text</option>
          </select>
        </div>
      )}

      {(activeTool === 'equal_length_marker' ||
        activeTool === 'equal_angle_marker' ||
        activeTool === 'parallel_marker') && (
        <div
          data-testid="tool-params-marker"
          className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-2 text-xs bg-white/80 dark:bg-slate-900"
        >
          <span className="font-medium text-slate-600 dark:text-slate-300">
            {locale === 'th' ? 'จำนวนขีด/โค้ง:' : 'Marker Count:'}
          </span>
          {([1, 2, ...(activeTool === 'parallel_marker' ? [] : [3])] as Array<1 | 2 | 3>).map((n) => (
            <button
              key={n}
              type="button"
              data-testid={`param-marker-count-${n}`}
              onClick={() => setMarkerCountInput(n)}
              className={`px-2 py-0.5 rounded border text-xs cursor-pointer ${
                markerCountInput === n
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      )}

      {activeTool === 'rotate' && (
        <div
          data-testid="tool-params-rotate"
          className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-2 text-xs bg-white/80 dark:bg-slate-900"
        >
          <label htmlFor="param-rotate-input" className="font-medium text-slate-600 dark:text-slate-300">
            {t.tools.rotateAngleLabel}:
          </label>
          <input
            id="param-rotate-input"
            data-testid="param-rotate-input"
            type="text"
            maxLength={100}
            value={rotateAngleInput}
            onChange={(e) => setRotateAngleInput(e.target.value)}
            className="w-36 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-math text-xs"
          />
        </div>
      )}

      {activeTool === 'dilate' && (
        <div
          data-testid="tool-params-dilate"
          className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-2 text-xs bg-white/80 dark:bg-slate-900"
        >
          <label htmlFor="param-dilate-input" className="font-medium text-slate-600 dark:text-slate-300">
            {t.tools.dilateFactorLabel}:
          </label>
          <input
            id="param-dilate-input"
            data-testid="param-dilate-input"
            type="text"
            maxLength={100}
            value={dilateFactorInput}
            onChange={(e) => setDilateFactorInput(e.target.value)}
            className="w-36 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-math text-xs"
          />
        </div>
      )}

      {activeTool === 'general_conic' && (
        <div
          data-testid="tool-params-general-conic"
          className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs bg-white/80 dark:bg-slate-900"
        >
          <label htmlFor="param-conic-eq-input" className="font-medium text-slate-600 dark:text-slate-300">
            {locale === 'th' ? 'สมการภาคตัดกรวย:' : 'Conic Equation:'}
          </label>
          <input
            id="param-conic-eq-input"
            data-testid="param-conic-eq-input"
            type="text"
            maxLength={240}
            value={conicEqInput}
            onChange={(e) => {
              setConicEqInput(e.target.value);
              if (conicError) setConicError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateGeneralConic();
            }}
            className="w-64 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-math text-xs"
          />
          <button
            type="button"
            data-testid="param-conic-create-btn"
            onClick={handleCreateGeneralConic}
            className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs cursor-pointer"
          >
            {locale === 'th' ? 'สร้างภาคตัดกรวย' : 'Create Conic'}
          </button>
          {conicError && (
            <span data-testid="param-conic-error" className="text-rose-600 dark:text-rose-400 text-[11px] font-medium">
              {conicError}
            </span>
          )}
        </div>
      )}

      {activeTool === 'polar_curve' && (
        <div
          data-testid="tool-params-polar"
          className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs bg-white/80 dark:bg-slate-900"
        >
          <select
            data-testid="param-polar-variant"
            value={polarVariantInput}
            onChange={(e) => setPolarVariantInput(e.target.value as 'explicit' | 'r_squared')}
            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-math text-xs"
          >
            <option value="explicit">r =</option>
            <option value="r_squared">r² =</option>
          </select>
          <input
            id="param-polar-expr-input"
            data-testid="param-polar-expr-input"
            type="text"
            maxLength={240}
            value={polarExprInput}
            onChange={(e) => {
              setPolarExprInput(e.target.value);
              if (polarError) setPolarError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreatePolarCurve();
            }}
            className="w-56 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-math text-xs"
          />
          <button
            type="button"
            data-testid="param-polar-create-btn"
            onClick={handleCreatePolarCurve}
            className="px-2.5 py-1 rounded bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs cursor-pointer"
          >
            {locale === 'th' ? 'สร้างกราฟเชิงขั้ว' : 'Create Polar'}
          </button>
          {polarError && (
            <span data-testid="param-polar-error" className="text-rose-600 dark:text-rose-400 text-[11px] font-medium">
              {polarError}
            </span>
          )}
        </div>
      )}

      {activeTool === 'implicit_curve' && (
        <div
          data-testid="tool-params-implicit"
          className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs bg-white/80 dark:bg-slate-900"
        >
          <label htmlFor="param-implicit-eq-input" className="font-medium text-slate-600 dark:text-slate-300">
            {locale === 'th' ? 'สมการโดยนัย:' : 'Implicit Equation:'}
          </label>
          <input
            id="param-implicit-eq-input"
            data-testid="param-implicit-eq-input"
            type="text"
            maxLength={240}
            value={implicitEqInput}
            onChange={(e) => {
              setImplicitEqInput(e.target.value);
              if (implicitError) setImplicitError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateImplicitCurve();
            }}
            className="w-64 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-math text-xs"
          />
          <button
            type="button"
            data-testid="param-implicit-create-btn"
            onClick={handleCreateImplicitCurve}
            className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs cursor-pointer"
          >
            {locale === 'th' ? 'สร้างกราฟโดยนัย' : 'Create Implicit'}
          </button>
          {implicitError && (
            <span data-testid="param-implicit-error" className="text-rose-600 dark:text-rose-400 text-[11px] font-medium">
              {implicitError}
            </span>
          )}
        </div>
      )}

      {activeTool === 'inequality_region' && (
        <div
          data-testid="tool-params-inequality"
          className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs bg-white/80 dark:bg-slate-900"
        >
          <label htmlFor="param-ineq-input" className="font-medium text-slate-600 dark:text-slate-300">
            {locale === 'th' ? 'อสมการ / อาณาบริเวณ:' : 'Inequality / Region:'}
          </label>
          <input
            id="param-ineq-input"
            data-testid="param-ineq-input"
            type="text"
            maxLength={240}
            value={ineqInput}
            onChange={(e) => {
              setIneqInput(e.target.value);
              if (ineqError) setIneqError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateInequalityRegion();
            }}
            className="w-64 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-math text-xs"
          />
          <button
            type="button"
            data-testid="param-ineq-create-btn"
            onClick={handleCreateInequalityRegion}
            className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs cursor-pointer"
          >
            {locale === 'th' ? 'สร้างอาณาบริเวณ' : 'Create Region'}
          </button>
          {ineqError && (
            <span data-testid="param-ineq-error" className="text-rose-600 dark:text-rose-400 text-[11px] font-medium">
              {ineqError}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
