import JXG from 'jsxgraph';
import {
  DEFAULT_BOUNDING_BOX,
  type BoundingBox,
  type FreePointObject,
  type GeometryDocument,
  type ObjectId,
} from '../../model/document';
import type { EngineCallbacks, GeometryEngine } from '../../engine/GeometryEngine';
import type { ActiveTool, ThemeMode } from '../../../stores/uiStore';
import { approxEqual } from '../../validation/tolerances';

interface RuntimeAxis {
  setAttribute(attrs: Record<string, unknown>): void;
  defaultTicks?: {
    setAttribute(attrs: Record<string, unknown>): void;
  };
}

interface RuntimeElement {
  id: string;
  elType: string;
  setAttribute(attrs: Record<string, unknown>): void;
}
interface DragSession {
  docId: ObjectId;
  runtimePoint: JXG.Point;
  startCoords: readonly [number, number];
}

const THEME_PALETTE = {
  light: {
    boardBg: '#ffffff',
    axisStroke: '#64748b',
    tickStroke: '#e2e8f0',
    tickLabel: '#475569',
    pointLabel: '#0f172a',
    selectedStroke: '#f59e0b',
  },
  dark: {
    boardBg: '#0f172a',
    axisStroke: '#94a3b8',
    tickStroke: '#1e293b',
    tickLabel: '#cbd5e1',
    pointLabel: '#f8fafc',
    selectedStroke: '#fbbf24',
  },
} as const;

export class JSXGraphAdapter implements GeometryEngine {
  private board: JXG.Board | null = null;
  private container: HTMLElement | null = null;
  private readonly callbacks: EngineCallbacks;

  private activeTool: ActiveTool = 'select';
  private theme: ThemeMode = 'light';
  private selectedId: ObjectId | null = null;

  // Stable document <-> runtime ID mappings
  private readonly docToRuntime = new Map<ObjectId, JXG.Point>();
  private readonly runtimeToDoc = new Map<string, ObjectId>();

  // Drag transaction tracking
  private dragSession: DragSession | null = null;
  private pointerDownScreen: { x: number; y: number } | null = null;
  private baseZoomWidth: number | null = null;

  // Cleanup handles
  private resizeObserver: ResizeObserver | null = null;
  private boundKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private boundPointerCancel: (() => void) | null = null;
  private boundWindowBlur: (() => void) | null = null;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  mount(container: HTMLElement, initialDoc: GeometryDocument, theme: ThemeMode): void {
    // Prevent duplicate board instances (e.g., React StrictMode double mount)
    if (this.board) {
      this.dispose();
    }

    this.container = container;
    this.theme = theme;

    // Ensure container has a unique ID for JSXGraph
    if (!container.id) {
      container.id = `thaigeo-jxg-${Math.random().toString(36).slice(2, 9)}`;
    }
    // Clear any residual DOM nodes left from an interrupted mount
    container.innerHTML = '';

    const palette = THEME_PALETTE[theme];
    const bbox = initialDoc.viewport.boundingBox;

    this.board = JXG.JSXGraph.initBoard(container.id, {
      boundingbox: [bbox[0], bbox[1], bbox[2], bbox[3]],
      axis: true,
      grid: true,
      keepaspectratio: true,
      showCopyright: false,
      showNavigation: false,
      pan: {
        enabled: true,
        needShift: false,
        needTwoFingers: false,
      },
      zoom: {
        wheel: true,
        needShift: false,
        min: 0.05,
        max: 50,
        factorX: 1.15,
        factorY: 1.15,
      },
      defaultAxes: {
        x: {
          strokeColor: palette.axisStroke,
          strokeWidth: 1.3,
          ticks: {
            strokeColor: palette.tickStroke,
            majorHeight: -1,
            minorTicks: 1,
            label: {
              color: palette.tickLabel,
              offset: [-4, -14],
            },
          },
        },
        y: {
          strokeColor: palette.axisStroke,
          strokeWidth: 1.3,
          ticks: {
            strokeColor: palette.tickStroke,
            majorHeight: -1,
            minorTicks: 1,
            label: {
              color: palette.tickLabel,
              offset: [10, 0],
            },
          },
        },
      },
    });

    this.applyThemeColors();
    this.setAxesVisible(initialDoc.viewport.showAxes);
    this.setGridVisible(initialDoc.viewport.showGrid);
    this.bindBoardEvents();
    this.bindLifecycleListeners(container);
    this.syncDocument(initialDoc, null);
    this.emitViewportMetrics();
  }

  dispose(): void {
    // Abort any in-flight drag cleanly before teardown
    if (this.dragSession) {
      const { docId } = this.dragSession;
      this.dragSession = null;
      this.callbacks.onDragCancel(docId);
    }

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.boundKeyDown) {
      window.removeEventListener('keydown', this.boundKeyDown);
      this.boundKeyDown = null;
    }

