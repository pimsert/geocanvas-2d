import JXG from 'jsxgraph';
import { getDependencyGraph } from '../../dependencies/dependencyGraph';
import {
  evaluateDocument,
  projectPointOntoObject,
  type EvaluatedObject,
  type EvaluationMap,
  type TransientOverride,
  type Vec2,
} from '../../evaluation/evaluator';
import {
  DEFAULT_BOUNDING_BOX,
  isCircleKind,
  isInfiniteLineKind,
  isLinearKind,
  isPointKind,
  isPolygonKind,
  type BoundingBox,
  type GeoObjectDefinition,
  type GeometryDocument,
  type ObjectId,
} from '../../model/document';
import {
  HIT_PX_DESKTOP,
  HIT_PX_TOUCH,
  approxEqual,
  distance2D,
} from '../../validation/tolerances';
import type { ToolPreview } from '../../../stores/runtimeStore';
import type { ActiveTool, ThemeMode } from '../../../stores/uiStore';
import type { EngineCallbacks, GeometryEngine } from '../../engine/GeometryEngine';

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

interface RuntimeEntry {
  kind: GeoObjectDefinition['kind'];
  primary: JXG.GeometryElement;
  auxiliaries: JXG.GeometryElement[];
  signature: string;
}

interface DragSession {
  docId: ObjectId;
  kind: 'free_point' | 'point_on_object' | 'text_annotation';
  runtimePoint: JXG.Point;
  startCoords: Vec2;
  startParam?: number;
  startEdge?: number;
  lastParam?: number;
  lastEdge?: number;
}

const THEME_PALETTE = {
  light: {
    boardBg: '#ffffff',
    axisStroke: '#64748b',
    tickStroke: '#e2e8f0',
    tickLabel: '#475569',
    pointLabel: '#0f172a',
    selectedStroke: '#f59e0b',
    previewStroke: '#6366f1',
  },
  dark: {
    boardBg: '#0f172a',
    axisStroke: '#94a3b8',
    tickStroke: '#1e293b',
    tickLabel: '#cbd5e1',
    pointLabel: '#f8fafc',
    selectedStroke: '#fbbf24',
    previewStroke: '#818cf8',
  },
} as const;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pointInPolygon(x: number, y: number, verts: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const xi = verts[i]![0];
    const yi = verts[i]![1];
    const xj = verts[j]![0];
    const yj = verts[j]![1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distanceToSegment(px: number, py: number, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-18) return distance2D(px, py, a[0], a[1]);
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / lenSq));
  return distance2D(px, py, a[0] + t * dx, a[1] + t * dy);
}

function distanceToRay(px: number, py: number, origin: Vec2, through: Vec2): number {
  const dx = through[0] - origin[0];
  const dy = through[1] - origin[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-18) return distance2D(px, py, origin[0], origin[1]);
  const t = Math.max(0, ((px - origin[0]) * dx + (py - origin[1]) * dy) / lenSq);
  return distance2D(px, py, origin[0] + t * dx, origin[1] + t * dy);
}

function distanceToLine(px: number, py: number, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len <= 1e-12) return distance2D(px, py, a[0], a[1]);
  return Math.abs((px - a[0]) * dy - (py - a[1]) * dx) / len;
}

export class JSXGraphAdapter implements GeometryEngine {
  private board: JXG.Board | null = null;
  private container: HTMLElement | null = null;
  private readonly callbacks: EngineCallbacks;

  private currentDoc: GeometryDocument | null = null;
  private latestEvals: EvaluationMap = new Map();
  private activeTool: ActiveTool = 'select';
  private theme: ThemeMode = 'light';
  private selectedId: ObjectId | null = null;

  private readonly registry = new Map<ObjectId, RuntimeEntry>();
  private readonly runtimeToDoc = new Map<string, ObjectId>();
  private previewElements: JXG.GeometryElement[] = [];

  private dragSession: DragSession | null = null;
  private pointerDownScreen: { x: number; y: number } | null = null;
  private baseZoomWidth: number | null = null;

