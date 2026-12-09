import {
  ArrowUpRight,
  Circle,
  CircleDot,
  Compass,
  Disc,
  Dot,
  Hexagon,
  Minus,
  MousePointer2,
  MoveUpRight,
  Pentagon,
  Plus,
  Slash,
  Target,
  Triangle,
  Type,
} from 'lucide-react';
import {
  MAX_REGULAR_SIDES,
  MIN_REGULAR_SIDES,
} from '../geometry/model/document';
import { MESSAGES } from '../i18n/messages';
import { useUIStore, type ActiveTool } from '../stores/uiStore';

interface ToolDescriptor {
  id: string;
  activeTool?: ActiveTool;
  available: boolean;
  labelKey: keyof (typeof MESSAGES)['en']['tools'];
  futureNoteKey?: 'comingPhase3' | 'comingPhase4';
  icon: typeof MousePointer2;
}

const TOOLS: ToolDescriptor[] = [
  { id: 'select', activeTool: 'select', available: true, labelKey: 'select', icon: MousePointer2 },
  { id: 'point', activeTool: 'point', available: true, labelKey: 'point', icon: Dot },
  { id: 'point_on_object', activeTool: 'point_on_object', available: true, labelKey: 'point_on_object', icon: Target },
  { id: 'line', activeTool: 'line', available: true, labelKey: 'line', icon: Slash },
  { id: 'segment', activeTool: 'segment', available: true, labelKey: 'segment', icon: Minus },
  { id: 'ray', activeTool: 'ray', available: true, labelKey: 'ray', icon: MoveUpRight },
  { id: 'vector', activeTool: 'vector', available: true, labelKey: 'vector', icon: ArrowUpRight },
  { id: 'circle_center_point', activeTool: 'circle_center_point', available: true, labelKey: 'circle_center_point', icon: Circle },
  { id: 'circle_center_radius', activeTool: 'circle_center_radius', available: true, labelKey: 'circle_center_radius', icon: CircleDot },
  { id: 'circle_three_points', activeTool: 'circle_three_points', available: true, labelKey: 'circle_three_points', icon: Disc },
  { id: 'triangle', activeTool: 'triangle', available: true, labelKey: 'triangle', icon: Triangle },
  { id: 'polygon', activeTool: 'polygon', available: true, labelKey: 'polygon', icon: Pentagon },
  { id: 'regular_polygon', activeTool: 'regular_polygon', available: true, labelKey: 'regular_polygon', icon: Hexagon },
  { id: 'text', activeTool: 'text', available: true, labelKey: 'text', icon: Type },
  { id: 'perpendicular', available: false, labelKey: 'perpendicular', futureNoteKey: 'comingPhase3', icon: Plus },
  { id: 'angle', available: false, labelKey: 'angle', futureNoteKey: 'comingPhase4', icon: Compass },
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

  const t = MESSAGES[locale];

  return (
    <div className="bg-slate-50/90 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 shrink-0 z-20">
      <nav
        aria-label="Geometry tools"
        className="h-11 px-3 flex items-center gap-1 overflow-x-auto no-scrollbar"
        data-testid="geometry-toolbar"
      >
        {TOOLS.map((tool) => {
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
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap border transition ${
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
      </nav>

      {/* Contextual Parameter Strip for tools that require numeric/text inputs */}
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
          className="px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-2 text-xs bg-white/80 dark:bg-slate-900"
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
        </div>
      )}
    </div>
  );
}
