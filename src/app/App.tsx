import { Suspense, lazy, useEffect, useRef } from 'react';
import { CommandBar } from '../components/CommandBar';
import { DeckPresentationBar } from '../components/DeckPresentationBar';
import { DeckSlideRail } from '../components/DeckSlideRail';
import { GeometryBoard } from '../components/GeometryBoard';
import { Header } from '../components/Header';
import { ObjectExplorer } from '../components/ObjectExplorer';
import { ProjectBanners } from '../components/ProjectBanners';
import { PropertiesInspector } from '../components/PropertiesInspector';
import { StatusBar } from '../components/StatusBar';
import { Toolbar } from '../components/Toolbar';
import type { GeometryEngine } from '../geometry/engine/GeometryEngine';
import { MESSAGES } from '../i18n/messages';
import { defaultProjectRepository } from '../persistence/projectRepository';
import { subscribeDeckCrossTabSync, useDeckStore } from '../stores/deckStore';
import { useDocumentStore } from '../stores/documentStore';
import { subscribeCrossTabSync, useProjectStore } from '../stores/projectStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';
import { ToolController } from '../tools/toolController';

const ConstructionProtocolPanel = lazy(() =>
  import('../components/ConstructionProtocolPanel').then((m) => ({ default: m.ConstructionProtocolPanel }))
);
const ExportFigureModal = lazy(() =>
  import('../components/ExportFigureModal').then((m) => ({ default: m.ExportFigureModal }))
);
const HistoryPanel = lazy(() =>
  import('../components/HistoryPanel').then((m) => ({ default: m.HistoryPanel }))
);
const ProjectLibraryModal = lazy(() =>
  import('../components/ProjectLibraryModal').then((m) => ({ default: m.ProjectLibraryModal }))
);
const LessonDeckModal = lazy(() =>
  import('../components/LessonDeckModal').then((m) => ({ default: m.LessonDeckModal }))
);
const QuickHelpModal = lazy(() =>
  import('../components/QuickHelpModal').then((m) => ({ default: m.QuickHelpModal }))
);
const UnifiedSaveModal = lazy(() =>
  import('../components/UnifiedSaveModal').then((m) => ({ default: m.UnifiedSaveModal }))
);
const BatchImportModal = lazy(() =>
  import('../components/BatchImportModal').then((m) => ({ default: m.BatchImportModal }))
);

