import { useEffect, useRef, useState } from 'react';
import { Axis3D, Check, Grid3X3, Magnet, Minus, PanelLeftOpen, PanelRightOpen, Plus, RotateCcw, X } from 'lucide-react';
import { JSXGraphAdapter } from '../geometry/adapters/jsxgraph/JSXGraphAdapter';
import type { GeometryEngine } from '../geometry/engine/GeometryEngine';
import { MESSAGES } from '../i18n/messages';
import { useDocumentStore } from '../stores/documentStore';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';
import { ToolController } from '../tools/toolController';
import { cancelConstructionAndSwitchToSelect, clearConstructionSession } from '../tools/toolSession';
import { buildDynamicCircleFromLinearOrEdge } from '../geometry/constructions/parameterConstructions';
import { isEffectiveLinear, isEffectivePolygon } from '../geometry/model/document';
import { DraggableLabelsOverlay } from './DraggableLabelsOverlay';
import { ToolParameterDialog } from './ToolParameterDialog';

interface GeometryBoardProps {
  engineRef: React.MutableRefObject<GeometryEngine | null>;
  toolControllerRef: React.MutableRefObject<ToolController>;
}

export function GeometryBoard({ engineRef, toolControllerRef }: GeometryBoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const marqueeRef = useRef<{
    startClientX: number;
    startClientY: number;
    additive: boolean;
  } | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const document = useDocumentStore((s) => s.document);
  const setAxesVisible = useDocumentStore((s) => s.setAxesVisible);
  const setGridVisible = useDocumentStore((s) => s.setGridVisible);
  const setSnapToGrid = useDocumentStore((s) => s.setSnapToGrid);
  const selectedId = useUIStore((s) => s.selectedId);
  const selectedIds = useUIStore((s) => s.selectedIds);
  const activeTool = useUIStore((s) => s.activeTool);
  const theme = useUIStore((s) => s.theme);
  const locale = useUIStore((s) => s.locale);
  const presentationMode = useUIStore((s) => s.presentationMode);
  const explorerOpen = useUIStore((s) => s.explorerOpen);
  const inspectorOpen = useUIStore((s) => s.inspectorOpen);
  const toggleExplorer = useUIStore((s) => s.toggleExplorer);
  const toggleInspector = useUIStore((s) => s.toggleInspector);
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
      onBoardClick: (world, hitObjectId, modifiers) => {
        const ui = useUIStore.getState();
        if (ui.activeTool === 'select' && modifiers?.ctrlOrMeta) {
          if (hitObjectId) {
            ui.toggleSelectedId(hitObjectId);
          }
          return;
        }
        const docState = useDocumentStore.getState();

        // Phase A5.1: Picking a segment or polygon edge on Canvas as dynamic Circle radius
        if (ui.pickingCircleRadiusForCenter) {
          const pickCtx = ui.pickingCircleRadiusForCenter;
          const hitDef = hitObjectId ? docState.document.objects[hitObjectId] : undefined;
          let edgeIndex: number | undefined;
          if (hitDef && !isEffectiveLinear(docState.document, hitDef) && isEffectivePolygon(docState.document, hitDef)) {
            const foundEdge = toolControllerRef.current.findClosestPolygonEdge(
              docState.document,
              hitDef.id,
              world
            );
            if (foundEdge) edgeIndex = foundEdge.edgeIndex;
          }
          if (hitDef && (isEffectiveLinear(docState.document, hitDef) || edgeIndex !== undefined)) {
            const built = buildDynamicCircleFromLinearOrEdge({
              centerId: pickCtx.centerId,
              sourceId: hitDef.id,
              edgeIndex,
              doc: docState.document,
              locale: ui.locale,
              stagedPoints: pickCtx.stagedPoints,
            });
            if (built.ok) {
              docState.commitBatchCreate(built.items, built.description);
              ui.setSelectedId(built.selectId);
              ui.setPickingCircleRadiusForCenter(null);
              ui.setInvalidFeedback(null);
            } else {
              ui.setInvalidFeedback(built.error);
            }
          } else {
            ui.setInvalidFeedback(
              ui.locale === 'th'
                ? 'กรุณาคลิกเลือกส่วนของเส้นตรงหรือด้านของรูปหลายเหลี่ยม'
                : 'Please click a segment or polygon edge for the circle radius'
            );
          }
          return;
        }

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
          useParameterDialog: true,
        });

        if (result.commitItems && result.commitItems.length > 0) {
          docState.commitBatchCreate(result.commitItems, result.commitDescription);
        }
        if (result.requestParam) {
          ui.setPendingToolParam(result.requestParam);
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
        const ui = useUIStore.getState();
        const isEdgePreviewTool =
          ui.activeTool === 'projection' ||
          ui.activeTool === 'perpendicular' ||
          ui.activeTool === 'parallel' ||
          ui.activeTool === 'midpoint' ||
          ui.activeTool === 'perpendicular_bisector';
        if (coords && (toolControllerRef.current.hasInProgressStep() || isEdgePreviewTool)) {
          const hoveredId = useRuntimeStore.getState().hoveredId;
          const nextPreview = toolControllerRef.current.handlePointerMove(coords, {
            doc: useDocumentStore.getState().document,
            hitObjectId: hoveredId,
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
    engineRef.current?.syncDocument(document, selectedId, selectedIds);
  }, [document, selectedId, selectedIds, engineRef]);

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
    clearConstructionSession(toolControllerRef.current);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  useEffect(() => clearLongPress, []);

  const handleBoardContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    const ui = useUIStore.getState();
    if (ui.presentationMode) return;
    if (useRuntimeStore.getState().draggingId) return;

    // Phase A5.4 Case A: Construction tool active (or segment-radius picking active)
    // -> Cancel active construction session, clear staged points/previews/hints,
    //    switch immediately to Select/Move, and suppress both Object & Browser context menus.
    if (ui.activeTool !== 'select' || ui.pickingCircleRadiusForCenter) {
      e.preventDefault();
      e.stopPropagation();
      cancelConstructionAndSwitchToSelect(toolControllerRef.current, engineRef.current);
      return;
    }

    // Phase A5.4 Case B: Select/Move already active -> preserve existing Object/Bulk context menu
    const engine = engineRef.current;
    if (!engine) return;
    const world = engine.screenToWorld(e.clientX, e.clientY);
    const hitId = world ? engine.hitTestWorld(world, false) : null;
    if (hitId) {
      e.preventDefault();
      e.stopPropagation();
      const preserveMulti = ui.selectedIds.length > 1 && ui.selectedIds.includes(hitId);
      if (!preserveMulti) {
        ui.setSelectedId(hitId);
      }
      ui.openContextMenu({
        objectId: hitId,
        x: e.clientX,
        y: e.clientY,
        source: 'canvas',
      });
    } else if (ui.contextMenu) {
      ui.closeContextMenu();
    }
  };

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const ui = useUIStore.getState();
    if (ui.presentationMode) return;

    // Shift + Drag on empty canvas in Select mode -> Marquee Selection (without affecting Pan or Drag Point)
    if (
      e.pointerType !== 'touch' &&
      e.button === 0 &&
      e.shiftKey &&
      ui.activeTool === 'select' &&
      !useRuntimeStore.getState().draggingId
    ) {
      const engine = engineRef.current;
      const world = engine ? engine.screenToWorld(e.clientX, e.clientY) : null;
      const hitId = world && engine ? engine.hitTestWorld(world, false) : null;
      if (!hitId && containerRef.current) {
        e.preventDefault();
        e.stopPropagation();
        marqueeRef.current = {
          startClientX: e.clientX,
          startClientY: e.clientY,
          additive: Boolean(e.ctrlKey || e.metaKey),
        };
        const rect = containerRef.current.getBoundingClientRect();
        setMarqueeRect({
          left: e.clientX - rect.left,
          top: e.clientY - rect.top,
          width: 0,
          height: 0,
        });
        return;
      }
    }

    if (e.pointerType !== 'touch') return;
    clearLongPress();
    const startX = e.clientX;
    const startY = e.clientY;
    longPressStartRef.current = { x: startX, y: startY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      const curUi = useUIStore.getState();
      if (curUi.presentationMode || curUi.activeTool !== 'select' || useRuntimeStore.getState().draggingId) return;
      const engine = engineRef.current;
      if (!engine) return;
      const world = engine.screenToWorld(startX, startY);
      const hitId = world ? engine.hitTestWorld(world, true) : null;
      if (hitId) {
        const preserveMulti = curUi.selectedIds.length > 1 && curUi.selectedIds.includes(hitId);
        if (!preserveMulti) {
          curUi.setSelectedId(hitId);
        }
        curUi.openContextMenu({
          objectId: hitId,
          x: startX,
          y: startY,
          source: 'canvas',
        });
      }
    }, 520);
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (marqueeRef.current && containerRef.current) {
      e.preventDefault();
      const rect = containerRef.current.getBoundingClientRect();
      const x1 = marqueeRef.current.startClientX - rect.left;
      const y1 = marqueeRef.current.startClientY - rect.top;
      const x2 = e.clientX - rect.left;
      const y2 = e.clientY - rect.top;
      setMarqueeRect({
        left: Math.min(x1, x2),
        top: Math.min(y1, y2),
        width: Math.abs(x2 - x1),
        height: Math.abs(y2 - y1),
      });
      return;
    }

    if (!longPressStartRef.current || longPressTimerRef.current === null) return;
    const dx = e.clientX - longPressStartRef.current.x;
    const dy = e.clientY - longPressStartRef.current.y;
    if (dx * dx + dy * dy > 100) {
      clearLongPress();
    }
  };

  const handleBoardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (marqueeRef.current) {
      const m = marqueeRef.current;
      marqueeRef.current = null;
      setMarqueeRect(null);
      const dist = Math.hypot(e.clientX - m.startClientX, e.clientY - m.startClientY);
      if (dist >= 4 && engineRef.current) {
        const w1 = engineRef.current.screenToWorld(m.startClientX, m.startClientY);
        const w2 = engineRef.current.screenToWorld(e.clientX, e.clientY);
        if (w1 && w2) {
          const hits = engineRef.current.hitTestBoxWorld(w1[0], w1[1], w2[0], w2[1]);
          const ui = useUIStore.getState();
          if (m.additive) {
            ui.setSelectedIds([...ui.selectedIds, ...hits]);
          } else {
            ui.setSelectedIds(hits);
          }
        }
      }
      return;
    }
    clearLongPress();
  };

  const handleBoardPointerCancel = () => {
    marqueeRef.current = null;
    setMarqueeRect(null);
    clearLongPress();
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
        onContextMenu={handleBoardContextMenu}
        onPointerDownCapture={handleBoardPointerDown}
        onPointerMove={handleBoardPointerMove}
        onPointerUp={handleBoardPointerUp}
        onPointerCancel={handleBoardPointerCancel}
        className={`thaigeo-board w-full h-full ${
          activeTool === 'select' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
        }`}
      />

      {/* Phase A4.5: Shift+Drag Marquee Selection Box */}
      {marqueeRect && marqueeRect.width > 2 && marqueeRect.height > 2 && (
        <div
          data-testid="marquee-selection-box"
          style={{
            left: marqueeRect.left,
            top: marqueeRect.top,
            width: marqueeRect.width,
            height: marqueeRect.height,
          }}
          className="pointer-events-none absolute z-20 rounded border border-indigo-500 bg-indigo-500/12 border-dashed"
        />
      )}

      {/* GeoGebra-style Draggable & LaTeX Mathematical Labels Overlay (Phase A4) */}
      <DraggableLabelsOverlay
        boardWidth={boardSize.width}
        boardHeight={boardSize.height}
        bbox={boundingBox}
      />

      {/* Phase A4.3: Canvas-edge re-open buttons when Explorer or Inspector are collapsed */}
      {!presentationMode && !explorerOpen && (
        <button
          type="button"
          onClick={toggleExplorer}
          data-testid="btn-toggle-explorer"
          title={t.menus.toggleExplorer}
          aria-label={t.menus.toggleExplorer}
          className="absolute top-3 left-3 z-10 w-8 h-8 flex items-center justify-center rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-sm cursor-pointer"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>
      )}
      {!presentationMode && !inspectorOpen && (
        <button
          type="button"
          onClick={toggleInspector}
          data-testid="btn-toggle-inspector"
          title={t.menus.toggleInspector}
          aria-label={t.menus.toggleInspector}
          className="absolute top-3 right-3 z-10 w-8 h-8 flex items-center justify-center rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-sm cursor-pointer"
        >
          <PanelRightOpen className="w-4 h-4" />
        </button>
      )}

      {/* Contextual tool instruction pill placed at bottom-left (avoids overlap with Floating Canvas Toolbar on mobile) */}
      <div
        data-testid="tool-hint"
        className="absolute bottom-12 sm:bottom-3 left-3 z-10 max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-22rem)] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/85 dark:bg-slate-800/95 text-white text-xs shadow-md backdrop-blur-xs"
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

      {/* Phase A4.1 & A4.6: Floating Canvas Toolbar — hidden completely in Presentation Mode */}
      {!presentationMode && (
        <div
          data-testid="floating-canvas-toolbar"
          role="toolbar"
          aria-label={locale === 'th' ? 'เครื่องมือมุมมองกระดาน' : 'Canvas View Controls'}
          className="absolute bottom-3 right-3 z-10 flex items-center bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 rounded-xl shadow-md backdrop-blur-xs p-1 gap-0.5"
        >
          <button
            type="button"
            onClick={() => setSnapToGrid(!document.viewport.snapToGrid)}
            title={t.menus.toggleSnap}
            aria-label={t.menus.toggleSnap}
            aria-pressed={document.viewport.snapToGrid}
            data-testid="btn-toggle-snap"
            className={`w-7 h-7 flex items-center justify-center rounded-lg border transition cursor-pointer ${
              document.viewport.snapToGrid
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/70 dark:border-indigo-700 dark:text-indigo-300'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAxesVisible(!document.viewport.showAxes)}
            title={t.menus.toggleAxes}
            aria-label={t.menus.toggleAxes}
            aria-pressed={document.viewport.showAxes}
            data-testid="btn-toggle-axes"
            className={`w-7 h-7 flex items-center justify-center rounded-lg border transition cursor-pointer ${
              document.viewport.showAxes
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/70 dark:border-indigo-700 dark:text-indigo-300'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Axis3D className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setGridVisible(!document.viewport.showGrid)}
            title={t.menus.toggleGrid}
            aria-label={t.menus.toggleGrid}
            aria-pressed={document.viewport.showGrid}
            data-testid="btn-toggle-grid"
            className={`w-7 h-7 flex items-center justify-center rounded-lg border transition cursor-pointer ${
              document.viewport.showGrid
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/70 dark:border-indigo-700 dark:text-indigo-300'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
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
            title={t.menus.resetViewport}
            aria-label={t.menus.resetViewport}
            data-testid="btn-reset-viewport"
            className="px-2 h-7 flex items-center gap-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">{t.viewport.reset}</span>
          </button>
        </div>
      )}

      <ToolParameterDialog
        onResetTool={() => {
          toolControllerRef.current.cancel();
          useRuntimeStore.getState().setPreview(null);
          useUIStore.getState().setToolStepState({
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: false,
          });
        }}
      />
    </main>
  );
}