  private resizeObserver: ResizeObserver | null = null;
  private boundKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private boundPointerCancel: (() => void) | null = null;
  private boundWindowBlur: (() => void) | null = null;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  mount(container: HTMLElement, initialDoc: GeometryDocument, theme: ThemeMode): void {
    if (this.board) {
      this.dispose();
    }

    this.container = container;
    this.theme = theme;
    this.currentDoc = initialDoc;

    if (!container.id) {
      container.id = `thaigeo-jxg-${Math.random().toString(36).slice(2, 9)}`;
    }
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

    this.clearPreviewElements();
    this.registry.clear();
    this.runtimeToDoc.clear();
    this.latestEvals.clear();
    this.currentDoc = null;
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
    this.currentDoc = doc;
    this.selectedId = selectedId;

    this.latestEvals = evaluateDocument(doc);
    this.publishEvaluations();

    const palette = THEME_PALETTE[this.theme];
    let topoOrder: ObjectId[];
    try {
      topoOrder = getDependencyGraph(doc).getTopologicalOrder();
    } catch {
      topoOrder = [...doc.constructionOrder];
    }
    const desiredIds = new Set(topoOrder);

    this.board.suspendUpdate();
    try {
      // 1. Remove deleted objects (children first to avoid stale handles)
      for (const [docId, entry] of Array.from(this.registry.entries()).reverse()) {
        const def = doc.objects[docId];
        const nextSig = def ? this.objectSignature(def) : '';
        if (!desiredIds.has(docId) || !def || entry.signature !== nextSig) {
          this.removeRuntimeEntry(docId, entry);
        }
      }

      // 2. Create or update objects in topological order
      for (const docId of topoOrder) {
        const def = doc.objects[docId];
        if (!def) continue;
        const ev = this.latestEvals.get(docId);
        const isSelected = docId === selectedId;
        const existing = this.registry.get(docId);

        if (!existing) {
          this.createRuntimeEntry(def, ev, isSelected, palette);
        } else {
          this.updateRuntimeEntry(def, existing, ev, isSelected, palette);
        }
      }
    } finally {
      this.board.unsuspendUpdate();
    }
  }

  setActiveTool(tool: ActiveTool): void {
    this.activeTool = tool;
    if (tool !== 'select') {
      this.abortDrag();
    }
  }

