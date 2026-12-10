import {
  Circle,
  Compass,
  Dot,
  Minus,
  MousePointer2,
  Pentagon,
  Plus,
  Slash,
} from 'lucide-react';
import { MESSAGES } from '../i18n/messages';
import { useUIStore, type ActiveTool } from '../stores/uiStore';

interface ToolDescriptor {
  id: string;
  activeTool?: ActiveTool;
  available: boolean;
  labelKey: keyof (typeof MESSAGES)['en']['tools'];
  futureNoteKey?: 'comingPhase2' | 'comingPhase3' | 'comingPhase4';
  icon: typeof MousePointer2;
}

const TOOLS: ToolDescriptor[] = [
  { id: 'select', activeTool: 'select', available: true, labelKey: 'select', icon: MousePointer2 },
  { id: 'point', activeTool: 'point', available: true, labelKey: 'point', icon: Dot },
  { id: 'segment', available: false, labelKey: 'segment', futureNoteKey: 'comingPhase2', icon: Minus },
  { id: 'line', available: false, labelKey: 'line', futureNoteKey: 'comingPhase2', icon: Slash },
  { id: 'circle', available: false, labelKey: 'circle', futureNoteKey: 'comingPhase2', icon: Circle },
  { id: 'polygon', available: false, labelKey: 'polygon', futureNoteKey: 'comingPhase2', icon: Pentagon },
  { id: 'perpendicular', available: false, labelKey: 'perpendicular', futureNoteKey: 'comingPhase3', icon: Plus },
  { id: 'angle', available: false, labelKey: 'angle', futureNoteKey: 'comingPhase4', icon: Compass },
];

export function Toolbar() {
  const activeTool = useUIStore((s) => s.activeTool);
  const setActiveTool = useUIStore((s) => s.setActiveTool);
  const locale = useUIStore((s) => s.locale);
  const t = MESSAGES[locale];

  return (
    <nav
      aria-label="Geometry tools"
      className="h-11 bg-slate-50/90 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 px-3 flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0 z-20"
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
  );
}
