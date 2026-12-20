import { useState } from 'react';
import {
  Axis3D,
  BookOpen,
  Download,
  FilePlus2,
  FolderOpen,
  Grid3X3,
  HelpCircle,
  History,
  Languages,
  Layers,
  ListOrdered,
  Magnet,
  Moon,
  PanelLeft,
  PanelRight,
  Presentation,
  Redo2,
  RotateCcw,
  Save,
  Share2,
  Sun,
  Undo2,
} from 'lucide-react';
import { DEMO_PROJECTS } from '../examples/demos';
import { generateObjectId } from '../geometry/model/document';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useDeckStore } from '../stores/deckStore';
import { useProjectStore } from '../stores/projectStore';
import { useUIStore } from '../stores/uiStore';
import { addCurrentGeometryToDeck, switchWorkspace } from '../stores/workspaceManager';
import { APP_VERSION } from '../version';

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

  const [fileMenuOpen, setFileMenuOpen] = useState(false);

  const projectTitle = useProjectStore((s) => s.title);
  const saveStatus = useProjectStore((s) => s.saveStatus);
  const historyOpen = useProjectStore((s) => s.historyOpen);
  const setLibraryOpen = useProjectStore((s) => s.setLibraryOpen);
  const setHistoryOpen = useProjectStore((s) => s.setHistoryOpen);
  const protocolOpen = useUIStore((s) => s.protocolOpen);
  const setProtocolOpen = useUIStore((s) => s.setProtocolOpen);
  const setExportDialogOpen = useUIStore((s) => s.setExportDialogOpen);
  const helpOpen = useUIStore((s) => s.helpOpen);
  const setHelpOpen = useUIStore((s) => s.setHelpOpen);
  const presentationMode = useUIStore((s) => s.presentationMode);
  const setPresentationMode = useUIStore((s) => s.setPresentationMode);
  const activeWorkspace = useUIStore((s) => s.activeWorkspace);
  const setUnifiedSaveOpen = useUIStore((s) => s.setUnifiedSaveOpen);
  const setBatchImportOpen = useUIStore((s) => s.setBatchImportOpen);
  const saveCurrentProject = useProjectStore((s) => s.saveCurrentProject);
  const saveAsNewProject = useProjectStore((s) => s.saveAsNewProject);
  const downloadCurrentProject = useProjectStore((s) => s.downloadCurrentProject);
  const setActiveProjectState = useProjectStore((s) => s.setActiveProjectState);
  const currentDoc = useDocumentStore((s) => s.document);
  const activeDeck = useDeckStore((s) => s.activeDeck);
  const setDeckModalOpen = useDeckStore((s) => s.setDeckModalOpen);

  const t = MESSAGES[locale];
  const isTh = locale === 'th';

  const handleNewCanvas = () => {
    const now = new Date().toISOString();
    resetDocument(locale);
    setActiveProjectState({
      projectId: generateObjectId('proj'),
      title: isTh ? 'โครงงานใหม่' : 'Untitled Project',
      description: '',
      createdAt: now,
      updatedAt: now,
      dbRevision: 0,
      saved: false,
    });
    setSelectedId(null);
    setActiveTool('select');
    onResetViewport();
    setFileMenuOpen(false);
  };

  const handleDownload = () => {
    const { filename, content } = downloadCurrentProject(currentDoc);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setFileMenuOpen(false);
  };

  const saveStatusLabel =
    saveStatus === 'saved'
      ? isTh
        ? 'บันทึกแล้ว'
        : 'Saved'
      : saveStatus === 'saving'
        ? isTh
          ? 'กำลังบันทึก...'
          : 'Saving...'
        : saveStatus === 'unsaved'
          ? isTh
            ? 'ยังไม่บันทึก'
            : 'Unsaved'
          : saveStatus === 'failed'
            ? isTh
              ? 'บันทึกล้มเหลว'
              : 'Save Failed'
            : isTh
              ? 'พื้นที่จัดเก็บไม่พร้อม'
              : 'Storage Unavailable';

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
              <span
                data-testid="app-version-badge"
                className="hidden md:inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800"
              >
                v{APP_VERSION}
              </span>
            </div>
          </div>
        </div>

        <div className="hidden sm:block w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

        {/* Phase A3: Separate Workspaces Switcher */}
        <div
          data-testid="workspace-switcher"
          role="tablist"
          aria-label={isTh ? 'เลือกพื้นที่ทำงาน' : 'Workspace Switcher'}
          className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeWorkspace === 'geometry'}
            data-testid="workspace-tab-geometry"
            onClick={() => switchWorkspace('geometry')}
            className={`px-2 py-1 rounded-md transition cursor-pointer ${
              activeWorkspace === 'geometry'
                ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {isTh ? 'Geometry Studio' : 'Geometry Studio'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeWorkspace === 'deck'}
            data-testid="workspace-tab-deck"
            onClick={() => switchWorkspace('deck')}
            className={`px-2 py-1 rounded-md transition cursor-pointer inline-flex items-center gap-1 ${
              activeWorkspace === 'deck'
                ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>{isTh ? 'Lesson Deck Studio' : 'Lesson Deck Studio'}</span>
            {activeDeck && (
              <span className="px-1 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 text-[10px]">
                {activeDeck.slides.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-0.5">
          {/* File Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setFileMenuOpen((o) => !o);
                setDemoOpen(false);
              }}
              data-testid="btn-file-menu"
              className="inline-flex items-center gap-1 h-8 px-2 rounded-lg border border-transparent text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isTh ? 'ไฟล์' : 'File'}</span>
            </button>

            {fileMenuOpen && (
              <div
                data-testid="file-menu-dropdown"
                className="absolute left-0 mt-1 w-68 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 z-50 text-xs"
              >
                <button
                  type="button"
                  data-testid="menu-new-project"
                  onClick={handleNewCanvas}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center justify-between cursor-pointer"
                >
                  <span>{isTh ? 'โครงงานใหม่' : 'New Project'}</span>
                  <span className="text-[10px] text-slate-400">Ctrl+N</span>
                </button>
                <button
                  type="button"
                  data-testid="menu-open-library"
                  title={
                    isTh
                      ? 'คลังโครงงานเก็บในเบราว์เซอร์ (IndexedDB) แยกตามโดเมน เช่น localhost, Preview และเว็บจริง'
                      : 'Project Library is browser-local (IndexedDB) and separate per origin (localhost, preview, production).'
                  }
                  onClick={() => {
                    setFileMenuOpen(false);
                    setLibraryOpen(true);
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center justify-between cursor-pointer"
                >
                  <span>{isTh ? 'คลังโครงงาน / เปิด...' : 'Project Library / Open...'}</span>
                  <span className="text-[10px] text-slate-400">Ctrl+O</span>
                </button>
                <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                <div className="px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  {isTh ? 'คลังโครงงานในเบราว์เซอร์ (Local)' : 'Browser Project Library'}
                </div>
                <button
                  type="button"
                  data-testid="menu-save"
                  title={
                    isTh
                      ? 'บันทึกลงคลังโครงงานของเบราว์เซอร์นี้ (IndexedDB) แยกตามโดเมน (localhost / Preview / เว็บจริง) โดยไม่ดาวน์โหลดไฟล์'
                      : 'Saves to browser-local IndexedDB for this origin only (localhost, preview, and production are separate). Does not download a file.'
                  }
                  onClick={() => {
                    setFileMenuOpen(false);
                    void saveCurrentProject(currentDoc);
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center justify-between cursor-pointer"
                >
                  <span>{isTh ? 'บันทึกลงคลังโครงงาน' : 'Save to Project Library'}</span>
                  <span className="text-[10px] text-slate-400">Ctrl+S</span>
                </button>
                <button
                  type="button"
                  data-testid="menu-save-as"
                  title={
                    isTh
                      ? 'สร้างโครงงานสำเนาใหม่ในคลังโครงงานของเบราว์เซอร์นี้'
                      : 'Creates a new project copy in this browser’s Project Library.'
                  }
                  onClick={() => {
                    setFileMenuOpen(false);
                    void saveAsNewProject(currentDoc, `${projectTitle} (Copy)`);
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center justify-between cursor-pointer"
                >
                  <span>{isTh ? 'บันทึกเป็นโครงงานใหม่' : 'Save as New Project'}</span>
                  <span className="text-[10px] text-slate-400">Ctrl+Shift+S</span>
                </button>
                <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                <div className="px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  {isTh ? 'ไฟล์สำรองแบบพกพา (.thaigeo)' : 'Portable Project File'}
                </div>
                <button
                  type="button"
                  data-testid="menu-download-file"
                  title={
                    isTh
                      ? 'ดาวน์โหลดไฟล์ .thaigeo ลงเครื่องเพื่อสำรองข้อมูลหรือนำไปเปิดบนเครื่องอื่น/เบราว์เซอร์อื่น'
                      : 'Downloads a portable .thaigeo backup file that can be transferred to another computer or browser.'
                  }
                  onClick={handleDownload}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{isTh ? 'บันทึกเป็นไฟล์ (.thaigeo)' : 'Save Project File (.thaigeo)'}</span>
                </button>
                <button
                  type="button"
                  data-testid="menu-import-file"
                  title={
                    isTh
                      ? 'เปิดหรือนำเข้าไฟล์ .thaigeo หรือ .ggb จากเครื่องคอมพิวเตอร์ของคุณ'
                      : 'Open a .thaigeo project or import a GeoGebra .ggb file from your computer.'
                  }
                  onClick={() => {
                    setFileMenuOpen(false);
                    setLibraryOpen(true);
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 cursor-pointer"
                >
                  {isTh ? 'เปิดไฟล์ (.thaigeo / .ggb)' : 'Open Project File (.thaigeo / .ggb)'}
                </button>
                <button
                  type="button"
                  data-testid="menu-batch-import"
                  onClick={() => {
                    setFileMenuOpen(false);
                    setBatchImportOpen(true);
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 cursor-pointer"
                >
                  {isTh ? 'นำเข้าหลายไฟล์ (.ggb / .thaigeo)...' : 'Batch Import (.ggb / .thaigeo)...'}
                </button>
                {activeWorkspace === 'geometry' && (
                  <button
                    type="button"
                    data-testid="menu-add-to-deck"
                    onClick={() => {
                      setFileMenuOpen(false);
                      void addCurrentGeometryToDeck();
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center gap-1.5 cursor-pointer text-indigo-700 dark:text-indigo-300"
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span>{isTh ? 'เพิ่มรูปนี้เข้า Lesson Deck' : 'Add Current Figure to Lesson Deck'}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setUnifiedSaveOpen(true)}
            className={iconBtnClass()}
            title={isTh ? 'บันทึกงาน (Ctrl+S)' : 'Save (Ctrl+S)'}
            aria-label={isTh ? 'บันทึกงาน' : 'Save'}
            data-testid="btn-quick-save"
          >
            <Save className="w-4 h-4" />
          </button>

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

          {/* Active Project Title & Save Status Badge */}
          <button
            type="button"
            data-testid="save-status-badge"
            onClick={() => setLibraryOpen(true)}
            title={projectTitle}
            className={`hidden lg:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer max-w-[180px] ${
              saveStatus === 'saved'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                : saveStatus === 'failed' || saveStatus === 'unavailable'
                  ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
            }`}
          >
            <span className="truncate">{projectTitle}</span>
            <span className="opacity-70">•</span>
            <span className="shrink-0">{saveStatusLabel}</span>
          </button>

          {/* Lesson Decks Button (Phase A6.3) */}
          <button
            type="button"
            onClick={() => setDeckModalOpen(true)}
            data-testid="btn-lesson-decks"
            title={isTh ? 'ชุดสื่อการสอนแบบโต้ตอบ (Lesson Decks)' : 'Interactive Lesson Decks'}
            className={`inline-flex items-center gap-1 h-8 px-2 rounded-lg border text-xs font-medium transition cursor-pointer ${
              activeDeck
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/60 dark:border-indigo-700 dark:text-indigo-300'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {activeDeck
                ? `${isTh ? 'ชุดสื่อ' : 'Deck'} (${activeDeck.slides.length})`
                : isTh
                  ? 'ชุดสื่อการสอน'
                  : 'Lesson Decks'}
            </span>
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
          onClick={() => setExportDialogOpen(true)}
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
          title={isTh ? 'ส่งออกภาพวิชาการ (SVG / PNG / PDF / TikZ)' : 'Export Figure (SVG / PNG / PDF / TikZ)'}
          aria-label={isTh ? 'ส่งออกภาพ' : 'Export Figure'}
          data-testid="btn-open-export"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span className="hidden md:inline">{isTh ? 'ส่งออก' : 'Export'}</span>
        </button>

        <button
          type="button"
          onClick={() => setProtocolOpen(!protocolOpen)}
          className={iconBtnClass(protocolOpen)}
          title={isTh ? 'ลำดับการสร้าง & Playback (Construction Protocol)' : 'Construction Protocol & Playback'}
          aria-label={isTh ? 'ลำดับการสร้าง' : 'Construction Protocol'}
          data-testid="btn-toggle-protocol"
        >
          <ListOrdered className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setPresentationMode(!presentationMode)}
          className={iconBtnClass(presentationMode)}
          title={isTh ? 'โหมดนำเสนอ (Presentation Mode)' : 'Presentation Mode'}
          aria-label={isTh ? 'โหมดนำเสนอ' : 'Presentation Mode'}
          data-testid="btn-presentation-mode"
        >
          <Presentation className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setHistoryOpen(!historyOpen)}
          className={iconBtnClass(historyOpen)}
          title={isTh ? 'ประวัติการทำงาน (History)' : 'History Panel'}
          aria-label={isTh ? 'ประวัติการทำงาน' : 'History Panel'}
          data-testid="btn-toggle-history"
        >
          <History className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setHelpOpen(!helpOpen)}
          className={iconBtnClass(helpOpen)}
          title={isTh ? 'คู่มือใช้งานด่วนและคีย์ลัด' : 'Quick Help & Keyboard Shortcuts'}
          aria-label={isTh ? 'คู่มือใช้งานด่วน' : 'Quick Help'}
          data-testid="btn-help"
        >
          <HelpCircle className="w-4 h-4" />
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