  setPreview(preview: ToolPreview | null): void {
    if (!this.board) return;
    this.board.suspendUpdate();
    try {
      this.clearPreviewElements();
      if (!preview) return;
      const palette = THEME_PALETTE[this.theme];

      for (const sp of preview.stagedPoints) {
        const pt = this.board.create('point', [sp[0], sp[1]], {
          size: 4,
          fillColor: palette.previewStroke,
          strokeColor: '#ffffff',
          strokeWidth: 1.5,
          fixed: true,
          highlight: false,
          withLabel: false,
        });
        this.previewElements.push(pt);
      }

      if (preview.kind === 'line' || preview.kind === 'segment' || preview.kind === 'ray' || preview.kind === 'vector') {
        const el = this.board.create('line', [preview.from, preview.to], {
          straightFirst: preview.kind === 'line',
          straightLast: preview.kind === 'line' || preview.kind === 'ray',
          lastArrow: preview.kind === 'vector' ? { type: 2, size: 7 } : false,
          strokeColor: palette.previewStroke,
          strokeWidth: 2,
          dash: 2,
          fixed: true,
          highlight: false,
          withLabel: false,
        });
        this.previewElements.push(el);
      } else if (preview.kind === 'circle' && preview.radius > 1e-6) {
        const el = this.board.create('circle', [preview.center, preview.radius], {
          strokeColor: palette.previewStroke,
          strokeWidth: 2,
          dash: 2,
          fillColor: palette.previewStroke,
          fillOpacity: 0.05,
          fixed: true,
          highlight: false,
          withLabel: false,
        });
        this.previewElements.push(el);
      } else if (preview.kind === 'polygon' && preview.vertices.length >= 2) {
        for (let i = 0; i < preview.vertices.length - 1; i++) {
          const seg = this.board.create('segment', [preview.vertices[i]!, preview.vertices[i + 1]!], {
            strokeColor: palette.previewStroke,
            strokeWidth: 2,
            dash: 2,
            fixed: true,
            highlight: false,
            withLabel: false,
          });
          this.previewElements.push(seg);
        }
        if (preview.closed && preview.vertices.length >= 3) {
          const closing = this.board.create(
            'segment',
            [preview.vertices[preview.vertices.length - 1]!, preview.vertices[0]!],
            {
              strokeColor: palette.previewStroke,
              strokeWidth: 2,
              dash: 2,
              fixed: true,
              highlight: false,
              withLabel: false,
            }
          );
          this.previewElements.push(closing);
        }
      }
    } finally {
      this.board.unsuspendUpdate();
    }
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

  screenToWorld(clientX: number, clientY: number): Vec2 | null {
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

  worldToScreen(worldX: number, worldY: number): Vec2 | null {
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

  /**
   * Screen-space hit testing with documented overlap priority:
   * 1. Points (free_point, point_on_object)
   * 2. Text annotations
   * 3. Linear objects & Circles
   * 4. Polygons (boundary then interior)
   */
  hitTestWorld(world: Vec2, isTouch = false): ObjectId | null {
    if (!this.board || !this.currentDoc) return null;
    const hitPx = isTouch ? HIT_PX_TOUCH : HIT_PX_DESKTOP;
    const worldTol = hitPx / Math.max(this.board.unitX, 1e-6);
    const [wx, wy] = world;
    const order = [...this.currentDoc.constructionOrder].reverse();

    // Priority 1: Points (all free, constrained, and derived points)
    let bestPointId: ObjectId | null = null;
    let bestPointDist = worldTol;
    for (const id of order) {
      const def = this.currentDoc.objects[id];
      const ev = this.latestEvals.get(id);
      if (!def || !def.visible || !ev || ev.status !== 'defined') continue;
      if (isPointKind(ev.kind) && 'x' in ev && ev.x !== undefined && ev.y !== undefined) {
        const d = distance2D(wx, wy, ev.x, ev.y);
        if (d <= bestPointDist) {
          bestPointDist = d;
          bestPointId = id;
        }
      }
    }
    if (bestPointId) return bestPointId;

    // Priority 2: Text annotations
    for (const id of order) {
      const def = this.currentDoc.objects[id];
      const ev = this.latestEvals.get(id);
      if (!def || !def.visible || !ev || ev.status !== 'defined') continue;
      if (ev.kind === 'text_annotation' && ev.x !== undefined && ev.y !== undefined) {
        if (distance2D(wx, wy, ev.x, ev.y) <= worldTol * 1.8) {
          return id;
        }
      }
    }

    // Priority 3: Linear & Circle curves
    let bestCurveId: ObjectId | null = null;
    let bestCurveDist = worldTol;
    for (const id of order) {
      const def = this.currentDoc.objects[id];
      const ev = this.latestEvals.get(id);
      if (!def || !def.visible || !ev || ev.status !== 'defined') continue;

      let d = Infinity;
      if (isInfiniteLineKind(ev.kind) && 'p1' in ev && ev.p1 && ev.p2) {
        d = distanceToLine(wx, wy, ev.p1, ev.p2);
      } else if ((ev.kind === 'segment_two_points' || ev.kind === 'vector_two_points') && ev.p1 && ev.p2) {
        d = distanceToSegment(wx, wy, ev.p1, ev.p2);
      } else if (ev.kind === 'ray_two_points' && ev.p1 && ev.p2) {
        d = distanceToRay(wx, wy, ev.p1, ev.p2);
      } else if (isCircleKind(ev.kind) && 'center' in ev && ev.center && ev.radius !== undefined) {
        d = Math.abs(distance2D(wx, wy, ev.center[0], ev.center[1]) - ev.radius);
      }

      if (d <= bestCurveDist) {
        bestCurveDist = d;
        bestCurveId = id;
      }
    }
    if (bestCurveId) return bestCurveId;

    // Priority 4: Polygons (boundary first, then interior)
    for (const id of order) {
      const def = this.currentDoc.objects[id];
      const ev = this.latestEvals.get(id);
      if (!def || !def.visible || !ev || ev.status !== 'defined') continue;
      if (isPolygonKind(ev.kind) && 'vertices' in ev && ev.vertices && ev.vertices.length >= 3) {
        for (let i = 0; i < ev.vertices.length; i++) {
          const a = ev.vertices[i]!;
          const b = ev.vertices[(i + 1) % ev.vertices.length]!;
          if (distanceToSegment(wx, wy, a, b) <= worldTol) {
            return id;
          }
        }
        if (pointInPolygon(wx, wy, ev.vertices)) {
          return id;
        }
      }
    }

    return null;
  }

  getRuntimeId(docId: ObjectId): string | undefined {
    return this.registry.get(docId)?.primary.id;
  }

  getDocumentId(runtimeId: string): ObjectId | undefined {
    return this.runtimeToDoc.get(runtimeId);
  }

  getRegisteredCount(): number {
    return this.registry.size;
  }

  // =========================================================
  // Internal Runtime Creation & Synchronization
  // =========================================================

  private objectSignature(def: GeoObjectDefinition): string {
    if (def.kind === 'regular_polygon') return `${def.kind}:${def.sides}`;
    if (def.kind === 'polygon') return `${def.kind}:${def.vertices.length}`;
    return def.kind;
  }

  private removeRuntimeEntry(docId: ObjectId, entry: RuntimeEntry): void {
    this.registry.delete(docId);
    this.runtimeToDoc.delete(entry.primary.id);
    if (!this.board) return;
    for (const aux of entry.auxiliaries) {
      if (this.board.objects[aux.id]) {
        this.board.removeObject(aux);
      }
    }
    if (this.board.objects[entry.primary.id]) {
      this.board.removeObject(entry.primary);
    }
  }

  private clearPreviewElements(): void {
    if (!this.board) return;
    for (const el of this.previewElements) {
      if (this.board.objects[el.id]) {
        this.board.removeObject(el);
      }
    }
    this.previewElements = [];
  }

  private createRuntimeEntry(
    def: GeoObjectDefinition,
    ev: EvaluatedObject | undefined,
    isSelected: boolean,
    palette: (typeof THEME_PALETTE)['light'] | (typeof THEME_PALETTE)['dark']
  ): void {
    if (!this.board) return;
    const isDefined = ev?.status === 'defined';
    const visible = def.visible && isDefined;
    const auxiliaries: JXG.GeometryElement[] = [];

    if (def.kind === 'free_point' || def.kind === 'point_on_object') {
      const px = ev && (ev.kind === 'free_point' || ev.kind === 'point_on_object') && ev.x !== undefined ? ev.x : 0;
      const py = ev && (ev.kind === 'free_point' || ev.kind === 'point_on_object') && ev.y !== undefined ? ev.y : 0;

      const pt = this.board.create('point', [px, py], {
        name: def.name,
        visible,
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
          offset: [def.style.labelOffsetX, def.style.labelOffsetY],
          fontSize: def.style.fontSize,
        },
      });

      this.bindPointDragHandlers(def.id, def.kind, pt);
      this.registry.set(def.id, {
        kind: def.kind,
        primary: pt,
        auxiliaries,
        signature: this.objectSignature(def),
      });
      this.runtimeToDoc.set(pt.id, def.id);
      return;
    }

    // Derived non-draggable points (Phase 3 + polygon_vertex)
    if (isPointKind(def.kind)) {
      const pt = this.board.create(
        'point',
        [
          () => {
            const e = this.latestEvals.get(def.id);
            return e && 'x' in e && e.x !== undefined ? e.x : 0;
          },
          () => {
            const e = this.latestEvals.get(def.id);
            return e && 'y' in e && e.y !== undefined ? e.y : 0;
          },
        ],
        {
          name: def.name,
          visible,
          fixed: true,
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
            offset: [def.style.labelOffsetX, def.style.labelOffsetY],
            fontSize: def.style.fontSize,
          },
        }
      );

      this.registry.set(def.id, {
        kind: def.kind,
        primary: pt,
        auxiliaries,
        signature: this.objectSignature(def),
      });
      this.runtimeToDoc.set(pt.id, def.id);
      return;
    }

    if (isLinearKind(def.kind)) {
      const p1Fn: [() => number, () => number] = [
        () => {
          const e = this.latestEvals.get(def.id);
          return e && 'p1' in e && e.p1 ? e.p1[0] : 0;
        },
        () => {
          const e = this.latestEvals.get(def.id);
          return e && 'p1' in e && e.p1 ? e.p1[1] : 0;
        },
      ];
      const p2Fn: [() => number, () => number] = [
        () => {
          const e = this.latestEvals.get(def.id);
          return e && 'p2' in e && e.p2 ? e.p2[0] : 1;
        },
        () => {
          const e = this.latestEvals.get(def.id);
          return e && 'p2' in e && e.p2 ? e.p2[1] : 0;
        },
      ];

      const isInf = isInfiniteLineKind(def.kind);
      const el = this.board.create('line', [p1Fn, p2Fn], {
        name: def.name,
        visible,
        fixed: true,
        straightFirst: isInf,
        straightLast: isInf || def.kind === 'ray_two_points',
        lastArrow: def.kind === 'vector_two_points' ? { type: 2, size: 7 } : false,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        dash: def.style.dash,
        withLabel: def.style.labelVisible,
        label: {
          color: palette.pointLabel,
          fontSize: def.style.fontSize,
        },
      });

      this.registry.set(def.id, {
        kind: def.kind,
        primary: el,
        auxiliaries,
        signature: this.objectSignature(def),
      });
      this.runtimeToDoc.set(el.id, def.id);
      return;
    }

    if (isCircleKind(def.kind)) {
      const centerFn: [() => number, () => number] = [
        () => {
          const e = this.latestEvals.get(def.id);
          return e && 'center' in e && e.center ? e.center[0] : 0;
        },
        () => {
          const e = this.latestEvals.get(def.id);
          return e && 'center' in e && e.center ? e.center[1] : 0;
        },
      ];
      const radiusFn = () => {
        const e = this.latestEvals.get(def.id);
        return e && 'radius' in e && e.radius !== undefined ? e.radius : 0;
      };

      const el = this.board.create('circle', [centerFn, radiusFn], {
        name: def.name,
        visible,
        fixed: true,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        dash: def.style.dash,
        fillColor: def.style.fillColor,
        fillOpacity: def.style.fillOpacity,
        withLabel: def.style.labelVisible,
        label: {
          color: palette.pointLabel,
          fontSize: def.style.fontSize,
        },
      });

      this.registry.set(def.id, {
        kind: def.kind,
        primary: el,
        auxiliaries,
        signature: this.objectSignature(def),
      });
      this.runtimeToDoc.set(el.id, def.id);
      return;
    }

    if (def.kind === 'triangle' || def.kind === 'polygon' || def.kind === 'regular_polygon') {
      const count =
        def.kind === 'regular_polygon' ? def.sides : def.vertices.length;
      const vertPts: JXG.Point[] = [];

      for (let i = 0; i < count; i++) {
        const isGeneratedRegularVert = def.kind === 'regular_polygon' && i >= 2;
        const vp = this.board.create(
          'point',
          [
            () => {
              const e = this.latestEvals.get(def.id);
              return e && 'vertices' in e && e.vertices && e.vertices[i] ? e.vertices[i]![0] : 0;
            },
            () => {
              const e = this.latestEvals.get(def.id);
              return e && 'vertices' in e && e.vertices && e.vertices[i] ? e.vertices[i]![1] : 0;
            },
          ],
          {
            visible: isGeneratedRegularVert && visible,
            fixed: true,
            size: 3,
            fillColor: def.style.strokeColor,
            strokeColor: '#ffffff',
            strokeWidth: 1.5,
            highlight: false,
            withLabel: false,
          }
        );
        vertPts.push(vp);
        auxiliaries.push(vp);
      }

      const poly = this.board.create('polygon', vertPts, {
        name: def.name,
        visible,
        fixed: true,
        fillColor: def.style.fillColor,
        fillOpacity: def.style.fillOpacity,
        borders: {
          visible,
          strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
          strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
          dash: def.style.dash,
          fixed: true,
        },
        withLabel: def.style.labelVisible,
        label: {
          color: palette.pointLabel,
          fontSize: def.style.fontSize,
        },
      });

      this.registry.set(def.id, {
        kind: def.kind,
        primary: poly,
        auxiliaries,
        signature: this.objectSignature(def),
      });
      this.runtimeToDoc.set(poly.id, def.id);
      return;
    }

    if (def.kind === 'text_annotation') {
      const tx = ev && ev.kind === 'text_annotation' && ev.x !== undefined ? ev.x : def.x;
      const ty = ev && ev.kind === 'text_annotation' && ev.y !== undefined ? ev.y : def.y;

      const txt = this.board.create(
        'text',
        [
          () => {
            const e = this.latestEvals.get(def.id);
            return e && e.kind === 'text_annotation' && e.x !== undefined ? e.x : tx;
          },
          () => {
            const e = this.latestEvals.get(def.id);
            return e && e.kind === 'text_annotation' && e.y !== undefined ? e.y : ty;
          },
          () => {
            const d = this.currentDoc?.objects[def.id];
            return d && d.kind === 'text_annotation' ? escapeHtml(d.text) : '';
          },
        ],
        {
          visible,
          fixed: true,
          parse: false,
          useMathJax: false,
          useKatex: false,
          fontSize: def.style.fontSize,
          color: isSelected ? palette.selectedStroke : def.style.strokeColor,
        }
      ) as unknown as JXG.GeometryElement;

      this.registry.set(def.id, {
        kind: def.kind,
        primary: txt,
        auxiliaries,
        signature: this.objectSignature(def),
      });
      this.runtimeToDoc.set(txt.id, def.id);
    }
  }

  private updateRuntimeEntry(
    def: GeoObjectDefinition,
    entry: RuntimeEntry,
    ev: EvaluatedObject | undefined,
    isSelected: boolean,
    palette: (typeof THEME_PALETTE)['light'] | (typeof THEME_PALETTE)['dark']
  ): void {
    const visible = def.visible && ev?.status === 'defined';

    if (def.kind === 'free_point' || def.kind === 'point_on_object') {
      const pt = entry.primary as JXG.Point;
      const isBeingDragged = this.dragSession?.docId === def.id;
      if (
        !isBeingDragged &&
        ev &&
        (ev.kind === 'free_point' || ev.kind === 'point_on_object') &&
        ev.x !== undefined &&
        ev.y !== undefined
      ) {
        if (!approxEqual(pt.X(), ev.x) || !approxEqual(pt.Y(), ev.y)) {
          pt.setPosition(JXG.COORDS_BY_USER, [ev.x, ev.y]);
        }
      }
      pt.setAttribute({
        name: def.name,
        visible,
        fixed: def.locked,
        size: isSelected ? def.style.pointSize + 1.5 : def.style.pointSize,
        fillColor: def.style.fillColor,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        withLabel: def.style.labelVisible,
        label: {
          color: palette.pointLabel,
          offset: [def.style.labelOffsetX, def.style.labelOffsetY],
          fontSize: def.style.fontSize,
        },
      });
      return;
    }

    if (isPointKind(def.kind)) {
      (entry.primary as unknown as RuntimeElement).setAttribute({
        name: def.name,
        visible,
        size: isSelected ? def.style.pointSize + 1.5 : def.style.pointSize,
        fillColor: def.style.fillColor,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        withLabel: def.style.labelVisible,
        label: {
          color: palette.pointLabel,
          offset: [def.style.labelOffsetX, def.style.labelOffsetY],
          fontSize: def.style.fontSize,
        },
      });
      return;
    }

    if (isLinearKind(def.kind)) {
      (entry.primary as unknown as RuntimeElement).setAttribute({
        name: def.name,
        visible,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        dash: def.style.dash,
        withLabel: def.style.labelVisible,
        label: { color: palette.pointLabel, fontSize: def.style.fontSize },
      });
      return;
    }

    if (isCircleKind(def.kind)) {
      (entry.primary as unknown as RuntimeElement).setAttribute({
        name: def.name,
        visible,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        dash: def.style.dash,
        fillColor: def.style.fillColor,
        fillOpacity: def.style.fillOpacity,
        withLabel: def.style.labelVisible,
        label: { color: palette.pointLabel, fontSize: def.style.fontSize },
      });
      return;
    }

    if (def.kind === 'triangle' || def.kind === 'polygon' || def.kind === 'regular_polygon') {
      const poly = entry.primary as unknown as RuntimeElement & { borders?: RuntimeElement[] };
      poly.setAttribute({
        name: def.name,
        visible,
        fillColor: def.style.fillColor,
        fillOpacity: def.style.fillOpacity,
        withLabel: def.style.labelVisible,
        label: { color: palette.pointLabel, fontSize: def.style.fontSize },
      });
      if (poly.borders) {
        for (const border of poly.borders) {
          border.setAttribute({
            visible,
            strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
            strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
            dash: def.style.dash,
          });
        }
      }
      if (def.kind === 'regular_polygon') {
        entry.auxiliaries.forEach((aux, idx) => {
          (aux as unknown as RuntimeElement).setAttribute({
            visible: idx >= 2 && visible,
            fillColor: def.style.strokeColor,
          });
        });
      }
      return;
    }

    if (def.kind === 'text_annotation') {
      (entry.primary as unknown as RuntimeElement).setAttribute({
        visible,
        fontSize: def.style.fontSize,
        color: isSelected ? palette.selectedStroke : def.style.strokeColor,
      });
    }
  }

  private bindPointDragHandlers(
    docId: ObjectId,
    kind: 'free_point' | 'point_on_object',
    pt: JXG.Point
  ): void {
    pt.on('down', () => {
      if (this.activeTool !== 'select') return;
      const def = this.currentDoc?.objects[docId];
      if (!def || def.locked) return;

      this.callbacks.onSelectObject(docId);
      if (def.kind === 'free_point') {
        this.dragSession = {
          docId,
          kind: 'free_point',
          runtimePoint: pt,
          startCoords: [pt.X(), pt.Y()],
        };
        this.callbacks.onDragMove(docId, [pt.X(), pt.Y()], { x: pt.X(), y: pt.Y() });
      } else if (def.kind === 'point_on_object') {
        this.dragSession = {
          docId,
          kind: 'point_on_object',
          runtimePoint: pt,
          startCoords: [pt.X(), pt.Y()],
          startParam: def.parameter,
          startEdge: def.edgeIndex,
          lastParam: def.parameter,
          lastEdge: def.edgeIndex,
        };
        this.callbacks.onDragMove(docId, [pt.X(), pt.Y()], {
          parameter: def.parameter,
          edgeIndex: def.edgeIndex,
        });
      }
    });

    pt.on('drag', () => {
      if (!this.dragSession || this.dragSession.docId !== docId || !this.currentDoc || !this.board) {
        return;
      }
      const def = this.currentDoc.objects[docId];
      if (!def) return;

      if (kind === 'free_point') {
        let nx = pt.X();
        let ny = pt.Y();
        if (this.currentDoc.viewport.snapToGrid) {
          const step = this.currentDoc.viewport.gridStep || 1;
          nx = Math.round(nx / step) * step;
          ny = Math.round(ny / step) * step;
          pt.setPosition(JXG.COORDS_BY_USER, [nx, ny]);
        }
        const override: TransientOverride = { x: nx, y: ny };
        this.reEvaluateDuringDrag(docId, override);
        this.callbacks.onDragMove(docId, [nx, ny], override);
      } else if (kind === 'point_on_object' && def.kind === 'point_on_object') {
        const targetEval = this.latestEvals.get(def.targetId);
        if (!targetEval) return;
        const proj = projectPointOntoObject(pt.X(), pt.Y(), targetEval);
        if (!proj) return;

        // Enforce geometric constraint continuously on the runtime point
        pt.setPosition(JXG.COORDS_BY_USER, [proj.x, proj.y]);
        this.dragSession.lastParam = proj.parameter;
        this.dragSession.lastEdge = proj.edgeIndex;

        const override: TransientOverride = {
          parameter: proj.parameter,
          edgeIndex: proj.edgeIndex,
        };
        this.reEvaluateDuringDrag(docId, override);
        this.callbacks.onDragMove(docId, [proj.x, proj.y], override);
      }
    });

    pt.on('up', () => {
      this.finalizeDrag(docId);
    });
  }

  private reEvaluateDuringDrag(draggedId: ObjectId, override: TransientOverride): void {
    if (!this.currentDoc || !this.board) return;
    this.latestEvals = evaluateDocument(this.currentDoc, { [draggedId]: override });
    this.publishEvaluations();

    const palette = THEME_PALETTE[this.theme];
    for (const [id, entry] of this.registry.entries()) {
      if (id === draggedId) continue;
      const def = this.currentDoc.objects[id];
      if (!def) continue;
      this.updateRuntimeEntry(def, entry, this.latestEvals.get(id), id === this.selectedId, palette);
    }
    this.board.update();
  }

  private finalizeDrag(docId: ObjectId): void {
    if (!this.dragSession || this.dragSession.docId !== docId) return;
    const session = this.dragSession;
    this.dragSession = null;

    if (session.kind === 'free_point') {
      const endCoords: Vec2 = [session.runtimePoint.X(), session.runtimePoint.Y()];
      this.callbacks.onDragEndFree(session.docId, session.startCoords, endCoords);
    } else if (session.kind === 'point_on_object') {
      const fromParam = session.startParam ?? 0;
      const toParam = session.lastParam ?? fromParam;
      this.callbacks.onDragEndConstrained(
        session.docId,
        fromParam,
        toParam,
        session.startEdge,
        session.lastEdge
      );
    }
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
      if (this.currentDoc) {
        this.latestEvals = evaluateDocument(this.currentDoc);
        this.publishEvaluations();
      }
      this.board.update();
    }
    this.callbacks.onDragCancel(session.docId);
  }

