import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { CommandBar } from '../components/CommandBar';
import { DeckPresentationBar } from '../components/DeckPresentationBar';
import { DeckSlideRail } from '../components/DeckSlideRail';
import { GeometryBoard } from '../components/GeometryBoard';
import { Header } from '../components/Header';
import { isUserLockedForBulkDelete, ObjectContextMenu } from '../components/ObjectContextMenu';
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
import { subscribeCrossTabSync, runBackgroundAutosave, useProjectStore } from '../stores/projectStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';
import { triggerSmartSave } from '../stores/saveWorkflow';
import { addCurrentGeometryToDeck, switchWorkspace } from '../stores/workspaceManager';
import { ToolController } from '../tools/toolController';
import { cancelConstructionAndSwitchToSelect } from '../tools/toolSession';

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

function isVisibleFocusable(el: HTMLElement | null): el is HTMLElement {
  if (!el || !el.isConnected || el === document.body) return false;
  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return false;
  return el.offsetParent !== null || el.getClientRects().length > 0;
}

/**
 * UAT-R02: Deterministic focus restoration that prefers the original invoker
 * when still mounted, falls back to the caller-specified stable trigger or
 * active modal control, and never leaves focus stranded on document.body.
 */
function restoreLogicalFocus(
  primaryEl: HTMLElement | null,
  primarySelector?: string | null,
  fallbackSelector?: string | null
): void {
  if (isVisibleFocusable(primaryEl)) {
    primaryEl.focus();
    return;
  }
  const selectors: string[] = [];
  if (primarySelector) selectors.push(primarySelector);
  if (fallbackSelector) selectors.push(fallbackSelector);
  if (useProjectStore.getState().libraryOpen) {
    selectors.push('[data-testid="library-tab-templates"]', '[data-testid="btn-close-library"]');
  } else {
    selectors.push('[data-testid="btn-demos"]', '[data-testid="command-input"]');
  }
  for (const sel of selectors) {
    const candidate = document.querySelector<HTMLElement>(sel);
    if (isVisibleFocusable(candidate)) {
      candidate.focus();
      return;
    }
  }
}

