import { useEffect, useRef, useState } from 'react';
import { Check, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { JSXGraphAdapter } from '../geometry/adapters/jsxgraph/JSXGraphAdapter';
import type { GeometryEngine } from '../geometry/engine/GeometryEngine';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';
import { ToolController } from '../tools/toolController';
import { DraggableLabelsOverlay } from './DraggableLabelsOverlay';

interface GeometryBoardProps {
  engineRef: React.MutableRefObject<GeometryEngine | null>;
  toolControllerRef: React.MutableRefObject<ToolController>;
}

export function GeometryBoard({ engineRef, toolControllerRef }: GeometryBoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const document = useDocumentStore((s) => s.document);
  const selectedId = useUIStore((s) => s.selectedId);
  const activeTool = useUIStore((s) => s.activeTool);
  const theme = useUIStore((s) => s.theme);
  const locale = useUIStore((s) => s.locale);
  const toolStepHintOverride = useUIStore((s) => s.toolStepHintOverride);
  const canFinishPolygon = useUIStore((s) => s.canFinishPolygon);
  const hasInProgressStep = useUIStore((s) => s.hasInProgressStep);
  const invalidFeedback = useUIStore((s) => s.invalidFeedback);
  const playbackVisibleIds = useUIStore((s) => s.playbackVisibleIds);
  const hideAuxiliaryInPresentation = useUIStore((s) => s.hideAuxiliaryInPresentation);

  const draggingId = useRuntimeStore((s) => s.draggingId);
  const preview = useRuntimeStore((s) => s.preview);
  const transientOverrides = useRuntimeStore((s) => s.transientOverrides);
  const boundingBox = useRuntimeStore((s) => s.boundingBox);

  const [boardSize, setBoardSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      setBoardSize({ width: el.clientWidth, height: el.clientHeight });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const t = MESSAGES[locale];

  // Mount / dispose JSXGraphAdapter cleanly once per mount (React StrictMode safe)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const adapter = new JSXGraphAdapter({
      onBoardClick: (world, hitObjectId) => {
        const ui = useUIStore.getState();
        const docState = useDocumentStore.getState();
        const result = toolControllerRef.current.handleClick({
          world,
          hitObjectId,
          doc: docState.document,
          locale: ui.locale,
          circleRadius: ui.circleRadiusInput,
          regularSides: ui.regularSidesInput,
          regularOrientation: ui.regularOrientationInput,
          textContent: ui.textInput,
          textContentType: ui.textContentTypeInput,
          markerCount: ui.markerCountInput,
          rotateAngleExpr: ui.rotateAngleInput,
          dilateFactorExpr: ui.dilateFactorInput,
        });

        if (result.commitItems && result.commitItems.length > 0) {
          docState.commitBatchCreate(result.commitItems, result.commitDescription);
        }
        if (result.selectId !== undefined) {
          ui.setSelectedId(result.selectId);
        }
        useRuntimeStore.getState().setPreview(result.preview);
        ui.setToolStepState({
          hint: result.hint,
          canFinishPolygon: result.canFinishPolygon,
          hasInProgressStep: result.hasInProgressStep,
        });
        ui.setInvalidFeedback(result.invalidMessage ?? null);
      },
      onSelectObject: (id) => {
        useUIStore.getState().setSelectedId(id);
      },
      onHoverObject: (id) => {
        useRuntimeStore.getState().setHoveredId(id);
      },
      onDragMove: (id, coords, override) => {
        useRuntimeStore.getState().setDragging(id, coords, override);
      },
      onDragEndFree: (id, from, to) => {
        useDocumentStore.getState().commitMovePoint(id, from, to);
        useRuntimeStore.getState().setDragging(null);
      },
      onDragEndConstrained: (id, fromParam, toParam, fromEdge, toEdge) => {
        useDocumentStore
          .getState()
          .commitMoveConstrainedPoint(id, fromParam, toParam, fromEdge, toEdge);
        useRuntimeStore.getState().setDragging(null);
      },
      onDragCancel: () => {
        useRuntimeStore.getState().setDragging(null);
      },
      onPointerMove: (coords) => {
        useRuntimeStore.getState().setPointerCoords(coords);
        if (coords && toolControllerRef.current.hasInProgressStep()) {
          const ui = useUIStore.getState();
          const nextPreview = toolControllerRef.current.handlePointerMove(coords, {
            doc: useDocumentStore.getState().document,
            locale: ui.locale,
            circleRadius: ui.circleRadiusInput,
            regularSides: ui.regularSidesInput,
            regularOrientation: ui.regularOrientationInput,
            textContent: ui.textInput,
          });
          useRuntimeStore.getState().setPreview(nextPreview);
        }
      },
      onEvaluationsUpdated: (evals) => {
        useRuntimeStore.getState().setEvaluations(evals);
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
  }, [engineRef, toolControllerRef]);

  // Synchronize document & selection without recreating the board
  useEffect(() => {
    engineRef.current?.syncDocument(document, selectedId);
  }, [document, selectedId, engineRef]);

  // Synchronize transient slider overrides without recreating the board or flooding history
  useEffect(() => {
    engineRef.current?.syncTransientOverrides(transientOverrides);
  }, [transientOverrides, engineRef]);

  // Synchronize non-destructive playback & presentation visibility overrides
  useEffect(() => {
    engineRef.current?.setDisplayOverrides({
      playbackVisibleIds,
      hideAuxiliary: hideAuxiliaryInPresentation,
    });
  }, [playbackVisibleIds, hideAuxiliaryInPresentation, engineRef]);

  // Synchronize active tool & clear unfinished steps on switch
  useEffect(() => {
    toolControllerRef.current.setTool(activeTool);
    engineRef.current?.setActiveTool(activeTool);
    useRuntimeStore.getState().setPreview(null);
  }, [activeTool, engineRef, toolControllerRef]);

  // Synchronize transient construction preview
  useEffect(() => {
    engineRef.current?.setPreview(preview);
  }, [preview, engineRef]);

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

  const handleFinishPolygon = () => {
    const res = toolControllerRef.current.finishPolygon(useDocumentStore.getState().document);
    if (res.commitItems && res.commitItems.length > 0) {
      useDocumentStore.getState().commitBatchCreate(res.commitItems, res.commitDescription);
    }
    if (res.selectId !== undefined) {
      useUIStore.getState().setSelectedId(res.selectId);
    }
    useRuntimeStore.getState().setPreview(null);
    useUIStore.getState().setToolStepState({
      hint: null,
      canFinishPolygon: false,
      hasInProgressStep: false,
    });
  };

  const handleCancelStep = () => {
    toolControllerRef.current.cancel();
    useRuntimeStore.getState().setPreview(null);
    useUIStore.getState().setToolStepState({
      hint: null,
      canFinishPolygon: false,
      hasInProgressStep: false,
    });
    useUIStore.getState().setInvalidFeedback(null);
  };

  const hintText = draggingId
    ? t.hints.dragging
    : toolStepHintOverride ?? t.hints[activeTool];

  return (
    <main className="flex-1 relative min-w-0 min-h-0 bg-white dark:bg-slate-950 overflow-hidden">
      <div
        ref={containerRef}
        id="thaigeo-board-canvas"
        data-testid="geometry-board"
        className={`thaigeo-board w-full h-full ${
          activeTool === 'select' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
        }`}
      />

      {/* GeoGebra-style Draggable & LaTeX Mathematical Labels Overlay (Phase A4) */}
      <DraggableLabelsOverlay
        boardWidth={boardSize.width}
        boardHeight={boardSize.height}
        bbox={boundingBox}
      />

      {/* Contextual tool instruction pill placed at bottom-left (fixes Phase 1 Y-axis +8 overlap) */}
      <div
        data-testid="tool-hint"
        className="absolute bottom-3 left-3 z-10 max-w-[calc(100%-10rem)] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/85 dark:bg-slate-800/95 text-white text-xs shadow-md backdrop-blur-xs"
      >
        <span className="truncate">{hintText}</span>
        {canFinishPolygon && (
          <button
            type="button"
            data-testid="btn-finish-polygon"
            onClick={handleFinishPolygon}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>{t.tools.finishPolygon}</span>
          </button>
        )}
        {hasInProgressStep && (
          <button
            type="button"
            data-testid="btn-cancel-step"
            onClick={handleCancelStep}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-white text-[11px] shrink-0 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>{t.tools.cancelStep}</span>
          </button>
        )}
      </div>

      {/* Invalid selection feedback toast */}
      {invalidFeedback && (
        <div
          data-testid="invalid-feedback"
          role="alert"
          className="absolute bottom-14 left-3 z-10 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium shadow-md"
        >
          {invalidFeedback}
        </div>
      )}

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