  private publishEvaluations(): void {
    const record: Record<ObjectId, EvaluatedObject> = {};
    for (const [id, ev] of this.latestEvals.entries()) {
      record[id] = ev;
    }
    this.callbacks.onEvaluationsUpdated(record);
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

    if (this.currentDoc) {
      for (const [id, entry] of this.registry.entries()) {
        const def = this.currentDoc.objects[id];
        if (!def) continue;
        this.updateRuntimeEntry(def, entry, this.latestEvals.get(id), id === this.selectedId, palette);
      }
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

      if (dist >= 6) return;

      const cPos = this.board.getCoordsTopLeftCorner();
      const dx = (pos[0] ?? 0) - (cPos[0] ?? 0);
      const dy = (pos[1] ?? 0) - (cPos[1] ?? 0);
      const usr = new JXG.Coords(JXG.COORDS_BY_SCREEN, [dx, dy], this.board);
      const x = usr.usrCoords[1];
      const y = usr.usrCoords[2];
      if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) {
        return;
      }

      const isTouch = e.type.startsWith('touch') || ('pointerType' in e && (e as PointerEvent).pointerType === 'touch');
      const hitId = this.hitTestWorld([x, y], isTouch);
      this.callbacks.onBoardClick([x, y], hitId);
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
        const hitId = this.hitTestWorld([x, y], false);
        this.callbacks.onHoverObject(hitId);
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
    const axisScaleRatio = this.board.unitY > 0 ? this.board.unitX / this.board.unitY : 1;
    this.callbacks.onViewportChange(bbox, zoomPercent, axisScaleRatio);
  }
}