export function App() {
  const engineRef = useRef<GeometryEngine | null>(null);
  const toolControllerRef = useRef<ToolController>(new ToolController());

  const theme = useUIStore((s) => s.theme);
  const locale = useUIStore((s) => s.locale);
  const explorerOpen = useUIStore((s) => s.explorerOpen);
  const inspectorOpen = useUIStore((s) => s.inspectorOpen);
  const pendingDeleteId = useUIStore((s) => s.pendingDeleteId);
  const setPendingDeleteId = useUIStore((s) => s.setPendingDeleteId);
  const setSelectedId = useUIStore((s) => s.setSelectedId);
  const setActiveTool = useUIStore((s) => s.setActiveTool);
  const presentationMode = useUIStore((s) => s.presentationMode);
  const setPresentationMode = useUIStore((s) => s.setPresentationMode);
  const hideAuxiliaryInPresentation = useUIStore((s) => s.hideAuxiliaryInPresentation);
  const setHideAuxiliaryInPresentation = useUIStore((s) => s.setHideAuxiliaryInPresentation);
  const protocolOpen = useUIStore((s) => s.protocolOpen);
  const setProtocolOpen = useUIStore((s) => s.setProtocolOpen);
  const exportDialogOpen = useUIStore((s) => s.exportDialogOpen);
  const helpOpen = useUIStore((s) => s.helpOpen);
  const activeWorkspace = useUIStore((s) => s.activeWorkspace);
  const unifiedSaveOpen = useUIStore((s) => s.unifiedSaveOpen);
  const batchImportOpen = useUIStore((s) => s.batchImportOpen);

  const getCascadeDeleteIds = useDocumentStore((s) => s.getCascadeDeleteIds);
  const deleteObject = useDocumentStore((s) => s.deleteObject);
  const currentRevision = useProjectStore((s) => s.currentRevision);
  const lastSavedRevision = useProjectStore((s) => s.lastSavedRevision);
  const dbRevision = useProjectStore((s) => s.dbRevision);
  const historyOpen = useProjectStore((s) => s.historyOpen);
  const libraryOpen = useProjectStore((s) => s.libraryOpen);
  const activeDeck = useDeckStore((s) => s.activeDeck);
  const deckModalOpen = useDeckStore((s) => s.deckModalOpen);
  const deckRailOpen = useDeckStore((s) => s.railOpen);
  const t = MESSAGES[locale];

  // Initial load: check recovery drafts, project list, cross-tab sync, and saved UI preferences
  useEffect(() => {
    void useProjectStore.getState().checkRecoveryDraft();
    void useProjectStore.getState().refreshProjects();
    void (async () => {
      const prefTheme = await defaultProjectRepository.loadPreference<'light' | 'dark'>('theme');
      if (prefTheme.ok && (prefTheme.data === 'light' || prefTheme.data === 'dark')) {
        useUIStore.getState().setTheme(prefTheme.data);
      }
      const prefLocale = await defaultProjectRepository.loadPreference<'th' | 'en'>('locale');
      if (prefLocale.ok && (prefLocale.data === 'th' || prefLocale.data === 'en')) {
        useUIStore.getState().setLocale(prefLocale.data);
      }
    })();

    const unsub = subscribeCrossTabSync((projectId, remoteRev) => {
      useProjectStore.getState().notifyRemoteRevision(projectId, remoteRev);
    });
    const unsubDeck = subscribeDeckCrossTabSync((deckId, remoteRev) => {
      useDeckStore.getState().notifyRemoteRevision(deckId, remoteRev);
    });
    return () => {
      unsub();
      unsubDeck();
    };
  }, []);

  // Debounced autosave + crash recovery draft snapshot (never fires on transient drags/animations or inside Deck Studio)
  useEffect(() => {
    if (activeWorkspace !== 'geometry') return;
    if (currentRevision <= lastSavedRevision) return;
    const draftTimer = window.setTimeout(() => {
      if (useUIStore.getState().activeWorkspace !== 'geometry') return;
      void useProjectStore.getState().saveDraftSnapshot(useDocumentStore.getState().document);
    }, 600);

    const autosaveTimer = window.setTimeout(() => {
      if (useUIStore.getState().activeWorkspace !== 'geometry') return;
      const ps = useProjectStore.getState();
      if (ps.dbRevision > 0 && ps.currentRevision > ps.lastSavedRevision && !ps.conflict) {
        void ps.saveCurrentProject(useDocumentStore.getState().document);
      }
    }, 1800);

    return () => {
      window.clearTimeout(draftTimer);
      window.clearTimeout(autosaveTimer);
    };
  }, [activeWorkspace, currentRevision, lastSavedRevision, dbRevision]);

  // Sync dark mode class and document lang attribute + persist global user preferences
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    void defaultProjectRepository.savePreference('theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
    void defaultProjectRepository.savePreference('locale', locale);
  }, [locale]);

  // Trigger board resize when side panels, deck rail, or presentation mode open/close
  useEffect(() => {
    const id = window.setTimeout(() => {
      engineRef.current?.resize();
    }, 30);
    return () => window.clearTimeout(id);
  }, [explorerOpen, inspectorOpen, historyOpen, protocolOpen, presentationMode, activeDeck, deckRailOpen]);

  // Global keyboard shortcuts (Escape, Enter for polygon finish, Ctrl/Cmd+Z, Ctrl/Cmd+Y)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key === 'Escape') {
        if (useUIStore.getState().pendingDeleteId) {
          useUIStore.getState().setPendingDeleteId(null);
          return;
        }
        if (toolControllerRef.current.hasInProgressStep()) {
          toolControllerRef.current.cancel();
          useRuntimeStore.getState().setPreview(null);
          useUIStore.getState().setToolStepState({
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: false,
          });
          useUIStore.getState().setInvalidFeedback(null);
        } else {
          setActiveTool('select');
        }
        return;
      }

      if (e.key === 'Enter' && toolControllerRef.current.getActiveTool() === 'polygon') {
        const res = toolControllerRef.current.finishPolygon(useDocumentStore.getState().document);
        if (res.commitItems && res.commitItems.length > 0) {
          useDocumentStore.getState().commitBatchCreate(res.commitItems, res.commitDescription);
          if (res.selectId !== undefined) useUIStore.getState().setSelectedId(res.selectId);
          useRuntimeStore.getState().setPreview(null);
          useUIStore.getState().setToolStepState({
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: false,
          });
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        useDocumentStore.getState().undo();
        return;
      }

      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        useDocumentStore.getState().redo();
        return;
      }

      // Phase 5 & v1.3 A3 file shortcuts: Ctrl+S opens Unified Save Dialog
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (e.shiftKey && useUIStore.getState().activeWorkspace === 'geometry') {
          const ps = useProjectStore.getState();
          const doc = useDocumentStore.getState().document;
          void ps.saveAsNewProject(doc, `${ps.title} (Copy)`);
        } else {
          useUIStore.getState().setUnifiedSaveOpen(true);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        useProjectStore.getState().setLibraryOpen(true);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        useProjectStore.getState().setLibraryOpen(true);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        const ui = useUIStore.getState();
        if (ui.selectedIds.length > 1) {
          e.preventDefault();
          useDocumentStore.getState().deleteMultipleObjects(ui.selectedIds);
          ui.clearSelection();
        } else if (ui.selectedId) {
          e.preventDefault();
          const affected = useDocumentStore.getState().getCascadeDeleteIds(ui.selectedId);
          if (affected.length > 1) {
            ui.setPendingDeleteId(ui.selectedId);
          } else {
            useDocumentStore.getState().deleteObject(ui.selectedId);
            ui.setSelectedId(null);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveTool]);

  const handleResetViewport = () => {
    useDocumentStore.getState().resetViewportState();
    engineRef.current?.resetViewport();
  };

  const pendingAffectedCount = pendingDeleteId ? getCascadeDeleteIds(pendingDeleteId).length : 0;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {!presentationMode && <Header onResetViewport={handleResetViewport} />}
      {!presentationMode && <ProjectBanners />}
      {!presentationMode && <Toolbar />}

      {presentationMode && (
        <div
          data-testid="presentation-bar"
          className="h-11 px-4 bg-slate-900 text-white flex items-center justify-between gap-2 text-xs shrink-0 z-40"
        >
          <span className="font-bold">ThaiGeo Studio — {locale === 'th' ? 'โหมดนำเสนอ' : 'Presentation Mode'}</span>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                data-testid="pres-hide-aux"
                checked={hideAuxiliaryInPresentation}
                onChange={(e) => setHideAuxiliaryInPresentation(e.target.checked)}
              />
              <span>{locale === 'th' ? 'ซ่อนเส้นช่วยสร้าง' : 'Hide Auxiliary'}</span>
            </label>
            <button
              type="button"
              onClick={() => setProtocolOpen(!protocolOpen)}
              className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 cursor-pointer"
            >
              {locale === 'th' ? 'ลำดับการสร้าง' : 'Protocol'}
            </button>
            <button
              type="button"
              data-testid="btn-exit-presentation"
              onClick={() => {
                setHideAuxiliaryInPresentation(false);
                setPresentationMode(false);
              }}
              className="px-3 py-1 rounded bg-indigo-500 hover:bg-indigo-400 font-semibold cursor-pointer"
            >
              {locale === 'th' ? 'ออกจากโหมดนำเสนอ' : 'Exit Presentation'}
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex relative min-h-0 overflow-hidden">
        {!presentationMode && activeWorkspace === 'deck' && activeDeck && <DeckSlideRail />}
        {!presentationMode && activeWorkspace === 'deck' && !activeDeck && (
          <aside
            data-testid="deck-workspace-empty"
            className="w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3 text-xs"
          >
            <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
              {locale === 'th' ? 'Lesson Deck Studio' : 'Lesson Deck Studio'}
            </div>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              {locale === 'th'
                ? 'สร้างหรือเปิดชุดสื่อการสอนเพื่อจัดลำดับสไลด์ นำเข้าไฟล์ และเข้าสู่โหมดนำเสนอ งานใน Geometry Studio ของคุณถูกเก็บรักษาไว้ปลอดภัย'
                : 'Create or open a Lesson Deck to organize slides, import files, and present. Your Geometry Studio work is safely preserved.'}
            </p>
            <button
              type="button"
              data-testid="deck-empty-create"
              onClick={() => void useDeckStore.getState().createDeck(locale === 'th' ? 'ชุดสื่อการสอนใหม่' : 'New Lesson Deck', true)}
              className="h-9 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
            >
              {locale === 'th' ? '+ สร้างชุดสื่อใหม่จากรูปปัจจุบัน' : '+ Create Deck from Current Figure'}
            </button>
            <button
              type="button"
              data-testid="deck-empty-open-manager"
              onClick={() => useDeckStore.getState().setDeckModalOpen(true)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium cursor-pointer"
            >
              {locale === 'th' ? 'เปิดคลังชุดสื่อ / นำเข้า .thaigeodeck' : 'Open Deck Library / .thaigeodeck'}
            </button>
            <button
              type="button"
              data-testid="deck-empty-batch-import"
              onClick={() => useUIStore.getState().setBatchImportOpen(true)}
              className="h-9 px-3 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 font-medium cursor-pointer"
            >
              {locale === 'th' ? 'นำเข้าหลายไฟล์ (.ggb / .thaigeo)' : 'Batch Import (.ggb / .thaigeo)'}
            </button>
          </aside>
        )}

        {!presentationMode && explorerOpen && (
          <div className="absolute inset-y-0 left-0 z-20 lg:static lg:z-auto shadow-lg lg:shadow-none">
            <ObjectExplorer />
          </div>
        )}

        <GeometryBoard engineRef={engineRef} toolControllerRef={toolControllerRef} />

        <Suspense fallback={null}>
          {protocolOpen && <ConstructionProtocolPanel />}
          {!presentationMode && historyOpen && <HistoryPanel />}
        </Suspense>

        {!presentationMode && inspectorOpen && (
          <div className="absolute inset-y-0 right-0 z-20 lg:static lg:z-auto shadow-lg lg:shadow-none">
            <PropertiesInspector />
          </div>
        )}
      </div>

      {presentationMode && activeDeck && <DeckPresentationBar />}

      {!presentationMode && <CommandBar />}
      {!presentationMode && <StatusBar />}
      <Suspense fallback={null}>
        {libraryOpen && <ProjectLibraryModal onResetViewport={handleResetViewport} />}
        {deckModalOpen && <LessonDeckModal />}
        {exportDialogOpen && <ExportFigureModal />}
        {helpOpen && <QuickHelpModal />}
        {unifiedSaveOpen && <UnifiedSaveModal />}
        {batchImportOpen && <BatchImportModal />}
      </Suspense>

      {/* Dependency-Aware Cascade Deletion Confirmation Dialog */}
      {pendingDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="cascade-delete-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t.explorer.confirmDeleteTitle}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.explorer.confirmDeleteBody}{' '}
              <strong data-testid="cascade-delete-count" className="font-mono-math text-rose-600 dark:text-rose-400">
                {pendingAffectedCount}
              </strong>
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="cascade-delete-cancel"
                onClick={() => setPendingDeleteId(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {t.explorer.cancelBtn}
              </button>
              <button
                type="button"
                data-testid="cascade-delete-confirm"
                onClick={() => {
                  const deleted = deleteObject(pendingDeleteId);
                  if (deleted.includes(useUIStore.getState().selectedId ?? '')) {
                    setSelectedId(null);
                  }
                  setPendingDeleteId(null);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                {t.explorer.confirmDeleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
