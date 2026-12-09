import { useEffect, useRef } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { JSXGraphAdapter } from '../geometry/adapters/jsxgraph/JSXGraphAdapter';
import type { GeometryEngine } from '../geometry/engine/GeometryEngine';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';

interface GeometryBoardProps {
  engineRef: React.MutableRefObject<GeometryEngine | null>;
}

export function GeometryBoard({ engineRef }: GeometryBoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const document = useDocumentStore((s) => s.document);
  const selectedId = useUIStore((s) => s.selectedId);
  const activeTool = useUIStore((s) => s.activeTool);
  const theme = useUIStore((s) => s.theme);
  const locale = useUIStore((s) => s.locale);
  const draggingId = useRuntimeStore((s) => s.draggingId);

  const t = MESSAGES[locale];

  // Mount / dispose JSXGraphAdapter cleanly once per mount (React StrictMode safe)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const adapter = new JSXGraphAdapter({
      onCreateFreePoint: (x, y) => {
        const pt = useDocumentStore.getState().createFreePoint(x, y);
        useUIStore.getState().setSelectedId(pt.id);
      },
      onSelectObject: (id) => {
        useUIStore.getState().setSelectedId(id);
      },
      onDragMove: (id, coords) => {
        useRuntimeStore.getState().setDragging(id, coords);
      },
      onDragEnd: (id, from, to) => {
        useDocumentStore.getState().commitMovePoint(id, from, to);
        useRuntimeStore.getState().setDragging(null);
      },
      onDragCancel: () => {
        useRuntimeStore.getState().setDragging(null);
      },
      onPointerMove: (coords) => {
        useRuntimeStore.getState().setPointerCoords(coords);
      },
      onViewportChange: (bbox, zoomPercent, axisScaleRatio) => {
        useRuntimeStore.getState().setViewportMetrics(bbox, zoomPercent, axisScaleRatio);
      },
    });

    const initialDoc = useDocumentStore.getState().document;
    const initialTheme = useUIStore.getState().theme;
    const initialTool = useUIStore.getState().activeTool;

    adapter.mount(el, initialDoc, initialTheme);
    adapter.setActiveTool(initialTool);
    engineRef.current = adapter;
    useRuntimeStore.getState().setBoardReady(true);

    return () => {
      adapter.dispose();
      engineRef.current = null;
      useRuntimeStore.getState().setBoardReady(false);
    };
  }, [engineRef]);

  // Synchronize document & selection without recreating the board
  useEffect(() => {
    engineRef.current?.syncDocument(document, selectedId);
  }, [document, selectedId, engineRef]);

  // Synchronize active tool
  useEffect(() => {
    engineRef.current?.setActiveTool(activeTool);
  }, [activeTool, engineRef]);

  // Synchronize theme
  useEffect(() => {
    engineRef.current?.setTheme(theme);
  }, [theme, engineRef]);

  // Synchronize axes & grid visibility
  useEffect(() => {
    engineRef.current?.setAxesVisible(document.viewport.showAxes);
  }, [document.viewport.showAxes, engineRef]);

  useEffect(() => {
    engineRef.current?.setGridVisible(document.viewport.showGrid);
  }, [document.viewport.showGrid, engineRef]);

  const hintText = draggingId
    ? t.hints.dragging
    : activeTool === 'point'
      ? t.hints.point
      : t.hints.select;

  return (
    <main className="flex-1 relative min-w-0 min-h-0 bg-white dark:bg-slate-950 overflow-hidden">
      <div
        ref={containerRef}
        id="thaigeo-board-canvas"
        data-testid="geometry-board"
        className={`thaigeo-board w-full h-full ${
          activeTool === 'point' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Contextual tool instruction pill */}
      <div
        data-testid="tool-hint"
        className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-10 max-w-[92%] px-3.5 py-1.5 rounded-full bg-slate-900/85 dark:bg-slate-800/90 text-white text-xs shadow-md backdrop-blur-xs truncate"
      >
        {hintText}
      </div>

      {/* Floating Viewport Controls */}
      <div className="absolute bottom-3 right-3 z-10 flex items-center bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm p-1 gap-0.5">
        <button
          type="button"
          onClick={() => engineRef.current?.zoomIn()}
          title={t.viewport.zoomIn}
          aria-label={t.viewport.zoomIn}
          data-testid="btn-zoom-in"
          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => engineRef.current?.zoomOut()}
          title={t.viewport.zoomOut}
          aria-label={t.viewport.zoomOut}
          data-testid="btn-zoom-out"
          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
        <button
          type="button"
          onClick={() => engineRef.current?.resetViewport()}
          title={t.viewport.reset}
          aria-label={t.viewport.reset}
          data-testid="btn-reset-viewport"
          className="px-2 h-7 flex items-center gap-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span className="hidden sm:inline">{t.viewport.reset}</span>
        </button>
      </div>
    </main>
  );
}
