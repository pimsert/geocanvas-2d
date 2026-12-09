import { useEffect, useRef } from 'react';
import { CommandBar } from '../components/CommandBar';
import { GeometryBoard } from '../components/GeometryBoard';
import { Header } from '../components/Header';
import { ObjectExplorer } from '../components/ObjectExplorer';
import { PropertiesInspector } from '../components/PropertiesInspector';
import { StatusBar } from '../components/StatusBar';
import { Toolbar } from '../components/Toolbar';
import type { GeometryEngine } from '../geometry/engine/GeometryEngine';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';
import { ToolController } from '../tools/toolController';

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

  const getCascadeDeleteIds = useDocumentStore((s) => s.getCascadeDeleteIds);
  const deleteObject = useDocumentStore((s) => s.deleteObject);
  const t = MESSAGES[locale];

  // Sync dark mode class and document lang attribute
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // Trigger board resize when side panels open/close
  useEffect(() => {
    const id = window.setTimeout(() => {
      engineRef.current?.resize();
    }, 30);
    return () => window.clearTimeout(id);
  }, [explorerOpen, inspectorOpen]);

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
      <Header onResetViewport={handleResetViewport} />
      <Toolbar />

      <div className="flex-1 flex relative min-h-0 overflow-hidden">
        {explorerOpen && (
          <div className="absolute inset-y-0 left-0 z-20 lg:static lg:z-auto shadow-lg lg:shadow-none">
            <ObjectExplorer />
          </div>
        )}

        <GeometryBoard engineRef={engineRef} toolControllerRef={toolControllerRef} />

        {inspectorOpen && (
          <div className="absolute inset-y-0 right-0 z-20 lg:static lg:z-auto shadow-lg lg:shadow-none">
            <PropertiesInspector />
          </div>
        )}
      </div>

      <CommandBar />
      <StatusBar />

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
