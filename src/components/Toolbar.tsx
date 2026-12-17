import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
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
  Search,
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
  labelTh: string;
  labelEn: string;
  standalone?: boolean;
  tools: ToolDescriptor[];
}

const TOOL_GROUPS: ToolGroup[] = [
  {
    groupId: 'select',
    labelTh: 'เลือก/ลาก',
    labelEn: 'Select',
    standalone: true,
    tools: [
      { id: 'select', activeTool: 'select', available: true, labelKey: 'select', icon: MousePointer2 },
    ],
  },
  {
    groupId: 'points',
    labelTh: 'จุด',
    labelEn: 'Points',
    tools: [
      { id: 'point', activeTool: 'point', available: true, labelKey: 'point', icon: Dot },
      { id: 'point_on_object', activeTool: 'point_on_object', available: true, labelKey: 'point_on_object', icon: Target },
      { id: 'intersect', activeTool: 'intersect', available: true, labelKey: 'intersect', icon: X },
      { id: 'midpoint', activeTool: 'midpoint', available: true, labelKey: 'midpoint', icon: GitCommitHorizontal },
      { id: 'projection', activeTool: 'projection', available: true, labelKey: 'projection', icon: Crosshair },
    ],
  },
  {
    groupId: 'lines',
    labelTh: 'เส้น',
    labelEn: 'Lines',
    tools: [
      { id: 'line', activeTool: 'line', available: true, labelKey: 'line', icon: Slash },
      { id: 'segment', activeTool: 'segment', available: true, labelKey: 'segment', icon: Minus },
      { id: 'ray', activeTool: 'ray', available: true, labelKey: 'ray', icon: MoveUpRight },
      { id: 'vector', activeTool: 'vector', available: true, labelKey: 'vector', icon: ArrowUpRight },
    ],
  },
  {
    groupId: 'constructions',
    labelTh: 'สร้างเส้น',
    labelEn: 'Construct',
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
    labelTh: 'วงกลม',
    labelEn: 'Circles',
    tools: [
      { id: 'circle_center_point', activeTool: 'circle_center_point', available: true, labelKey: 'circle_center_point', icon: Circle },
      { id: 'circle_center_radius', activeTool: 'circle_center_radius', available: true, labelKey: 'circle_center_radius', icon: CircleDot },
      { id: 'circle_three_points', activeTool: 'circle_three_points', available: true, labelKey: 'circle_three_points', icon: Disc },
      { id: 'tangent', activeTool: 'tangent', available: true, labelKey: 'tangent', icon: Slash },
    ],
  },
  {
    groupId: 'polygons',
    labelTh: 'หลายเหลี่ยม',
    labelEn: 'Polygons',
    tools: [
      { id: 'triangle', activeTool: 'triangle', available: true, labelKey: 'triangle', icon: Triangle },
      { id: 'polygon', activeTool: 'polygon', available: true, labelKey: 'polygon', icon: Pentagon },
      { id: 'regular_polygon', activeTool: 'regular_polygon', available: true, labelKey: 'regular_polygon', icon: Hexagon },
    ],
  },
  {
    groupId: 'centers',
    labelTh: 'ศูนย์กลาง',
    labelEn: 'Centers',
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
    groupId: 'conics',
    labelTh: 'ภาคตัดกรวย',
    labelEn: 'Conics',
    tools: [
      { id: 'conic_five_points', activeTool: 'conic_five_points', available: true, labelKey: 'conic_five_points', icon: Spline },
      { id: 'parabola_four_points', activeTool: 'parabola_four_points', available: true, labelKey: 'parabola_four_points', icon: Spline },
      { id: 'general_conic', activeTool: 'general_conic', available: true, labelKey: 'general_conic', icon: Spline },
      { id: 'parabola', activeTool: 'parabola', available: true, labelKey: 'parabola', icon: Spline },
      { id: 'ellipse', activeTool: 'ellipse', available: true, labelKey: 'ellipse', icon: Circle },
      { id: 'hyperbola', activeTool: 'hyperbola', available: true, labelKey: 'hyperbola', icon: Spline },
    ],
  },
  {
    groupId: 'graphs',
    labelTh: 'กราฟ/อสมการ',
    labelEn: 'Graphs',
    tools: [
      { id: 'polar_curve', activeTool: 'polar_curve', available: true, labelKey: 'polar_curve', icon: Compass },
      { id: 'implicit_curve', activeTool: 'implicit_curve', available: true, labelKey: 'implicit_curve', icon: Spline },
      { id: 'inequality_region', activeTool: 'inequality_region', available: true, labelKey: 'inequality_region', icon: Square },
      { id: 'slider', activeTool: 'slider', available: true, labelKey: 'slider', icon: SlidersHorizontal },
    ],
  },
  {
    groupId: 'transform',
    labelTh: 'การแปลง',
    labelEn: 'Transform',
    tools: [
      { id: 'translate', activeTool: 'translate', available: true, labelKey: 'translate', icon: Move },
      { id: 'reflect_line', activeTool: 'reflect_line', available: true, labelKey: 'reflect_line', icon: FlipHorizontal2 },
      { id: 'reflect_point', activeTool: 'reflect_point', available: true, labelKey: 'reflect_point', icon: Target },
      { id: 'rotate', activeTool: 'rotate', available: true, labelKey: 'rotate', icon: RotateCw },
      { id: 'dilate', activeTool: 'dilate', available: true, labelKey: 'dilate', icon: Maximize2 },
    ],
  },
  {
    groupId: 'measure',
    labelTh: 'วัดค่า',
    labelEn: 'Measure',
    tools: [
      { id: 'angle', activeTool: 'angle', available: true, labelKey: 'angle', icon: Compass },
      { id: 'distance', activeTool: 'distance', available: true, labelKey: 'distance', icon: Ruler },
      { id: 'area', activeTool: 'area', available: true, labelKey: 'area', icon: Square },
      { id: 'slope', activeTool: 'slope', available: true, labelKey: 'slope', icon: TrendingUp },
    ],
  },
  {
    groupId: 'annotate',
    labelTh: 'สัญลักษณ์',
    labelEn: 'Annotate',
    tools: [
      { id: 'text', activeTool: 'text', available: true, labelKey: 'text', icon: Type },
      { id: 'right_angle_marker', activeTool: 'right_angle_marker', available: true, labelKey: 'right_angle_marker', icon: Square },
      { id: 'equal_length_marker', activeTool: 'equal_length_marker', available: true, labelKey: 'equal_length_marker', icon: Equal },
      { id: 'equal_angle_marker', activeTool: 'equal_angle_marker', available: true, labelKey: 'equal_angle_marker', icon: Compass },
      { id: 'parallel_marker', activeTool: 'parallel_marker', available: true, labelKey: 'parallel_marker', icon: MoveUpRight },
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
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [toolSearch, setToolSearch] = useState('');
  const [lastUsedByGroup, setLastUsedByGroup] = useState<Record<string, ActiveTool>>(() => {
    const initial: Record<string, ActiveTool> = {};
    for (const g of TOOL_GROUPS) {
      if (g.tools[0]?.activeTool) {
        initial[g.groupId] = g.tools[0].activeTool;
      }
    }
    return initial;
  });
  const toolbarRef = useRef<HTMLDivElement>(null);
  const groupTriggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenGroupId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenGroupId((currentOpen) => {
          if (currentOpen) {
            const trigger = groupTriggerRefs.current[currentOpen];
            if (trigger) {
              requestAnimationFrame(() => trigger.focus());
            }
          }
          return null;
        });
        setToolSearch('');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const chooseTool = (groupId: string, tool: ActiveTool) => {
    setLastUsedByGroup((prev) => ({ ...prev, [groupId]: tool }));
    setActiveTool(tool);
    setOpenGroupId(null);
    setToolSearch('');
  };

  const searchResults = useMemo(() => {
    const q = toolSearch.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ groupId: string; groupLabel: string; tool: ToolDescriptor }> = [];
    for (const g of TOOL_GROUPS) {
      const gLabel = locale === 'th' ? g.labelTh : g.labelEn;
      for (const tool of g.tools) {
        const thLabel = MESSAGES.th.tools[tool.labelKey].toLowerCase();
        const enLabel = MESSAGES.en.tools[tool.labelKey].toLowerCase();
        if (
          thLabel.includes(q) ||
          enLabel.includes(q) ||
          tool.id.toLowerCase().includes(q) ||
          g.labelTh.toLowerCase().includes(q) ||
          g.labelEn.toLowerCase().includes(q)
        ) {
          results.push({ groupId: g.groupId, groupLabel: gLabel, tool });
        }
      }
    }
    return results;
  }, [toolSearch, locale]);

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
    <div
      ref={toolbarRef}
      className="bg-slate-50/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 shrink-0 z-30 relative"
    >
      {/* Compact single-row categorized dropdown toolbar (Phase A5.1D) */}
      <nav
        aria-label="Geometry tools"
        className="px-2.5 py-1.5 flex flex-wrap items-center gap-1.5"
        data-testid="geometry-toolbar"
      >
        {TOOL_GROUPS.map((group) => {
          const isGroupActive = group.tools.some((tool) => tool.activeTool === activeTool);
          const rememberedId = lastUsedByGroup[group.groupId] ?? group.tools[0]!.activeTool!;
          const primaryTool =
            group.tools.find((tool) => tool.activeTool === activeTool) ??
            group.tools.find((tool) => tool.activeTool === rememberedId) ??
            group.tools[0]!;
          const PrimaryIcon = primaryTool.icon;
          const primaryLabel = t.tools[primaryTool.labelKey];
          const groupLabel = locale === 'th' ? group.labelTh : group.labelEn;
          const isOpen = openGroupId === group.groupId;

          if (group.standalone) {
            return (
              <button
                key={group.groupId}
                type="button"
                aria-pressed={isGroupActive}
                title={primaryLabel}
                data-testid={`tool-${primaryTool.id}`}
                onClick={() => chooseTool(group.groupId, primaryTool.activeTool!)}
                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap border transition cursor-pointer ${
                  isGroupActive
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <PrimaryIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{primaryLabel}</span>
              </button>
            );
          }

          return (
            <div key={group.groupId} className="relative inline-flex items-center">
              <div
                className={`inline-flex items-center rounded-md border transition ${
                  isGroupActive
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={isGroupActive}
                  title={`${groupLabel}: ${primaryLabel}`}
                  data-testid={`tool-${primaryTool.id}`}
                  onClick={() => {
                    if (primaryTool.activeTool) {
                      chooseTool(group.groupId, primaryTool.activeTool);
                    }
                  }}
                  className={`inline-flex items-center gap-1 h-7 pl-2 pr-1.5 text-[11px] font-medium whitespace-nowrap rounded-l-md cursor-pointer ${
                    isGroupActive
                      ? 'hover:bg-indigo-700'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <PrimaryIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{primaryLabel}</span>
                </button>
                <button
                  ref={(el) => {
                    groupTriggerRefs.current[group.groupId] = el;
                  }}
                  type="button"
                  aria-label={`${groupLabel} menu`}
                  aria-haspopup="menu"
                  aria-expanded={isOpen}
                  data-testid={`tool-group-${group.groupId}`}
                  onClick={() => setOpenGroupId((prev) => (prev === group.groupId ? null : group.groupId))}
                  className={`inline-flex items-center justify-center h-7 w-5 border-l rounded-r-md cursor-pointer ${
                    isGroupActive
                      ? 'border-indigo-500 hover:bg-indigo-700'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {isOpen && (
                <div
                  role="menu"
                  aria-label={groupLabel}
                  data-testid={`tool-menu-${group.groupId}`}
                  className={`absolute ${
                    group.groupId === 'transform' ||
                    group.groupId === 'measure' ||
                    group.groupId === 'annotate'
                      ? 'right-0'
                      : 'left-0'
                  } top-full mt-1 min-w-[185px] max-w-[90vw] py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg z-40`}
                >
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    {groupLabel}
                  </div>
                  {group.tools.map((tool) => {
                    const Icon = tool.icon;
                    const label = t.tools[tool.labelKey];
                    const isSelected = tool.activeTool === activeTool;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        role="menuitem"
                        aria-pressed={isSelected}
                        data-testid={`tool-${tool.id}`}
                        onClick={() => {
                          if (tool.activeTool) {
                            chooseTool(group.groupId, tool.activeTool);
                          }
                        }}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Compact Tool Search (Thai & English) */}
        <div className="relative ml-auto">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
            <input
              type="search"
              data-testid="toolbar-search-input"
              value={toolSearch}
              onChange={(e) => {
                setToolSearch(e.target.value);
                setOpenGroupId(null);
              }}
              placeholder={locale === 'th' ? 'ค้นหาเครื่องมือ...' : 'Search tools...'}
              aria-label={locale === 'th' ? 'ค้นหาเครื่องมือเรขาคณิต' : 'Search geometry tools'}
              className="h-7 w-36 sm:w-44 pl-7 pr-2 rounded-md text-[11px] bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          {toolSearch.trim().length > 0 && (
            <div
              role="listbox"
              data-testid="toolbar-search-results"
              className="absolute right-0 top-full mt-1 w-64 max-h-64 overflow-y-auto py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg z-40"
            >
              {searchResults.length === 0 ? (
                <div className="px-3 py-2 text-xs text-slate-400">
                  {locale === 'th' ? 'ไม่พบเครื่องมือที่ตรงกัน' : 'No matching tools'}
                </div>
              ) : (
                searchResults.map(({ groupId, groupLabel, tool }) => {
                  const Icon = tool.icon;
                  const label = t.tools[tool.labelKey];
                  return (
                    <button
                      key={`sr-${tool.id}`}
                      type="button"
                      data-testid={`tool-search-result-${tool.id}`}
                      onClick={() => {
                        if (tool.activeTool) chooseTool(groupId, tool.activeTool);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Icon className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <span className="truncate">{label}</span>
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">{groupLabel}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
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