    if (this.boundPointerCancel && this.container) {
      this.container.removeEventListener('pointercancel', this.boundPointerCancel);
      this.container.removeEventListener('lostpointercapture', this.boundPointerCancel);
    }
    this.boundPointerCancel = null;

    if (this.boundWindowBlur) {
      window.removeEventListener('blur', this.boundWindowBlur);
      this.boundWindowBlur = null;
    }

    this.docToRuntime.clear();
    this.runtimeToDoc.clear();
    this.pointerDownScreen = null;
    this.baseZoomWidth = null;

    if (this.board) {
      try {
        JXG.JSXGraph.freeBoard(this.board);
      } catch {
        // Ignore cleanup errors if DOM already detached
      }
      this.board = null;
    }

    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
  }

  isMounted(): boolean {
    return this.board !== null;
  }

  syncDocument(doc: GeometryDocument, selectedId: ObjectId | null): void {
    if (!this.board) return;
    this.selectedId = selectedId;

    const palette = THEME_PALETTE[this.theme];
    const desiredIds = new Set(doc.constructionOrder);

    this.board.suspendUpdate();
    try {
      // 1. Remove runtime objects deleted from document
      for (const [docId, runtimePt] of this.docToRuntime.entries()) {
        if (!desiredIds.has(docId) || !doc.objects[docId]) {
          this.runtimeToDoc.delete(runtimePt.id);
          this.docToRuntime.delete(docId);
          if (this.board.objects[runtimePt.id]) {
            this.board.removeObject(runtimePt);
          }
        }
      }

      // 2. Create or update points in construction order
      for (const docId of doc.constructionOrder) {
        const def = doc.objects[docId];
        if (!def) continue;

        const existing = this.docToRuntime.get(docId);
        const isSelected = docId === selectedId;

        if (!existing) {
          this.createRuntimePoint(def, isSelected, palette);
        } else {
          // Do not overwrite coordinates while this exact point is actively being dragged
          const isBeingDragged = this.dragSession?.docId === docId;
          if (!isBeingDragged) {
            if (!approxEqual(existing.X(), def.x) || !approxEqual(existing.Y(), def.y)) {
              existing.setPosition(JXG.COORDS_BY_USER, [def.x, def.y]);
            }
          }

          existing.setAttribute({
            name: def.name,
            visible: def.visible,
            fixed: def.locked,
            size: isSelected ? def.style.pointSize + 1.5 : def.style.pointSize,
            fillColor: def.style.fillColor,
            strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
            strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
            withLabel: def.style.labelVisible,
            label: {
              color: palette.pointLabel,
              offset: [8, 10],
              fontSize: 13,
            },
          });
        }
      }
    } finally {
      this.board.unsuspendUpdate();
    }
  }

  setActiveTool(tool: ActiveTool): void {
    this.activeTool = tool;
  }

  setTheme(theme: ThemeMode): void {
    this.theme = theme;
    this.applyThemeColors();
  }

  setAxesVisible(visible: boolean): void {
    if (!this.board) return;
    const axes = this.board.defaultAxes as unknown as { x?: RuntimeAxis; y?: RuntimeAxis } | undefined;
    if (axes?.x) axes.x.setAttribute({ visible });
    if (axes?.y) axes.y.setAttribute({ visible });
    this.board.update();
  }

  setGridVisible(visible: boolean): void {
    if (!this.board) return;
    const grids = this.board.grids as unknown as RuntimeElement[] | undefined;
    if (grids) {
      for (const grid of grids) {
        grid.setAttribute({ visible });
      }
    }
    this.board.update();
  }

  zoomIn(): void {
    if (!this.board) return;
    this.board.zoomIn();
    this.emitViewportMetrics();
  }

  zoomOut(): void {
    if (!this.board) return;
    this.board.zoomOut();
    this.emitViewportMetrics();
  }

  resetViewport(): void {
    if (!this.board) return;
    this.board.setBoundingBox([...DEFAULT_BOUNDING_BOX], true);
    const raw = this.board.getBoundingBox();
    const w = (raw[2] ?? DEFAULT_BOUNDING_BOX[2]) - (raw[0] ?? DEFAULT_BOUNDING_BOX[0]);
    if (Number.isFinite(w) && w > 0) {
      this.baseZoomWidth = w;
    }
    this.emitViewportMetrics();
  }

  resize(): void {
    if (!this.board || !this.container) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w > 0 && h > 0) {
      this.board.resizeContainer(w, h, false, true);
      this.emitViewportMetrics();
    }
  }

  screenToWorld(clientX: number, clientY: number): readonly [number, number] | null {
    if (!this.board || !this.container) return null;
    const rect = this.container.getBoundingClientRect();
    const dx = clientX - rect.left;
    const dy = clientY - rect.top;
    const coords = new JXG.Coords(JXG.COORDS_BY_SCREEN, [dx, dy], this.board);
    const x = coords.usrCoords[1];
    const y = coords.usrCoords[2];
    if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) {
      return null;
    }
    return [x, y];
  }

  worldToScreen(worldX: number, worldY: number): readonly [number, number] | null {
    if (!this.board || !this.container) return null;
    const rect = this.container.getBoundingClientRect();
    const coords = new JXG.Coords(JXG.COORDS_BY_USER, [worldX, worldY], this.board);
    const sx = coords.scrCoords[1];
    const sy = coords.scrCoords[2];
    if (sx === undefined || sy === undefined || !Number.isFinite(sx) || !Number.isFinite(sy)) {
      return null;
    }
    return [rect.left + sx, rect.top + sy];
  }

  getRuntimeId(docId: ObjectId): string | undefined {
    return this.docToRuntime.get(docId)?.id;
  }

  getDocumentId(runtimeId: string): ObjectId | undefined {
    return this.runtimeToDoc.get(runtimeId);
  }

  getRegisteredCount(): number {
    return this.docToRuntime.size;
  }

  // =========================================================
  // Internal Helpers
  // =========================================================

  private createRuntimePoint(
    def: FreePointObject,
    isSelected: boolean,
    palette: (typeof THEME_PALETTE)['light'] | (typeof THEME_PALETTE)['dark']
  ): void {
    if (!this.board) return;

    const pt = this.board.create('point', [def.x, def.y], {
      name: def.name,
      visible: def.visible,
      fixed: def.locked,
      size: isSelected ? def.style.pointSize + 1.5 : def.style.pointSize,
      fillColor: def.style.fillColor,
      strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
      strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
      highlightFillColor: def.style.fillColor,
      highlightStrokeColor: palette.selectedStroke,
      highlightStrokeWidth: 3,
      withLabel: def.style.labelVisible,
      label: {
        color: palette.pointLabel,
        offset: [8, 10],
        fontSize: 13,
      },
    });

    this.docToRuntime.set(def.id, pt);
    this.runtimeToDoc.set(pt.id, def.id);

    pt.on('down', () => {
      this.callbacks.onSelectObject(def.id);
      this.dragSession = {
        docId: def.id,
        runtimePoint: pt,
        startCoords: [pt.X(), pt.Y()],
      };
      this.callbacks.onDragMove(def.id, [pt.X(), pt.Y()]);
    });

    pt.on('drag', () => {
      if (this.dragSession && this.dragSession.docId === def.id) {
        this.callbacks.onDragMove(def.id, [pt.X(), pt.Y()]);
      }
    });

    pt.on('up', () => {
      this.finalizeDrag(def.id);
    });
  }

  private finalizeDrag(docId: ObjectId): void {
    if (!this.dragSession || this.dragSession.docId !== docId) return;
    const session = this.dragSession;
    this.dragSession = null;
    const endCoords: readonly [number, number] = [
      session.runtimePoint.X(),
      session.runtimePoint.Y(),
    ];
    this.callbacks.onDragEnd(session.docId, session.startCoords, endCoords);
  }

  private abortDrag(): void {
    if (!this.dragSession) return;
    const session = this.dragSession;
    this.dragSession = null;
    if (this.board && this.board.objects[session.runtimePoint.id]) {
      session.runtimePoint.setPosition(JXG.COORDS_BY_USER, [
        session.startCoords[0],
        session.startCoords[1],
      ]);
      this.board.update();
    }
    this.callbacks.onDragCancel(session.docId);
  }

  private applyThemeColors(): void {
    if (!this.board || !this.container) return;
    const palette = THEME_PALETTE[this.theme];
    this.container.style.backgroundColor = palette.boardBg;

    const axes = this.board.defaultAxes as unknown as { x?: RuntimeAxis; y?: RuntimeAxis } | undefined;
    if (axes?.x) {
      axes.x.setAttribute({ strokeColor: palette.axisStroke });
      if (axes.x.defaultTicks) {
        axes.x.defaultTicks.setAttribute({
          strokeColor: palette.tickStroke,
          label: { color: palette.tickLabel },
        });
      }
    }
    if (axes?.y) {
      axes.y.setAttribute({ strokeColor: palette.axisStroke });
      if (axes.y.defaultTicks) {
        axes.y.defaultTicks.setAttribute({
          strokeColor: palette.tickStroke,
          label: { color: palette.tickLabel },
        });
      }
    }

    for (const [docId, pt] of this.docToRuntime.entries()) {
      const isSelected = docId === this.selectedId;
      pt.setAttribute({
        strokeColor: isSelected ? palette.selectedStroke : '#ffffff',
        label: { color: palette.pointLabel },
      });
    }

    this.board.update();
  }

  private bindBoardEvents(): void {
    if (!this.board) return;

    this.board.on('down', (e: Event) => {
      const pos = JXG.getPosition(e, 0);
      this.pointerDownScreen = { x: pos[0] ?? 0, y: pos[1] ?? 0 };
    });

    this.board.on('up', (e: Event) => {
      // Safety net: if pointer released while a drag session is still open
      if (this.dragSession) {
        this.finalizeDrag(this.dragSession.docId);
        this.pointerDownScreen = null;
        return;
      }

      if (!this.pointerDownScreen || !this.board) return;
      const pos = JXG.getPosition(e, 0);
      const dist = Math.hypot(
        (pos[0] ?? 0) - this.pointerDownScreen.x,
        (pos[1] ?? 0) - this.pointerDownScreen.y
      );
      this.pointerDownScreen = null;

      // Distinguish click (<6px) from pan drag
      if (dist >= 6) return;

      const under = this.board.getAllObjectsUnderMouse(e) as unknown as RuntimeElement[];
      const hitRuntimePoint = under.find(
        (el) => el.elType === 'point' && this.runtimeToDoc.has(el.id)
      );

      if (this.activeTool === 'point') {
        if (hitRuntimePoint) {
          const hitDocId = this.runtimeToDoc.get(hitRuntimePoint.id) ?? null;
          this.callbacks.onSelectObject(hitDocId);
          return;
        }
        const cPos = this.board.getCoordsTopLeftCorner();
        const dx = (pos[0] ?? 0) - (cPos[0] ?? 0);
        const dy = (pos[1] ?? 0) - (cPos[1] ?? 0);
        const usr = new JXG.Coords(JXG.COORDS_BY_SCREEN, [dx, dy], this.board);
        const x = usr.usrCoords[1];
        const y = usr.usrCoords[2];
        if (x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)) {
          this.callbacks.onCreateFreePoint(x, y);
        }
      } else if (this.activeTool === 'select' && !hitRuntimePoint) {
        this.callbacks.onSelectObject(null);
      }
    });

    this.board.on('move', (e: Event) => {
      if (!this.board) return;
      const pos = JXG.getPosition(e, 0);
      const cPos = this.board.getCoordsTopLeftCorner();
      const dx = (pos[0] ?? 0) - (cPos[0] ?? 0);
      const dy = (pos[1] ?? 0) - (cPos[1] ?? 0);
      const usr = new JXG.Coords(JXG.COORDS_BY_SCREEN, [dx, dy], this.board);
      const x = usr.usrCoords[1];
      const y = usr.usrCoords[2];
      if (x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)) {
        this.callbacks.onPointerMove([x, y]);
      }
    });

    this.board.on('boundingbox', () => {
      this.emitViewportMetrics();
    });
  }

  private bindLifecycleListeners(container: HTMLElement): void {
    this.boundKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.dragSession) {
        this.abortDrag();
      }
    };
    window.addEventListener('keydown', this.boundKeyDown);

    this.boundPointerCancel = () => {
      if (this.dragSession) {
        this.abortDrag();
      }
    };
    container.addEventListener('pointercancel', this.boundPointerCancel);
    container.addEventListener('lostpointercapture', this.boundPointerCancel);

    this.boundWindowBlur = () => {
      if (this.dragSession) {
        this.abortDrag();
      }
    };
    window.addEventListener('blur', this.boundWindowBlur);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.resize();
      });
      this.resizeObserver.observe(container);
    }
  }

  private emitViewportMetrics(): void {
    if (!this.board) return;
    const raw = this.board.getBoundingBox();
    const bbox: BoundingBox = [
      raw[0] ?? DEFAULT_BOUNDING_BOX[0],
      raw[1] ?? DEFAULT_BOUNDING_BOX[1],
      raw[2] ?? DEFAULT_BOUNDING_BOX[2],
      raw[3] ?? DEFAULT_BOUNDING_BOX[3],
    ];
    const currentWidth = Math.max(1e-9, bbox[2] - bbox[0]);
    if (this.baseZoomWidth === null) {
      this.baseZoomWidth = currentWidth;
    }
    const zoomPercent = Math.round((this.baseZoomWidth / currentWidth) * 100);
    const axisScaleRatio =
      this.board.unitY > 0 ? this.board.unitX / this.board.unitY : 1;
    this.callbacks.onViewportChange(bbox, zoomPercent, axisScaleRatio);
  }
}