export function App() {
  const engineRef = useRef<GeometryEngine | null>(null);
  const toolControllerRef = useRef<ToolController>(new ToolController());
  const guardDialogRef = useRef<HTMLDivElement | null>(null);
  const guardPrevFocusRef = useRef<HTMLElement | null>(null);
  const [guardActionBusy, setGuardActionBusy] = useState(false);

  const theme = useUIStore((s) => s.theme);
  const locale = useUIStore((s) => s.locale);
  const explorerOpen = useUIStore((s) => s.explorerOpen);
  const inspectorOpen = useUIStore((s) => s.inspectorOpen);
  const pendingDeleteId = useUIStore((s) => s.pendingDeleteId);
  const setPendingDeleteId = useUIStore((s) => s.setPendingDeleteId);
  const pendingDeleteIds = useUIStore((s) => s.pendingDeleteIds);
  const setPendingDeleteIds = useUIStore((s) => s.setPendingDeleteIds);
  const clearSelection = useUIStore((s) => s.clearSelection);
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
  const autosaveSuspended = useUIStore((s) => s.autosaveSuspended);
  const batchImportOpen = useUIStore((s) => s.batchImportOpen);
  const pendingGuardAction = useUIStore((s) => s.pendingGuardAction);
  const setPendingGuardAction = useUIStore((s) => s.setPendingGuardAction);

  const getCascadeDeleteIds = useDocumentStore((s) => s.getCascadeDeleteIds);
  const getMultiCascadeDeleteIds = useDocumentStore((s) => s.getMultiCascadeDeleteIds);
  const deleteObject = useDocumentStore((s) => s.deleteObject);
  const deleteMultipleObjects = useDocumentStore((s) => s.deleteMultipleObjects);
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

  // Debounced autosave + crash recovery draft snapshot
  // UAT-R01: Suspended while an Unsaved Changes Guard, Unified Save Modal, or
  // example-launch transaction is active; releases and resumes cleanly on Cancel/Escape.
  useEffect(() => {
    if (activeWorkspace !== 'geometry') return;
    if (currentRevision <= lastSavedRevision) return;
    if (autosaveSuspended || pendingGuardAction !== null || unifiedSaveOpen) return;

    const draftTimer = window.setTimeout(() => {
      const ui = useUIStore.getState();
      if (
        ui.activeWorkspace !== 'geometry' ||
        ui.autosaveSuspended ||
        ui.pendingGuardAction !== null ||
        ui.unifiedSaveOpen
      ) {
        return;
      }
      void useProjectStore.getState().saveDraftSnapshot(useDocumentStore.getState().document);
    }, 600);

    const autosaveTimer = window.setTimeout(() => {
      void runBackgroundAutosave(useDocumentStore.getState().document);
    }, 1800);

    return () => {
      window.clearTimeout(draftTimer);
      window.clearTimeout(autosaveTimer);
    };
  }, [
    activeWorkspace,
    currentRevision,
    lastSavedRevision,
    dbRevision,
    autosaveSuspended,
    pendingGuardAction,
    unifiedSaveOpen,
  ]);

  // Warn before closing/reloading tab if Geometry Studio or active Lesson Deck has unsaved changes
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const ps = useProjectStore.getState();
      const ds = useDeckStore.getState();
      const geomDirty = ps.currentRevision > ps.lastSavedRevision && Object.keys(useDocumentStore.getState().document.objects).length > 0;
      const deckDirty = ds.activeDeck !== null && ds.saveStatus === 'unsaved';
      if (geomDirty || deckDirty) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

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

  // H07 / UAT-R02: Deterministic focus management & restoration for Unsaved Changes Guard dialog
  useEffect(() => {
    if (!pendingGuardAction) {
      return;
    }
    const prevEl =
      document.activeElement instanceof HTMLElement && document.activeElement !== document.body
        ? document.activeElement
        : null;
    guardPrevFocusRef.current = prevEl;
    const primarySelector = pendingGuardAction.returnFocusSelector ?? null;
    const fallbackSelector = pendingGuardAction.returnFocusFallbackSelector ?? null;

    const frame = window.requestAnimationFrame(() => {
      guardDialogRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      // UAT-R02.3: If Guard transitioned into UnifiedSaveModal, do not steal focus from it.
      if (useUIStore.getState().unifiedSaveOpen) {
        return;
      }
      window.requestAnimationFrame(() => {
        const ui = useUIStore.getState();
        if (ui.unifiedSaveOpen || ui.pendingGuardAction) {
          return;
        }
        restoreLogicalFocus(guardPrevFocusRef.current, primarySelector, fallbackSelector);
      });
    };
  }, [pendingGuardAction]);

  // Global keyboard shortcuts (capture phase so Ctrl+S / Ctrl+Shift+S are intercepted BEFORE browser Save Webpage!)
  useEffect(() => {
    let saveInFlight = false;
    const onKeyDown = (e: KeyboardEvent) => {
      // Intercept Ctrl+S / Cmd+S and Ctrl+Shift+S / Cmd+Shift+S EVEN when focus is inside inputs/textareas/notes/dialogs
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key.toLowerCase() === 's' || e.code === 'KeyS')) {
        e.preventDefault();
        e.stopPropagation();
        const ui = useUIStore.getState();
        // V-R01: Never allow global Ctrl+S / Ctrl+Shift+S to bypass an active Guard,
        // suspended Autosave transaction, or transaction-scoped UnifiedSaveModal.
        if (
          ui.pendingGuardAction !== null ||
          ui.autosaveSuspended ||
          ui.unifiedSaveRequestId !== null
        ) {
          return;
        }
        if (e.repeat || saveInFlight) return;
        saveInFlight = true;
        const mode = e.shiftKey ? 'save_as' : 'save';
        void triggerSmartSave(mode).finally(() => {
          saveInFlight = false;
        });
        return;
      }

      const target = e.target as HTMLElement | null;
      if (e.key === 'Escape') {
        const ui = useUIStore.getState();
        if (ui.pickingCircleRadiusForCenter) {
          e.preventDefault();
          cancelConstructionAndSwitchToSelect(toolControllerRef.current, engineRef.current);
          return;
        }
      }

      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      if (e.key === 'Escape') {
        const ui = useUIStore.getState();
        if (ui.presentationMode) return;
        if (ui.pendingGuardAction) {
          e.preventDefault();
          e.stopPropagation();
          const cancel = ui.pendingGuardAction.onCancel;
          ui.setPendingGuardAction(null);
          cancel?.();
          return;
        }
        if (ui.pendingDeleteId || ui.pendingDeleteIds) {
          ui.setPendingDeleteId(null);
          ui.setPendingDeleteIds(null);
          return;
        }
        // Preserve modal/popover/context-menu dismissal order before canvas Escape actions
        if (
          ui.pendingToolParam ||
          ui.contextMenu ||
          ui.unifiedSaveOpen ||
          ui.batchImportOpen ||
          ui.exportDialogOpen ||
          ui.helpOpen ||
          useProjectStore.getState().libraryOpen ||
          useDeckStore.getState().deckModalOpen
        ) {
          return;
        }
        if (ui.activeTool !== 'select' || toolControllerRef.current.hasInProgressStep()) {
          e.preventDefault();
          cancelConstructionAndSwitchToSelect(toolControllerRef.current, engineRef.current);
        } else if (ui.selectedIds.length > 0) {
          ui.clearSelection();
        }
        return;
      }

      // H07: Block background destructive keyboard actions while Unsaved Changes Guard or Save Modal is active
      {
        const ui = useUIStore.getState();
        if (ui.pendingGuardAction || ui.unifiedSaveOpen) {
          if (e.key === 'Tab' && ui.pendingGuardAction && guardDialogRef.current) {
            const buttons = Array.from(
              guardDialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')
            );
            if (buttons.length > 0) {
              const first = buttons[0]!;
              const last = buttons[buttons.length - 1]!;
              if (e.shiftKey && (document.activeElement === first || document.activeElement === guardDialogRef.current)) {
                e.preventDefault();
                last.focus();
              } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
              }
            }
          }
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'a') {
        const ui = useUIStore.getState();
        if (
          !ui.presentationMode &&
          !ui.unifiedSaveOpen &&
          !ui.batchImportOpen &&
          !ui.exportDialogOpen &&
          !ui.helpOpen &&
          !useProjectStore.getState().libraryOpen &&
          !useDeckStore.getState().deckModalOpen
        ) {
          e.preventDefault();
          const doc = useDocumentStore.getState().document;
          const visibleIds = doc.constructionOrder.filter((id) => doc.objects[id]?.visible);
          ui.setSelectedIds(visibleIds);
          return;
        }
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

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        if (useUIStore.getState().activeWorkspace === 'deck') {
          useDeckStore.getState().setDeckModalOpen(true);
        } else {
          useProjectStore.getState().setLibraryOpen(true);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (useUIStore.getState().activeWorkspace === 'deck') {
          useDeckStore.getState().setDeckModalOpen(true);
        } else {
          useProjectStore.getState().setLibraryOpen(true);
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        const ui = useUIStore.getState();
        if (ui.selectedIds.length > 1) {
          e.preventDefault();
          const doc = useDocumentStore.getState().document;
          const deletable = ui.selectedIds.filter((id) => {
            const obj = doc.objects[id];
            return Boolean(obj) && !isUserLockedForBulkDelete(obj!);
          });
          if (deletable.length === 0) return;
          const cascadeIds = useDocumentStore.getState().getMultiCascadeDeleteIds(deletable);
          const delSet = new Set(deletable);
          const hasExtraDependents = cascadeIds.some((cid) => !delSet.has(cid));
          if (hasExtraDependents) {
            ui.setPendingDeleteIds(deletable);
          } else {
            useDocumentStore.getState().deleteMultipleObjects(deletable);
            ui.clearSelection();
          }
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

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [setActiveTool]);

  const handleResetViewport = () => {
    useDocumentStore.getState().resetViewportState();
    engineRef.current?.resetViewport();
  };

  const pendingAffectedCount = pendingDeleteId
    ? getCascadeDeleteIds(pendingDeleteId).length
    : pendingDeleteIds && pendingDeleteIds.length > 0
      ? getMultiCascadeDeleteIds(pendingDeleteIds).length
      : 0;
  const hasPendingDelete = Boolean(pendingDeleteId || (pendingDeleteIds && pendingDeleteIds.length > 0));
  const isDeckEmptyState = !presentationMode && activeWorkspace === 'deck' && !activeDeck;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {!presentationMode && <Header onResetViewport={handleResetViewport} />}
      {!presentationMode && !isDeckEmptyState && <ProjectBanners />}
      {!presentationMode && !isDeckEmptyState && <Toolbar />}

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

      {isDeckEmptyState ? (
        <main
          data-testid="deck-workspace-empty"
          className="flex-1 flex items-center justify-center p-6 overflow-y-auto bg-slate-50 dark:bg-slate-950"
        >
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                Lesson Deck Studio
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                {locale === 'th' ? 'เริ่มต้นจัดการชุดสื่อการสอน' : 'Get Started with Lesson Deck Studio'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {locale === 'th'
                  ? 'สร้างชุดสื่อการสอนใหม่ เปิดชุดสื่อที่มีอยู่ หรือนำเข้าไฟล์หลายไฟล์ (.ggb / .thaigeo) เป็นสไลด์ เมื่อเลือกสไลด์แล้วพื้นที่แก้ไขเรขาคณิตจะเปิดขึ้นโดยอัตโนมัติ งานใน Geometry Studio ของคุณถูกเก็บรักษาไว้อย่างปลอดภัย'
                  : 'Create a new lesson deck, open an existing deck, or batch import (.ggb / .thaigeo) files as slides. The geometry editor appears automatically once a deck slide is open. Your Geometry Studio work is safely preserved.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <button
                type="button"
                data-testid="deck-empty-create"
                onClick={() => void addCurrentGeometryToDeck(locale === 'th' ? 'ชุดสื่อการสอนใหม่' : 'New Lesson Deck')}
                className="flex flex-col items-start text-left p-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition cursor-pointer"
              >
                <span className="font-semibold text-sm">
                  {locale === 'th' ? '+ สร้างชุดสื่อใหม่จากรูปปัจจุบัน' : '+ Create Deck from Current Figure'}
                </span>
                <span className="text-[11px] text-indigo-100 mt-1">
                  {locale === 'th'
                    ? 'นำรูปเรขาคณิตจาก Geometry Studio มาเป็นสไลด์แรก'
                    : 'Use your Geometry Studio figure as Slide 1'}
                </span>
              </button>

              <button
                type="button"
                data-testid="deck-empty-create-blank"
                onClick={() =>
                  void useDeckStore.getState().createDeck(
                    locale === 'th' ? 'ชุดสื่อการสอนใหม่' : 'New Lesson Deck',
                    false
                  )
                }
                className="flex flex-col items-start text-left p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  {locale === 'th' ? '+ สร้างชุดสื่อว่างใหม่' : '+ Create Blank Lesson Deck'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {locale === 'th' ? 'เริ่มจากสไลด์เปล่า 1 สไลด์' : 'Start with a single empty slide'}
                </span>
              </button>

              <button
                type="button"
                data-testid="deck-empty-open-manager"
                onClick={() => useDeckStore.getState().setDeckModalOpen(true)}
                className="flex flex-col items-start text-left p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  {locale === 'th' ? 'เปิดคลังชุดสื่อ / .thaigeodeck' : 'Open Deck Library / .thaigeodeck'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {locale === 'th'
                    ? 'เปิดชุดสื่อจากเบราว์เซอร์หรือไฟล์ .thaigeodeck'
                    : 'Reopen saved decks or import a .thaigeodeck file'}
                </span>
              </button>

              <button
                type="button"
                data-testid="deck-empty-batch-import"
                onClick={() => useUIStore.getState().setBatchImportOpen(true)}
                className="flex flex-col items-start text-left p-4 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition cursor-pointer"
              >
                <span className="font-semibold text-sm text-indigo-700 dark:text-indigo-300">
                  {locale === 'th' ? 'นำเข้าหลายไฟล์ (.ggb / .thaigeo)' : 'Batch Import (.ggb / .thaigeo)'}
                </span>
                <span className="text-[11px] text-indigo-600/80 dark:text-indigo-300/80 mt-1">
                  {locale === 'th' ? '1 ไฟล์ = 1 สไลด์ พร้อมจัดลำดับก่อนสร้าง Deck' : '1 file = 1 slide with reorder & rename'}
                </span>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                {locale === 'th'
                  ? 'ต้องการแก้ไขรูปเรขาคณิตเดี่ยวต่อ?'
                  : 'Need to keep editing your standalone figure?'}
              </span>
              <button
                type="button"
                data-testid="deck-empty-back-geometry"
                onClick={() => switchWorkspace('geometry')}
                className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {locale === 'th' ? 'กลับไป Geometry Studio' : 'Return to Geometry Studio'}
              </button>
            </div>
          </div>
        </main>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 flex relative min-h-0 overflow-hidden">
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

          {/* Phase A4.3: Horizontal Lesson Deck Filmstrip below Canvas */}
          {!presentationMode && activeWorkspace === 'deck' && activeDeck && <DeckSlideRail />}
        </div>
      )}

      {presentationMode && activeDeck && <DeckPresentationBar engineRef={engineRef} />}

      {!presentationMode && !isDeckEmptyState && <CommandBar />}
      {!presentationMode && !isDeckEmptyState && <StatusBar />}
      <Suspense fallback={null}>
        {libraryOpen && <ProjectLibraryModal onResetViewport={handleResetViewport} />}
        {deckModalOpen && <LessonDeckModal />}
        {exportDialogOpen && <ExportFigureModal />}
        {helpOpen && !presentationMode && <QuickHelpModal />}
        {unifiedSaveOpen && <UnifiedSaveModal />}
        {batchImportOpen && <BatchImportModal />}
      </Suspense>

      {/* Phase A4.2 / A8.3a: Unsaved Changes Guard (Save / Discard / Cancel) */}
      {pendingGuardAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-guard-title"
          data-testid="unsaved-guard-modal"
          data-target-scope={pendingGuardAction.targetScope ?? 'active'}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
        >
          <div
            ref={guardDialogRef}
            tabIndex={-1}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-5 space-y-4 text-xs focus:outline-none"
          >
            <h3 id="unsaved-guard-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {locale === 'th' ? 'มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก' : 'Unsaved Changes'}
            </h3>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {pendingGuardAction.detail ??
                (locale === 'th'
                  ? `คุณต้องการบันทึกงานก่อนดำเนินการ "${pendingGuardAction.label}" หรือไม่?`
                  : `Do you want to save your changes before "${pendingGuardAction.label}"?`)}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={guardActionBusy}
                data-testid="unsaved-guard-cancel"
                onClick={() => {
                  if (guardActionBusy) return;
                  const cancel = pendingGuardAction.onCancel;
                  setPendingGuardAction(null);
                  cancel?.();
                }}
                className="px-3 py-1.5 rounded-lg font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {locale === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={guardActionBusy}
                data-testid="unsaved-guard-discard"
                onClick={() => {
                  if (guardActionBusy) return;
                  const discard = pendingGuardAction.onDiscard;
                  setPendingGuardAction(null);
                  discard();
                }}
                className="px-3 py-1.5 rounded-lg font-medium border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-50 cursor-pointer"
              >
                {locale === 'th' ? 'ไม่บันทึก' : 'Discard'}
              </button>
              <button
                type="button"
                disabled={guardActionBusy}
                data-testid="unsaved-guard-save"
                onClick={() => {
                  if (guardActionBusy) return;
                  if (pendingGuardAction.onSave) {
                    setGuardActionBusy(true);
                    void Promise.resolve(pendingGuardAction.onSave()).finally(() => {
                      setGuardActionBusy(false);
                    });
                  } else {
                    setPendingGuardAction(null);
                    void triggerSmartSave('save');
                  }
                }}
                className="px-3 py-1.5 rounded-lg font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white cursor-pointer"
              >
                {locale === 'th' ? 'บันทึก' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Phase A4.4: Object Context Menu (Canvas & Explorer) */}
      <ObjectContextMenu />

      {/* Dependency-Aware Cascade Deletion Confirmation Dialog */}
      {hasPendingDelete && (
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
                onClick={() => {
                  setPendingDeleteId(null);
                  setPendingDeleteIds(null);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {t.explorer.cancelBtn}
              </button>
              <button
                type="button"
                data-testid="cascade-delete-confirm"
                onClick={() => {
                  if (pendingDeleteIds && pendingDeleteIds.length > 0) {
                    deleteMultipleObjects(pendingDeleteIds);
                    clearSelection();
                    setPendingDeleteIds(null);
                  } else if (pendingDeleteId) {
                    const deleted = deleteObject(pendingDeleteId);
                    if (deleted.includes(useUIStore.getState().selectedId ?? '')) {
                      setSelectedId(null);
                    }
                    setPendingDeleteId(null);
                  }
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
