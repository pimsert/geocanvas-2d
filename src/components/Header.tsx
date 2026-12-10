import { useState } from 'react';
import {
  Axis3D,
  BookOpen,
  FilePlus2,
  Grid3X3,
  Languages,
  Magnet,
  Moon,
  PanelLeft,
  PanelRight,
  Redo2,
  RotateCcw,
  Sun,
  Undo2,
} from 'lucide-react';
import { DEMO_PROJECTS } from '../examples/demos';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

interface HeaderProps {
  onResetViewport: () => void;
}

export function Header({ onResetViewport }: HeaderProps) {
  const [demoOpen, setDemoOpen] = useState(false);

  const locale = useUIStore((s) => s.locale);
  const theme = useUIStore((s) => s.theme);
  const explorerOpen = useUIStore((s) => s.explorerOpen);
  const inspectorOpen = useUIStore((s) => s.inspectorOpen);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const toggleLocale = useUIStore((s) => s.toggleLocale);
  const toggleExplorer = useUIStore((s) => s.toggleExplorer);
  const toggleInspector = useUIStore((s) => s.toggleInspector);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const setActiveTool = useUIStore((s) => s.setActiveTool);

  const showAxes = useDocumentStore((s) => s.document.viewport.showAxes);
  const showGrid = useDocumentStore((s) => s.document.viewport.showGrid);
  const snapToGrid = useDocumentStore((s) => s.document.viewport.snapToGrid);
  const canUndo = useDocumentStore((s) => s.undoStack.length > 0);
  const canRedo = useDocumentStore((s) => s.redoStack.length > 0);
  const undo = useDocumentStore((s) => s.undo);
  const redo = useDocumentStore((s) => s.redo);
  const setAxesVisible = useDocumentStore((s) => s.setAxesVisible);
  const setGridVisible = useDocumentStore((s) => s.setGridVisible);
  const setSnapToGrid = useDocumentStore((s) => s.setSnapToGrid);
  const resetDocument = useDocumentStore((s) => s.resetDocument);
  const loadDocument = useDocumentStore((s) => s.loadDocument);

  const t = MESSAGES[locale];

  const handleNewCanvas = () => {
    resetDocument(locale);
    setSelectedId(null);
    setActiveTool('select');
    onResetViewport();
  };

  const iconBtnClass = (active = false) =>
    `inline-flex items-center justify-center h-8 w-8 rounded-lg border text-xs transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
      active
        ? 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/60 dark:border-indigo-700 dark:text-indigo-300'
        : 'bg-transparent border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
    }`;

  return (
    <header className="h-12 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 flex items-center justify-between gap-2 shrink-0 z-40">
      {/* Left: Brand, File, Demo & History */}
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={toggleExplorer}
          className={iconBtnClass(explorerOpen)}
          title={t.menus.toggleExplorer}
          aria-label={t.menus.toggleExplorer}
          data-testid="btn-toggle-explorer"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 font-bold text-xs tracking-tight shadow-xs">
            TG
          </div>
          <div className="leading-tight truncate">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {t.appName}
              </span>
              <span className="hidden md:inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800">
                {t.phaseBadge}
              </span>
            </div>
          </div>
        </div>

        <div className="hidden sm:block w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleNewCanvas}
            className={iconBtnClass()}
            title={t.menus.newCanvas}
            aria-label={t.menus.newCanvas}
            data-testid="btn-new-canvas"
          >
            <FilePlus2 className="w-4 h-4" />
          </button>

          {/* Demo Projects Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setDemoOpen((o) => !o)}
              className="inline-flex items-center gap-1 h-8 px-2 rounded-lg border border-transparent text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title={t.menus.demos}
              aria-label={t.menus.demos}
              data-testid="btn-demos"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{t.menus.demos}</span>
            </button>

            {demoOpen && (
              <div
                data-testid="demos-menu"
                className="absolute left-0 mt-1 w-80 max-h-[70vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 z-50"
              >
                {DEMO_PROJECTS.map((demo) => (
                  <button
                    key={demo.id}
                    type="button"
                    data-testid={`demo-item-${demo.id}`}
                    onClick={() => {
                      loadDocument(demo.build());
                      setSelectedId(null);
                      setActiveTool('select');
                      onResetViewport();
                      setDemoOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 cursor-pointer"
                  >
                    {locale === 'th' ? demo.titleTh : demo.titleEn}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => undo()}
            disabled={!canUndo}
            className={iconBtnClass()}
            title={t.menus.undo}
            aria-label={t.menus.undo}
            data-testid="btn-undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => redo()}
            disabled={!canRedo}
            className={iconBtnClass()}
            title={t.menus.redo}
            aria-label={t.menus.redo}
            data-testid="btn-redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Right: View, Snap, Theme, Locale & Inspector */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setSnapToGrid(!snapToGrid)}
          className={iconBtnClass(snapToGrid)}
          title={t.menus.toggleSnap}
          aria-label={t.menus.toggleSnap}
          aria-pressed={snapToGrid}
          data-testid="btn-toggle-snap"
        >
          <Magnet className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setAxesVisible(!showAxes)}
          className={iconBtnClass(showAxes)}
          title={t.menus.toggleAxes}
          aria-label={t.menus.toggleAxes}
          aria-pressed={showAxes}
          data-testid="btn-toggle-axes"
        >
          <Axis3D className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setGridVisible(!showGrid)}
          className={iconBtnClass(showGrid)}
          title={t.menus.toggleGrid}
          aria-label={t.menus.toggleGrid}
          aria-pressed={showGrid}
          data-testid="btn-toggle-grid"
        >
          <Grid3X3 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onResetViewport}
          className={iconBtnClass()}
          title={t.menus.resetViewport}
          aria-label={t.menus.resetViewport}
          data-testid="btn-header-reset-view"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" />

        <button
          type="button"
          onClick={toggleTheme}
          className={iconBtnClass()}
          title={theme === 'light' ? t.menus.switchThemeDark : t.menus.switchThemeLight}
          aria-label={theme === 'light' ? t.menus.switchThemeDark : t.menus.switchThemeLight}
          data-testid="btn-toggle-theme"
        >
          {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={toggleLocale}
          className="inline-flex items-center gap-1 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
          title={t.menus.switchLanguage}
          aria-label={t.menus.switchLanguage}
          data-testid="btn-toggle-locale"
        >
          <Languages className="w-3.5 h-3.5" />
          <span>{locale.toUpperCase()}</span>
        </button>

        <button
          type="button"
          onClick={toggleInspector}
          className={iconBtnClass(inspectorOpen)}
          title={t.menus.toggleInspector}
          aria-label={t.menus.toggleInspector}
          data-testid="btn-toggle-inspector"
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
