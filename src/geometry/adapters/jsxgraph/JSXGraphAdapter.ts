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
import type { PolylineSegment } from '../../constructions/functionsAndConics';
import {
  DEFAULT_BOUNDING_BOX,
  isCircleKind,
  isConicKind,
  isInfiniteLineKind,
  isLinearKind,
  isMarkerKind,
  isPointKind,
  isPolygonKind,
  shouldRenderRightAngleSquare,
  type BoundingBox,
  type GeoObjectDefinition,
  type GeometryDocument,
  type ObjectId,
} from '../../model/document';
import { renderAnnotationToSafeHtml } from '../../../mathematics/latexSafety';
import { degToRad, formatAngleLabel } from '../../../mathematics/polar';
import {
  HIT_PX_DESKTOP,
  HIT_PX_TOUCH,
  approxEqual,
  distance2D,
} from '../../validation/tolerances';
import { computeSharedSquareGridStep } from '../../validation/gridMetrics';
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
    selectedStroke: '#3b82f6',
    previewStroke: '#6366f1',
  },
  dark: {
    boardBg: '#0f172a',
    axisStroke: '#94a3b8',
    tickStroke: '#1e293b',
    tickLabel: '#cbd5e1',
    pointLabel: '#f8fafc',
    selectedStroke: '#60a5fa',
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

function flattenSegmentsToXY(segments: readonly PolylineSegment[] | undefined): {
  xs: number[];
  ys: number[];
} {
  const xs: number[] = [];
  const ys: number[] = [];
  if (!segments || segments.length === 0) return { xs, ys };
  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s]!;
    if (seg.length < 2) continue;
    if (xs.length > 0) {
      xs.push(Number.NaN);
      ys.push(Number.NaN);
    }
    for (const pt of seg) {
      xs.push(pt[0]);
      ys.push(pt[1]);
    }
  }
  return { xs, ys };
}

function flattenClosedPolygonsToXY(polygons: readonly (readonly Vec2[])[] | undefined): {
  xs: number[];
  ys: number[];
} {
  const xs: number[] = [];
  const ys: number[] = [];
  if (!polygons) return { xs, ys };
  for (const poly of polygons) {
    if (poly.length < 3) continue;
    if (xs.length > 0) {
      xs.push(Number.NaN);
      ys.push(Number.NaN);
    }
    for (const pt of poly) {
      xs.push(pt[0]);
      ys.push(pt[1]);
    }
    xs.push(poly[0]![0]);
    ys.push(poly[0]![1]);
  }
  return { xs, ys };
}

function flattenLinePairsToXY(segments: readonly (readonly [Vec2, Vec2])[] | undefined): {
  xs: number[];
  ys: number[];
} {
  const xs: number[] = [];
  const ys: number[] = [];
  if (!segments) return { xs, ys };
  for (const [p1, p2] of segments) {
    if (xs.length > 0) {
      xs.push(Number.NaN);
      ys.push(Number.NaN);
    }
    xs.push(p1[0], p2[0]);
    ys.push(p1[1], p2[1]);
  }
  return { xs, ys };
}

function isThreePointAngleMetric(metric: string | undefined): boolean {
  return (
    metric === 'angle_three_points' ||
    metric === 'angle_three_points_ccw' ||
    metric === 'angle_three_points_cw' ||
    metric === 'angle_three_points_reflex' ||
    metric === 'angle_lines'
  );
}

function buildAngleArcXY(
  ev: EvaluatedObject | undefined,
  def?: GeoObjectDefinition,
  worldPerPx = 0.022
): { xs: number[]; ys: number[]; labelPos: Vec2; labelText: string } {
  if (
    !ev ||
    ev.kind !== 'measurement' ||
    ev.status !== 'defined' ||
    !ev.angleVertices ||
    ev.angleDeg === undefined
  ) {
    return { xs: [], ys: [], labelPos: [0, 0], labelText: '' };
  }
  const [pA, pB, pC] = ev.angleVertices;
  const [vx, vy] = pB;
  const a1 = Math.atan2(pA[1] - vy, pA[0] - vx);
  const a2 = Math.atan2(pC[1] - vy, pC[0] - vx);
  let delta = a2 - a1;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  while (delta < -Math.PI) delta += 2 * Math.PI;
  delta = ev.angleSweep ?? delta;

  const armLen = Math.min(Math.hypot(pA[0] - vx, pA[1] - vy), Math.hypot(pC[0] - vx, pC[1] - vy));
  const arcSizePx = def?.kind === 'measurement' && def.arcSizePx ? def.arcSizePx : undefined;
  const rawR = arcSizePx !== undefined ? arcSizePx * worldPerPx : 0.7;
  const r = Math.min(Math.max(rawR, 0.15), Math.max(0.25, armLen * 0.45));

  const isRightAngle = shouldRenderRightAngleSquare(def, ev.value);

  const xs: number[] = [];
  const ys: number[] = [];
  if (isRightAngle) {
    const s = r * 0.72;
    const u1x = Math.cos(a1), u1y = Math.sin(a1);
    const u2x = Math.cos(a1 + delta), u2y = Math.sin(a1 + delta);
    xs.push(vx, vx + s * u1x, vx + s * (u1x + u2x), vx + s * u2x, vx);
    ys.push(vy, vy + s * u1y, vy + s * (u1y + u2y), vy + s * u2y, vy);
  } else {
    const steps = Math.max(24, Math.ceil((Math.abs(delta) * 24) / Math.PI));
    xs.push(vx);
    ys.push(vy);
    for (let i = 0; i <= steps; i++) {
      const t = a1 + (delta * i) / steps;
      xs.push(vx + r * Math.cos(t));
      ys.push(vy + r * Math.sin(t));
    }
    xs.push(vx);
    ys.push(vy);
  }
  const mid = a1 + delta / 2;
  const labelPos: Vec2 = [vx + (r + 0.45) * Math.cos(mid), vy + (r + 0.45) * Math.sin(mid)];
  const customCaption = def?.style.labelCaption?.trim();
  const labelText =
    customCaption && def?.style.labelMode && def.style.labelMode !== 'name'
      ? customCaption.replace(/^\$+|\$+$/g, '')
      : `${ev.angleDeg.toFixed(1)}°`;
  return { xs, ys, labelPos, labelText };
}

function distanceToSegments(px: number, py: number, segments: readonly PolylineSegment[]): number {
  let best = Infinity;
  for (const seg of segments) {
    for (let i = 0; i < seg.length - 1; i++) {
      const d = distanceToSegment(px, py, seg[i]!, seg[i + 1]!);
      if (d < best) best = d;
    }
  }
  return best;
}

export class JSXGraphAdapter implements GeometryEngine {
  private board: JXG.Board | null = null;
  private container: HTMLElement | null = null;
  private readonly callbacks: EngineCallbacks;

  private currentDoc: GeometryDocument | null = null;
  private latestEvals: EvaluationMap = new Map();
  private currentOverrides: Record<ObjectId, TransientOverride> = {};
  private currentViewportBBox: BoundingBox = [...DEFAULT_BOUNDING_BOX];
  private isUpdatingViewportCurves = false;
  private playbackVisibleIds: ReadonlySet<ObjectId> | null = null;
  private hideAuxiliaryOverride = false;
  private activeTool: ActiveTool = 'select';
  private theme: ThemeMode = 'light';
  private selectedId: ObjectId | null = null;
  private selectedIdSet = new Set<ObjectId>();
  private selectionHaloEls: JXG.GeometryElement[] = [];

  private readonly registry = new Map<ObjectId, RuntimeEntry>();
  private readonly runtimeToDoc = new Map<string, ObjectId>();
  private previewElements: JXG.GeometryElement[] = [];
  private polarGridElements: JXG.GeometryElement[] = [];
  private polarGridSignature = '';

  private dragSession: DragSession | null = null;
  private pointerDownScreen: { x: number; y: number } | null = null;
  private baseZoomWidth: number | null = null;

  private resizeObserver: ResizeObserver | null = null;
  private resizeRafId: number | null = null;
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
            insertTicks: false,
            ticksDistance: 2,
            minorTicks: 0,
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
            insertTicks: false,
            ticksDistance: 2,
            minorTicks: 0,
            label: {
              color: palette.tickLabel,
              offset: [10, 0],
            },
          },
        },
      },
    });

    this.applyThemeColors();
    this.syncSquareGrid();
    this.setAxesVisible(initialDoc.viewport.showAxes);
    this.setGridVisible(initialDoc.viewport.showGrid);
    this.bindBoardEvents();
    this.bindLifecycleListeners(container);
    this.syncDocument(initialDoc, null);
    this.emitViewportMetrics();
    if (typeof requestAnimationFrame !== 'undefined') {
      this.resizeRafId = requestAnimationFrame(() => {
        this.resizeRafId = null;
        this.resize();
      });
    }
  }

  dispose(): void {
    if (this.dragSession) {
      const { docId } = this.dragSession;
      this.dragSession = null;
      this.callbacks.onDragCancel(docId);
    }

    if (this.resizeRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.resizeRafId);
      this.resizeRafId = null;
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
    this.clearSelectionHalos();
    this.clearPolarGridElements();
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

  syncDocument(
    doc: GeometryDocument,
    selectedId: ObjectId | null,
    selectedIds?: readonly ObjectId[]
  ): void {
    if (!this.board) return;
    this.currentDoc = doc;
    this.selectedId = selectedId;
    this.selectedIdSet = new Set<ObjectId>(
      selectedIds && selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []
    );

    this.latestEvals = evaluateDocument(doc, this.currentOverrides, this.currentViewportBBox);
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
        const ev = this.latestEvals.get(docId);
        const nextSig = def ? this.objectSignature(def, ev) : '';
        if (!desiredIds.has(docId) || !def || entry.signature !== nextSig) {
          this.removeRuntimeEntry(docId, entry);
        }
      }

      // 2. Create or update objects in topological order (true object colors preserved — Soft Halo handles selection!)
      for (const docId of topoOrder) {
        const def = doc.objects[docId];
        if (!def) continue;
        const ev = this.latestEvals.get(docId);
        const existing = this.registry.get(docId);

        if (!existing) {
          this.createRuntimeEntry(def, ev, false, palette);
        } else {
          this.updateRuntimeEntry(def, existing, ev, false, palette);
        }
      }

      // 3. Synchronize Cartesian / Polar grid overlay & non-destructive Soft Halo selection layer
      this.syncPolarGrid(doc);
      this.syncSelectionHalos();
    } finally {
      this.board.unsuspendUpdate();
    }
  }

  syncTransientOverrides(overrides: Record<ObjectId, TransientOverride>): void {
    this.currentOverrides = overrides;
    if (!this.board || !this.currentDoc || this.dragSession) return;

    this.latestEvals = evaluateDocument(
      this.currentDoc,
      this.currentOverrides,
      this.currentViewportBBox
    );
    this.publishEvaluations();

    const palette = THEME_PALETTE[this.theme];
    this.board.suspendUpdate();
    try {
      for (const [id, entry] of this.registry.entries()) {
        const def = this.currentDoc.objects[id];
        if (!def) continue;
        this.updateRuntimeEntry(def, entry, this.latestEvals.get(id), false, palette);
      }
      this.syncSelectionHalos();
    } finally {
      this.board.unsuspendUpdate();
    }
  }

  setDisplayOverrides(opts: {
    playbackVisibleIds: ReadonlySet<ObjectId> | null;
    hideAuxiliary: boolean;
  }): void {
    this.playbackVisibleIds = opts.playbackVisibleIds;
    this.hideAuxiliaryOverride = opts.hideAuxiliary;
    if (this.currentDoc && this.board) {
      this.syncDocument(this.currentDoc, this.selectedId, Array.from(this.selectedIdSet));
    }
  }

  private isEffectiveVisible(def: GeoObjectDefinition, ev: EvaluatedObject | undefined): boolean {
    if (!def.visible || ev?.status !== 'defined') return false;
    if (this.hideAuxiliaryOverride && def.auxiliary) return false;
    if (this.playbackVisibleIds !== null && !this.playbackVisibleIds.has(def.id)) return false;
    return true;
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
    const gridMode = this.currentDoc?.viewport.gridMode ?? 'cartesian';
    const showCart = visible && (gridMode === 'cartesian' || gridMode === 'both');
    const grids = this.board.grids as unknown as RuntimeElement[] | undefined;
    if (grids) {
      for (const grid of grids) {
        grid.setAttribute({ visible: showCart });
      }
    }
    if (this.currentDoc) {
      this.syncPolarGrid({
        ...this.currentDoc,
        viewport: { ...this.currentDoc.viewport, showGrid: visible },
      });
    }
    this.board.update();
  }

  private scaleViewportAroundCenter(factor: number): void {
    if (!this.board) return;
    const raw = this.board.getBoundingBox();
    const xMin = raw[0] ?? DEFAULT_BOUNDING_BOX[0];
    const yMax = raw[1] ?? DEFAULT_BOUNDING_BOX[1];
    const xMax = raw[2] ?? DEFAULT_BOUNDING_BOX[2];
    const yMin = raw[3] ?? DEFAULT_BOUNDING_BOX[3];
    const cx = (xMin + xMax) / 2;
    const cy = (yMin + yMax) / 2;
    const halfW = ((xMax - xMin) / 2) * factor;
    const halfH = ((yMax - yMin) / 2) * factor;
    if (!Number.isFinite(halfW) || !Number.isFinite(halfH)) return;
    if (halfW < 0.05 || halfW > 5000 || halfH < 0.05 || halfH > 5000) return;
    this.board.setBoundingBox([cx - halfW, cy + halfH, cx + halfW, cy - halfH], true);
    this.emitViewportMetrics();
  }

  zoomIn(): void {
    this.scaleViewportAroundCenter(0.8);
  }

  zoomOut(): void {
    this.scaleViewportAroundCenter(1.25);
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

  setViewportBoundingBox(bbox: BoundingBox): void {
    if (!this.board) return;
    this.board.setBoundingBox([...bbox], true);
    this.emitViewportMetrics();
  }

  resize(): void {
    if (!this.board || !this.container) return;
    const host = this.container.parentElement ?? this.container;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (w <= 0 || h <= 0) return;

    // Prevent JSXGraph from locking stale inline pixel dimensions on the board div
    this.container.style.width = '100%';
    this.container.style.height = '100%';

    // Preserve current world center (cx, cy) and uniform pixels-per-unit scale (X:Y = 1:1)
    const prevBBox = this.board.getBoundingBox();
    const prevXMin = prevBBox[0] ?? DEFAULT_BOUNDING_BOX[0];
    const prevYMax = prevBBox[1] ?? DEFAULT_BOUNDING_BOX[1];
    const prevXMax = prevBBox[2] ?? DEFAULT_BOUNDING_BOX[2];
    const prevYMin = prevBBox[3] ?? DEFAULT_BOUNDING_BOX[3];
    const cx = (prevXMin + prevXMax) / 2;
    const cy = (prevYMin + prevYMax) / 2;
    const prevScale =
      Number.isFinite(this.board.unitY) && this.board.unitY > 1e-6
        ? this.board.unitY
        : h / Math.max(1e-6, prevYMax - prevYMin);

    // dontset = true keeps container 100% fluid; dontSetBoundingBox = true lets us apply centered 1:1 bbox
    this.board.resizeContainer(w, h, true, true);

    if (Number.isFinite(prevScale) && prevScale > 1e-6) {
      const halfW = w / (2 * prevScale);
      const halfH = h / (2 * prevScale);
      this.board.setBoundingBox([cx - halfW, cy + halfH, cx + halfW, cy - halfH], true);
    }

    this.board.fullUpdate();
    this.emitViewportMetrics();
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
      } else if (
        (ev.kind === 'transformed_object' || ev.kind === 'conic_feature') &&
        ev.shapeKind === 'point' &&
        ev.x !== undefined &&
        ev.y !== undefined
      ) {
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
      } else if (ev.kind === 'transformed_object') {
        if (ev.shapeKind === 'line' && ev.p1 && ev.p2) {
          d = distanceToLine(wx, wy, ev.p1, ev.p2);
        } else if ((ev.shapeKind === 'segment' || ev.shapeKind === 'vector') && ev.p1 && ev.p2) {
          d = distanceToSegment(wx, wy, ev.p1, ev.p2);
        } else if (ev.shapeKind === 'ray' && ev.p1 && ev.p2) {
          d = distanceToRay(wx, wy, ev.p1, ev.p2);
        } else if (ev.shapeKind === 'circle' && ev.center && ev.radius !== undefined) {
          d = Math.abs(distance2D(wx, wy, ev.center[0], ev.center[1]) - ev.radius);
        }
      } else if (ev.kind === 'conic_feature' && ev.shapeKind === 'line' && ev.p1 && ev.p2) {
        d = distanceToLine(wx, wy, ev.p1, ev.p2);
      } else if (ev.kind === 'numerical_tangent' && ev.p1 && ev.p2) {
        d = distanceToLine(wx, wy, ev.p1, ev.p2);
      } else if (
        (ev.kind === 'function_plot' ||
          ev.kind === 'parametric_curve' ||
          ev.kind === 'polar_curve' ||
          ev.kind === 'implicit_curve' ||
          ev.kind === 'circular_arc' ||
          ev.kind === 'circular_sector' ||
          ev.kind === 'right_angle_marker' ||
          ev.kind === 'equal_length_marker' ||
          ev.kind === 'equal_angle_marker' ||
          ev.kind === 'parallel_marker' ||
          isConicKind(ev.kind)) &&
        'segments' in ev &&
        ev.segments
      ) {
        d = distanceToSegments(wx, wy, ev.segments);
      } else if (ev.kind === 'measurement' && ev.angleVertices) {
        const [pA, pV, pC] = ev.angleVertices;
        const distV = distance2D(wx, wy, pV[0], pV[1]);
        const minArm = Math.min(
          distance2D(pV[0], pV[1], pA[0], pA[1]),
          distance2D(pV[0], pV[1], pC[0], pC[1])
        );
        const arcR = Math.min(0.65, Math.max(0.25, minArm * 0.35));
        if (distV <= arcR + worldTol * 1.4) {
          d = Math.min(Math.abs(distV - arcR), distV * 0.5);
        }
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
      } else if (
        ev.kind === 'transformed_object' &&
        ev.shapeKind === 'polygon' &&
        ev.vertices &&
        ev.vertices.length >= 3
      ) {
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
      } else if (
        ev.kind === 'circular_sector' &&
        ev.segments &&
        ev.segments.length > 0 &&
        ev.segments[0]!.length >= 3
      ) {
        if (pointInPolygon(wx, wy, ev.segments[0]!)) {
          return id;
        }
      }
    }

    return null;
  }

  hitTestBoxWorld(minX: number, minY: number, maxX: number, maxY: number): ObjectId[] {
    if (!this.currentDoc) return [];
    const loX = Math.min(minX, maxX);
    const hiX = Math.max(minX, maxX);
    const loY = Math.min(minY, maxY);
    const hiY = Math.max(minY, maxY);
    const ptInBox = (px: number, py: number) => px >= loX && px <= hiX && py >= loY && py <= hiY;
    const segInBox = (a: Vec2, b: Vec2): boolean => {
      if (ptInBox(a[0], a[1]) || ptInBox(b[0], b[1])) return true;
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      if (ptInBox(mx, my)) return true;
      // Liang-Barsky / bbox overlap + edge check
      const segMinX = Math.min(a[0], b[0]);
      const segMaxX = Math.max(a[0], b[0]);
      const segMinY = Math.min(a[1], b[1]);
      const segMaxY = Math.max(a[1], b[1]);
      if (segMaxX < loX || segMinX > hiX || segMaxY < loY || segMinY > hiY) return false;
      // Sample 4 points along segment for fast reliable intersection
      for (let k = 1; k <= 3; k++) {
        const t = k / 4;
        if (ptInBox(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return true;
      }
      return false;
    };

    const hits: ObjectId[] = [];
    for (const id of this.currentDoc.constructionOrder) {
      const def = this.currentDoc.objects[id];
      const ev = this.latestEvals.get(id);
      if (!def || !def.visible || !ev || ev.status !== 'defined') continue;

      let matched = false;
      if ('x' in ev && ev.x !== undefined && ev.y !== undefined) {
        matched = ptInBox(ev.x, ev.y);
      } else if (
        (ev.kind === 'segment_two_points' || ev.kind === 'vector_two_points') &&
        ev.p1 &&
        ev.p2
      ) {
        matched = segInBox(ev.p1, ev.p2);
      } else if (isCircleKind(ev.kind) && 'center' in ev && ev.center && ev.radius !== undefined) {
        const [cx, cy] = ev.center;
        const r = ev.radius;
        const closestX = Math.max(loX, Math.min(cx, hiX));
        const closestY = Math.max(loY, Math.min(cy, hiY));
        const dist = distance2D(cx, cy, closestX, closestY);
        const insideCircle =
          distance2D(cx, cy, loX, loY) < r &&
          distance2D(cx, cy, hiX, loY) < r &&
          distance2D(cx, cy, loX, hiY) < r &&
          distance2D(cx, cy, hiX, hiY) < r;
        matched = dist <= r && !insideCircle;
        if (!matched && ptInBox(cx, cy)) matched = true;
      } else if (isPolygonKind(ev.kind) && 'vertices' in ev && ev.vertices && ev.vertices.length >= 3) {
        matched = ev.vertices.some((v, idx) =>
          segInBox(v, ev.vertices![(idx + 1) % ev.vertices!.length]!)
        );
      } else if ('segments' in ev && ev.segments && ev.segments.length > 0) {
        outer: for (const poly of ev.segments) {
          for (let i = 0; i < poly.length; i++) {
            const p = poly[i]!;
            if (ptInBox(p[0], p[1])) {
              matched = true;
              break outer;
            }
          }
        }
      } else if (ev.kind === 'measurement' && ev.angleVertices) {
        const v = ev.angleVertices[1];
        matched = ptInBox(v[0], v[1]);
      } else if (ev.kind === 'transformed_object') {
        if (ev.p1 && ev.p2) matched = segInBox(ev.p1, ev.p2);
        else if (ev.center && ev.radius !== undefined) {
          matched = ptInBox(ev.center[0], ev.center[1]);
        } else if (ev.vertices && ev.vertices.length >= 3) {
          matched = ev.vertices.some((v, idx) =>
            segInBox(v, ev.vertices![(idx + 1) % ev.vertices!.length]!)
          );
        }
      } else if (isInfiniteLineKind(ev.kind) && 'p1' in ev && ev.p1 && ev.p2) {
        // Check if infinite line passes through the marquee box by evaluating sign at 4 corners
        const [x1, y1] = ev.p1;
        const [x2, y2] = ev.p2;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const corners: Vec2[] = [
          [loX, loY],
          [hiX, loY],
          [hiX, hiY],
          [loX, hiY],
        ];
        const signs = corners.map(([cx, cy]) => (cx - x1) * dy - (cy - y1) * dx);
        const hasPos = signs.some((s) => s >= 0);
        const hasNeg = signs.some((s) => s <= 0);
        matched = hasPos && hasNeg;
      }

      if (matched) hits.push(id);
    }
    return hits;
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

  private objectSignature(def: GeoObjectDefinition, ev?: EvaluatedObject): string {
    if (def.kind === 'regular_polygon') return `${def.kind}:${def.sides}`;
    if (def.kind === 'polygon') return `${def.kind}:${def.vertices.length}`;
    if (def.kind === 'transformed_object') {
      const shape = ev && ev.kind === 'transformed_object' ? ev.shapeKind : 'point';
      const vLen =
        ev && ev.kind === 'transformed_object' && ev.vertices ? ev.vertices.length : 0;
      return `${def.kind}:${shape}:${vLen}`;
    }
    if (def.kind === 'measurement') return `${def.kind}:${def.metric}`;
    if (def.kind === 'general_conic') {
      const cls = ev && ev.kind === 'general_conic' && ev.analysis ? ev.analysis.classification : 'none';
      const flags = `${def.showPrincipalAxes ? 1 : 0}${def.showCenter ? 1 : 0}${def.showVertices ? 1 : 0}${def.showFoci ? 1 : 0}${def.showDirectrices ? 1 : 0}${def.showAsymptotes ? 1 : 0}`;
      const a = ev && ev.kind === 'general_conic' ? ev.analysis : undefined;
      const hash = a
        ? `${a.center?.[0].toFixed(2) ?? ''},${a.center?.[1].toFixed(2) ?? ''},${a.vertex?.[0].toFixed(2) ?? ''},${a.rotationAngleRad.toFixed(2)},${a.semiMajor?.toFixed(2) ?? ''},${a.semiMinor?.toFixed(2) ?? ''},${a.focalParameter?.toFixed(2) ?? ''}`
        : '';
      return `${def.kind}:${cls}:${flags}:${hash}`;
    }
    if (def.kind === 'conic_feature') {
      const shape = ev && ev.kind === 'conic_feature' ? ev.shapeKind ?? 'none' : 'none';
      return `${def.kind}:${shape}`;
    }
    if (def.kind === 'polar_curve') {
      return `${def.kind}:${def.showNegativeRadiusStyle ? 1 : 0}:${def.negativeRadiusColor ?? ''}`;
    }
    return def.kind;
  }

  private clearPolarGridElements(): void {
    if (!this.board) return;
    for (const el of this.polarGridElements) {
      if (this.board.objects[el.id]) {
        this.board.removeObject(el);
      }
    }
    this.polarGridElements = [];
    this.polarGridSignature = '';
  }

  private syncPolarGrid(doc: GeometryDocument): void {
    if (!this.board) return;
    const showGrid = doc.viewport.showGrid;
    const gridMode = doc.viewport.gridMode ?? 'cartesian';
    const showCart = showGrid && (gridMode === 'cartesian' || gridMode === 'both');
    const showPolar = showGrid && (gridMode === 'polar' || gridMode === 'both');

    const grids = this.board.grids as unknown as RuntimeElement[] | undefined;
    if (grids) {
      for (const grid of grids) {
        grid.setAttribute({ visible: showCart });
      }
    }

    if (!showPolar) {
      if (this.polarGridElements.length > 0) {
        this.clearPolarGridElements();
      }
      return;
    }

    const [xMin, yMax, xMax, yMin] = this.currentViewportBBox;
    const maxR = Math.max(
      Math.hypot(xMin, yMax),
      Math.hypot(xMax, yMax),
      Math.hypot(xMin, yMin),
      Math.hypot(xMax, yMin),
      2
    );
    const rawStep = maxR / 6;
    const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(1e-6, rawStep))));
    const norm = rawStep / pow10;
    const rStep = (norm <= 1.5 ? 1 : norm <= 3.5 ? 2 : norm <= 7.5 ? 5 : 10) * pow10;
    const numRings = Math.min(12, Math.max(2, Math.ceil(maxR / rStep)));
    const angleStepDeg = doc.viewport.polarAngleStepDeg ?? 30;
    const angleUnit = doc.viewport.polarAngleUnit ?? 'rad';
    const showLabels = doc.viewport.polarShowLabels !== false;

    const sig = `${this.theme}:${rStep.toPrecision(4)}:${numRings}:${angleStepDeg}:${angleUnit}:${showLabels ? 1 : 0}`;
    if (sig === this.polarGridSignature && this.polarGridElements.length > 0) {
      return;
    }

    this.clearPolarGridElements();
    this.polarGridSignature = sig;

    const stroke = this.theme === 'dark' ? '#334155' : '#cbd5e1';
    const labelColor = this.theme === 'dark' ? '#94a3b8' : '#64748b';
    const outerR = numRings * rStep;

    // Concentric circles
    for (let k = 1; k <= numRings; k++) {
      const rad = k * rStep;
      const circle = this.board.create('circle', [[0, 0], rad], {
        strokeColor: stroke,
        strokeWidth: 0.9,
        dash: 0,
        fixed: true,
        highlight: false,
        withLabel: false,
        layer: 1,
      });
      this.polarGridElements.push(circle);

      if (showLabels && k <= 8) {
        const lbl = this.board.create(
          'text',
          [rad + rStep * 0.08, rStep * 0.12, `${Number(rad.toFixed(3))}`],
          {
            fontSize: 10,
            color: labelColor,
            fixed: true,
            highlight: false,
            parse: false,
            layer: 1,
          }
        ) as unknown as JXG.GeometryElement;
        this.polarGridElements.push(lbl);
      }
    }

    // Radial lines & angle labels
    const labelR = Math.min(outerR * 0.72, Math.max(Math.min(Math.abs(xMax), Math.abs(yMax)) * 0.85, rStep * 2));
    for (let deg = 0; deg < 360; deg += angleStepDeg) {
      const ang = degToRad(deg);
      const ray = this.board.create(
        'segment',
        [
          [0, 0],
          [outerR * Math.cos(ang), outerR * Math.sin(ang)],
        ],
        {
          strokeColor: stroke,
          strokeWidth: deg % 90 === 0 ? 1.0 : 0.75,
          dash: deg % 90 === 0 ? 0 : 1,
          fixed: true,
          highlight: false,
          withLabel: false,
          layer: 1,
        }
      );
      this.polarGridElements.push(ray);

      if (showLabels && deg % (angleStepDeg === 15 ? 30 : angleStepDeg) === 0) {
        const txt = formatAngleLabel(ang, angleUnit);
        const lbl = this.board.create(
          'text',
          [labelR * Math.cos(ang), labelR * Math.sin(ang), txt],
          {
            fontSize: 10,
            color: labelColor,
            fixed: true,
            highlight: false,
            parse: false,
            anchorX: 'middle',
            anchorY: 'middle',
            layer: 1,
          }
        ) as unknown as JXG.GeometryElement;
        this.polarGridElements.push(lbl);
      }
    }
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

  private clearSelectionHalos(): void {
    if (this.board && this.selectionHaloEls.length > 0) {
      for (const el of this.selectionHaloEls) {
        try {
          this.board.removeObject(el);
        } catch {
          // ignore
        }
      }
    }
    this.selectionHaloEls = [];
  }

  private syncSelectionHalos(): void {
    this.clearSelectionHalos();
    if (!this.board || !this.currentDoc || this.selectedIdSet.size === 0) return;

    const haloColor = THEME_PALETTE[this.theme].selectedStroke;
    const baseAttrs = {
      fixed: true,
      highlight: false,
      withLabel: false,
      needsRegularUpdate: false,
      showInfobox: false,
    };

    for (const id of this.selectedIdSet) {
      const def = this.currentDoc.objects[id];
      const ev = this.latestEvals.get(id);
      if (!def || !this.isEffectiveVisible(def, ev) || !ev || ev.status !== 'defined') continue;

      if (
        (isPointKind(ev.kind) ||
          ((ev.kind === 'transformed_object' || ev.kind === 'conic_feature') && ev.shapeKind === 'point')) &&
        'x' in ev &&
        ev.x !== undefined &&
        ev.y !== undefined
      ) {
        const el = this.board.create('point', [ev.x, ev.y], {
          ...baseAttrs,
          size: def.style.pointSize + 5.5,
          fillColor: haloColor,
          fillOpacity: 0.2,
          strokeColor: haloColor,
          strokeOpacity: 0.6,
          strokeWidth: 1.8,
          layer: 3,
        });
        this.selectionHaloEls.push(el);
      } else if (
        (isLinearKind(ev.kind) ||
          ev.kind === 'numerical_tangent' ||
          (ev.kind === 'conic_feature' && ev.shapeKind === 'line') ||
          (ev.kind === 'transformed_object' &&
            (ev.shapeKind === 'line' ||
              ev.shapeKind === 'segment' ||
              ev.shapeKind === 'ray' ||
              ev.shapeKind === 'vector'))) &&
        'p1' in ev &&
        ev.p1 &&
        ev.p2
      ) {
        const isSeg =
          ev.kind === 'segment_two_points' ||
          ev.kind === 'vector_two_points' ||
          (ev.kind === 'transformed_object' && (ev.shapeKind === 'segment' || ev.shapeKind === 'vector'));
        const isRay =
          ev.kind === 'ray_two_points' ||
          (ev.kind === 'transformed_object' && ev.shapeKind === 'ray');
        const el = this.board.create(
          'line',
          [
            [ev.p1[0], ev.p1[1]],
            [ev.p2[0], ev.p2[1]],
          ],
          {
            ...baseAttrs,
            straightFirst: !isSeg && !isRay,
            straightLast: !isSeg,
            strokeColor: haloColor,
            strokeWidth: def.style.strokeWidth + 6,
            strokeOpacity: 0.28,
            layer: 2,
          }
        );
        this.selectionHaloEls.push(el);
      } else if (
        (isCircleKind(ev.kind) || (ev.kind === 'transformed_object' && ev.shapeKind === 'circle')) &&
        'center' in ev &&
        ev.center &&
        ev.radius !== undefined
      ) {
        const el = this.board.create('circle', [[ev.center[0], ev.center[1]], ev.radius], {
          ...baseAttrs,
          strokeColor: haloColor,
          strokeWidth: def.style.strokeWidth + 6,
          strokeOpacity: 0.28,
          fillOpacity: 0,
          layer: 2,
        });
        this.selectionHaloEls.push(el);
      } else if (
        (isPolygonKind(ev.kind) || (ev.kind === 'transformed_object' && ev.shapeKind === 'polygon')) &&
        'vertices' in ev &&
        ev.vertices &&
        ev.vertices.length >= 3
      ) {
        const xs = [...ev.vertices.map((v) => v[0]), ev.vertices[0]![0]];
        const ys = [...ev.vertices.map((v) => v[1]), ev.vertices[0]![1]];
        const el = this.board.create('curve', [xs, ys], {
          ...baseAttrs,
          strokeColor: haloColor,
          strokeWidth: def.style.strokeWidth + 6,
          strokeOpacity: 0.28,
          layer: 2,
        });
        this.selectionHaloEls.push(el);
      } else if ('segments' in ev && ev.segments && ev.segments.length > 0) {
        const xs: number[] = [];
        const ys: number[] = [];
        for (const seg of ev.segments) {
          if (seg.length < 2) continue;
          if (xs.length > 0) {
            xs.push(NaN);
            ys.push(NaN);
          }
          for (const p of seg) {
            xs.push(p[0]);
            ys.push(p[1]);
          }
        }
        if (xs.length >= 2) {
          const el = this.board.create('curve', [xs, ys], {
            ...baseAttrs,
            strokeColor: haloColor,
            strokeWidth: def.style.strokeWidth + 6,
            strokeOpacity: 0.28,
            layer: 2,
          });
          this.selectionHaloEls.push(el);
        }
      }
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
    const visible = this.isEffectiveVisible(def, ev);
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
        withLabel: false,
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
          withLabel: false,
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
        withLabel: false,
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
        withLabel: false,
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
        withLabel: false,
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
            const e = this.latestEvals.get(def.id);
            if (!d || d.kind !== 'text_annotation') return '';
            const raw = e && e.kind === 'text_annotation' ? e.text : d.text;
            const rendered = renderAnnotationToSafeHtml(raw, d.contentType ?? 'plain', d.displayMode ?? false);
            return rendered.html;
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
        signature: this.objectSignature(def, ev),
      });
      this.runtimeToDoc.set(txt.id, def.id);
      return;
    }

    // Phase 4 & v1.3: Angle measurement arc / right-angle square + label
    if (def.kind === 'measurement' && isThreePointAngleMetric(def.metric)) {
      const worldPerPx =
        this.board && this.board.canvasWidth > 0
          ? Math.abs(this.currentViewportBBox[2] - this.currentViewportBBox[0]) / this.board.canvasWidth
          : 0.022;
      const arcData = buildAngleArcXY(ev, def, worldPerPx);
      const arc = this.board.create('curve', [arcData.xs, arcData.ys], {
        name: def.name,
        visible,
        fixed: true,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1 : def.style.strokeWidth,
        fillColor: def.style.fillColor,
        fillOpacity: def.style.fillOpacity > 0 ? def.style.fillOpacity : 0.14,
        withLabel: false,
      }) as unknown as JXG.GeometryElement;

      const labelEl = this.board.create(
        'text',
        [
          () => {
            const wpp =
              this.board && this.board.canvasWidth > 0
                ? Math.abs(this.currentViewportBBox[2] - this.currentViewportBBox[0]) / this.board.canvasWidth
                : 0.022;
            const d = this.currentDoc?.objects[def.id] ?? def;
            return buildAngleArcXY(this.latestEvals.get(def.id), d, wpp).labelPos[0];
          },
          () => {
            const wpp =
              this.board && this.board.canvasWidth > 0
                ? Math.abs(this.currentViewportBBox[2] - this.currentViewportBBox[0]) / this.board.canvasWidth
                : 0.022;
            const d = this.currentDoc?.objects[def.id] ?? def;
            return buildAngleArcXY(this.latestEvals.get(def.id), d, wpp).labelPos[1];
          },
          () => {
            const d = this.currentDoc?.objects[def.id] ?? def;
            return escapeHtml(buildAngleArcXY(this.latestEvals.get(def.id), d).labelText);
          },
        ],
        {
          visible: visible && def.style.labelVisible,
          fixed: true,
          parse: false,
          useMathJax: false,
          useKatex: false,
          fontSize: def.style.fontSize || 12,
          color: isSelected ? palette.selectedStroke : def.style.strokeColor,
        }
      ) as unknown as JXG.GeometryElement;
      auxiliaries.push(labelEl);

      this.registry.set(def.id, {
        kind: def.kind,
        primary: arc,
        auxiliaries,
        signature: this.objectSignature(def, ev),
      });
      this.runtimeToDoc.set(arc.id, def.id);
      return;
    }

    // Phase 4: Transformed objects (point / linear / circle / polygon)
    if (def.kind === 'transformed_object' && ev && ev.kind === 'transformed_object') {
      if (ev.shapeKind === 'point') {
        const pt = this.board.create(
          'point',
          [
            () => {
              const e = this.latestEvals.get(def.id);
              return e && e.kind === 'transformed_object' && e.x !== undefined ? e.x : 0;
            },
            () => {
              const e = this.latestEvals.get(def.id);
              return e && e.kind === 'transformed_object' && e.y !== undefined ? e.y : 0;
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
            withLabel: false,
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
          signature: this.objectSignature(def, ev),
        });
        this.runtimeToDoc.set(pt.id, def.id);
        return;
      }

      if (
        ev.shapeKind === 'line' ||
        ev.shapeKind === 'segment' ||
        ev.shapeKind === 'ray' ||
        ev.shapeKind === 'vector'
      ) {
        const p1Fn: [() => number, () => number] = [
          () => {
            const e = this.latestEvals.get(def.id);
            return e && e.kind === 'transformed_object' && e.p1 ? e.p1[0] : 0;
          },
          () => {
            const e = this.latestEvals.get(def.id);
            return e && e.kind === 'transformed_object' && e.p1 ? e.p1[1] : 0;
          },
        ];
        const p2Fn: [() => number, () => number] = [
          () => {
            const e = this.latestEvals.get(def.id);
            return e && e.kind === 'transformed_object' && e.p2 ? e.p2[0] : 1;
          },
          () => {
            const e = this.latestEvals.get(def.id);
            return e && e.kind === 'transformed_object' && e.p2 ? e.p2[1] : 0;
          },
        ];
        const el = this.board.create('line', [p1Fn, p2Fn], {
          name: def.name,
          visible,
          fixed: true,
          straightFirst: ev.shapeKind === 'line',
          straightLast: ev.shapeKind === 'line' || ev.shapeKind === 'ray',
          lastArrow: ev.shapeKind === 'vector' ? { type: 2, size: 7 } : false,
          strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
          strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
          dash: def.style.dash,
          withLabel: false,
          label: { color: palette.pointLabel, fontSize: def.style.fontSize },
        });
        this.registry.set(def.id, {
          kind: def.kind,
          primary: el,
          auxiliaries,
          signature: this.objectSignature(def, ev),
        });
        this.runtimeToDoc.set(el.id, def.id);
        return;
      }

      if (ev.shapeKind === 'circle') {
        const centerFn: [() => number, () => number] = [
          () => {
            const e = this.latestEvals.get(def.id);
            return e && e.kind === 'transformed_object' && e.center ? e.center[0] : 0;
          },
          () => {
            const e = this.latestEvals.get(def.id);
            return e && e.kind === 'transformed_object' && e.center ? e.center[1] : 0;
          },
        ];
        const radiusFn = () => {
          const e = this.latestEvals.get(def.id);
          return e && e.kind === 'transformed_object' && e.radius !== undefined ? e.radius : 0;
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
          withLabel: false,
          label: { color: palette.pointLabel, fontSize: def.style.fontSize },
        });
        this.registry.set(def.id, {
          kind: def.kind,
          primary: el,
          auxiliaries,
          signature: this.objectSignature(def, ev),
        });
        this.runtimeToDoc.set(el.id, def.id);
        return;
      }

      if (ev.shapeKind === 'polygon') {
        const count = Math.max(3, ev.vertices?.length ?? 3);
        const vertPts: JXG.Point[] = [];
        for (let i = 0; i < count; i++) {
          const vp = this.board.create(
            'point',
            [
              () => {
                const e = this.latestEvals.get(def.id);
                return e && e.kind === 'transformed_object' && e.vertices && e.vertices[i]
                  ? e.vertices[i]![0]
                  : 0;
              },
              () => {
                const e = this.latestEvals.get(def.id);
                return e && e.kind === 'transformed_object' && e.vertices && e.vertices[i]
                  ? e.vertices[i]![1]
                  : 0;
              },
            ],
            {
              visible: false,
              fixed: true,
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
          withLabel: false,
          label: { color: palette.pointLabel, fontSize: def.style.fontSize },
        });
        this.registry.set(def.id, {
          kind: def.kind,
          primary: poly,
          auxiliaries,
          signature: this.objectSignature(def, ev),
        });
        this.runtimeToDoc.set(poly.id, def.id);
        return;
      }
    }

    // Phase A1: Derived conic_feature (point or infinite line linked to parent general_conic)
    if (def.kind === 'conic_feature') {
      if (ev && ev.kind === 'conic_feature' && ev.shapeKind === 'line') {
        const p1 = this.board.create(
          'point',
          [
            () => {
              const cur = this.latestEvals.get(def.id);
              return cur && cur.kind === 'conic_feature' && cur.p1 ? cur.p1[0] : 0;
            },
            () => {
              const cur = this.latestEvals.get(def.id);
              return cur && cur.kind === 'conic_feature' && cur.p1 ? cur.p1[1] : 0;
            },
          ],
          { visible: false, fixed: true, withLabel: false }
        );
        const p2 = this.board.create(
          'point',
          [
            () => {
              const cur = this.latestEvals.get(def.id);
              return cur && cur.kind === 'conic_feature' && cur.p2 ? cur.p2[0] : 1;
            },
            () => {
              const cur = this.latestEvals.get(def.id);
              return cur && cur.kind === 'conic_feature' && cur.p2 ? cur.p2[1] : 0;
            },
          ],
          { visible: false, fixed: true, withLabel: false }
        );
        auxiliaries.push(p1, p2);
        const lin = this.board.create('line', [p1, p2], {
          name: def.name,
          visible,
          fixed: true,
          strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
          strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
          dash: def.style.dash,
          withLabel: false,
          label: { color: palette.pointLabel, fontSize: def.style.fontSize },
        });
        this.registry.set(def.id, {
          kind: def.kind,
          primary: lin,
          auxiliaries,
          signature: this.objectSignature(def, ev),
        });
        this.runtimeToDoc.set(lin.id, def.id);
        return;
      }

      const pt = this.board.create(
        'point',
        [
          () => {
            const cur = this.latestEvals.get(def.id);
            return cur && cur.kind === 'conic_feature' && cur.x !== undefined ? cur.x : NaN;
          },
          () => {
            const cur = this.latestEvals.get(def.id);
            return cur && cur.kind === 'conic_feature' && cur.y !== undefined ? cur.y : NaN;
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
          withLabel: false,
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
        signature: this.objectSignature(def, ev),
      });
      this.runtimeToDoc.set(pt.id, def.id);
      return;
    }

    // Phase A2: Polar curves (positive-radius primary curve + optional dashed negative-radius auxiliary curve)
    if (def.kind === 'polar_curve') {
      const polarSegs = ev && ev.kind === 'polar_curve' ? ev.polarSegments ?? [] : [];
      const splitNeg = Boolean(def.showNegativeRadiusStyle);
      const posSegs = splitNeg
        ? polarSegs.filter((s) => !s.isNegativeRadius).map((s) => s.points)
        : polarSegs.map((s) => s.points);
      const negSegs = splitNeg
        ? polarSegs.filter((s) => s.isNegativeRadius).map((s) => s.points)
        : [];
      const posXY = flattenSegmentsToXY(posSegs);
      const curve = this.board.create('curve', [posXY.xs, posXY.ys], {
        name: def.name,
        visible,
        fixed: true,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        dash: def.style.dash,
        withLabel: false,
        label: { color: palette.pointLabel, fontSize: def.style.fontSize },
      }) as unknown as JXG.GeometryElement;

      if (splitNeg) {
        const negXY = flattenSegmentsToXY(negSegs);
        const negCurve = this.board.create('curve', [negXY.xs, negXY.ys], {
          visible: visible && negXY.xs.length > 0,
          fixed: true,
          strokeColor: isSelected ? palette.selectedStroke : (def.negativeRadiusColor ?? '#e11d48'),
          strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
          dash: 2,
          withLabel: false,
          highlight: false,
        }) as unknown as JXG.GeometryElement;
        auxiliaries.push(negCurve);
      }

      this.registry.set(def.id, {
        kind: def.kind,
        primary: curve,
        auxiliaries,
        signature: this.objectSignature(def, ev),
      });
      this.runtimeToDoc.set(curve.id, def.id);
      return;
    }

    // Phase A4: Inequality / Boolean Vector Regions (fill polygons + vector hatch + solid/dashed boundaries)
    if (def.kind === 'inequality_region') {
      const regData = ev && ev.kind === 'inequality_region' ? ev.regionData : undefined;
      const fillXY = flattenClosedPolygonsToXY(regData?.fillPolygons);
      const hatchXY = flattenLinePairsToXY(regData?.hatchSegments);
      const solidXY = flattenLinePairsToXY(regData?.solidBoundarySegments);
      const dashedXY = flattenLinePairsToXY(regData?.dashedBoundarySegments);
      const hatchMode = def.hatchPattern ?? 'solid';
      const showBoundary = def.showBoundary ?? true;
      const effectiveFillOpacity =
        hatchMode === 'none'
          ? 0
          : hatchMode === 'transparent'
            ? Math.min(0.12, def.style.fillOpacity)
            : hatchMode === 'solid'
              ? def.style.fillOpacity
              : Math.min(0.14, def.style.fillOpacity * 0.55);

      const fillCurve = this.board.create('curve', [fillXY.xs, fillXY.ys], {
        name: def.name,
        visible: visible && fillXY.xs.length > 0 && effectiveFillOpacity > 0,
        fixed: true,
        strokeWidth: 0,
        strokeOpacity: 0,
        fillColor: def.style.fillColor,
        fillOpacity: effectiveFillOpacity,
        withLabel: false,
        highlight: false,
      }) as unknown as JXG.GeometryElement;

      const hatchCurve = this.board.create('curve', [hatchXY.xs, hatchXY.ys], {
        visible: visible && hatchXY.xs.length > 0,
        fixed: true,
        strokeColor: def.style.strokeColor,
        strokeWidth: 0.9,
        strokeOpacity: 0.65,
        withLabel: false,
        highlight: false,
      }) as unknown as JXG.GeometryElement;

      const solidCurve = this.board.create('curve', [solidXY.xs, solidXY.ys], {
        visible: visible && showBoundary && solidXY.xs.length > 0,
        fixed: true,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        dash: 0,
        withLabel: false,
        highlight: false,
      }) as unknown as JXG.GeometryElement;

      const dashedCurve = this.board.create('curve', [dashedXY.xs, dashedXY.ys], {
        visible: visible && showBoundary && dashedXY.xs.length > 0,
        fixed: true,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        dash: 2,
        withLabel: false,
        highlight: false,
      }) as unknown as JXG.GeometryElement;

      auxiliaries.push(hatchCurve, solidCurve, dashedCurve);
      this.registry.set(def.id, {
        kind: def.kind,
        primary: fillCurve,
        auxiliaries,
        signature: this.objectSignature(def, ev),
      });
      this.runtimeToDoc.set(fillCurve.id, def.id);
      return;
    }

    // Phase A5: Numerical Analysis Shading & Quadrature Visualization Polygons
    if (def.kind === 'numerical_analysis') {
      const naEv = ev && ev.kind === 'numerical_analysis' ? ev : undefined;
      const shadeXY = flattenClosedPolygonsToXY(naEv?.shadedPolygons);
      const vizXY = flattenClosedPolygonsToXY(naEv?.vizPolygons);

      const shadeCurve = this.board.create('curve', [shadeXY.xs, shadeXY.ys], {
        name: def.name,
        visible: visible && shadeXY.xs.length > 0,
        fixed: true,
        strokeWidth: 0,
        strokeOpacity: 0,
        fillColor: def.style.fillColor,
        fillOpacity: def.style.fillOpacity,
        withLabel: false,
        highlight: false,
      }) as unknown as JXG.GeometryElement;

      const vizCurve = this.board.create('curve', [vizXY.xs, vizXY.ys], {
        visible: visible && vizXY.xs.length > 0,
        fixed: true,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: 1.1,
        fillColor: def.style.fillColor,
        fillOpacity: Math.min(0.18, def.style.fillOpacity * 0.7),
        withLabel: false,
        highlight: false,
      }) as unknown as JXG.GeometryElement;

      auxiliaries.push(vizCurve);
      this.registry.set(def.id, {
        kind: def.kind,
        primary: shadeCurve,
        auxiliaries,
        signature: this.objectSignature(def, ev),
      });
      this.runtimeToDoc.set(shadeCurve.id, def.id);
      return;
    }

    // Phase 4 & A1: Function plots, parametric curves, and conics (discontinuity-aware NaN-separated polyline curve)
    if (
      def.kind === 'function_plot' ||
      def.kind === 'parametric_curve' ||
      def.kind === 'circular_arc' ||
      def.kind === 'circular_sector' ||
      def.kind === 'implicit_curve' ||
      isConicKind(def.kind) ||
      isMarkerKind(def.kind)
    ) {
      const segs = ev && 'segments' in ev ? ev.segments : undefined;
      const { xs, ys } = flattenSegmentsToXY(segs);
      const curve = this.board.create('curve', [xs, ys], {
        name: def.name,
        visible,
        fixed: true,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        dash: def.style.dash,
        ...(def.kind === 'circular_sector'
          ? { fillColor: def.style.fillColor, fillOpacity: def.style.fillOpacity > 0 ? def.style.fillOpacity : 0.16 }
          : {}),
        withLabel: false,
        label: { color: palette.pointLabel, fontSize: def.style.fontSize },
      }) as unknown as JXG.GeometryElement;

      // Phase A1: Optional analytic overlays & single-point rendering for general_conic
      if (def.kind === 'general_conic' && visible && ev && ev.kind === 'general_conic' && ev.analysis) {
        const a = ev.analysis;
        const addOverlayPoint = (pt: Vec2, fill: string, labelText?: string, size = 3.5) => {
          const el = this.board!.create('point', [pt[0], pt[1]], {
            name: labelText ?? '',
            visible: true,
            fixed: true,
            size,
            fillColor: fill,
            strokeColor: '#ffffff',
            strokeWidth: 1.2,
            withLabel: Boolean(labelText),
            highlight: false,
            label: { color: palette.pointLabel, fontSize: 11, offset: [6, 6] },
          });
          auxiliaries.push(el);
        };
        const addOverlayLine = (p1: Vec2, p2: Vec2, stroke: string, dash: number, width = 1.2) => {
          const el = this.board!.create('line', [p1, p2], {
            visible: true,
            fixed: true,
            strokeColor: stroke,
            strokeWidth: width,
            dash,
            withLabel: false,
            highlight: false,
          });
          auxiliaries.push(el);
        };

        if (a.classification === 'single_point' && a.center) {
          addOverlayPoint(a.center, def.style.strokeColor, def.style.labelVisible ? def.name : undefined, 4.5);
        }
        if (def.showPrincipalAxes) {
          for (const ax of a.principalAxes) {
            addOverlayLine(ax.p1, ax.p2, '#64748b', 2, 1.1);
          }
        }
        if (def.showDirectrices) {
          for (const dir of a.directrices) {
            addOverlayLine(dir.p1, dir.p2, '#d97706', 1, 1.2);
          }
        }
        if ('showAsymptotes' in def && def.showAsymptotes) {
          for (const asym of a.asymptotes) {
            addOverlayLine(asym.p1, asym.p2, '#e11d48', 2, 1.3);
          }
        }
        if ('showCenter' in def && def.showCenter && (a.center || a.vertex)) {
          addOverlayPoint(a.center ?? a.vertex!, '#0f172a', a.vertex ? 'V' : 'C', 3.5);
        }
        if (def.showVertices) {
          a.vertices.forEach((v, idx) => addOverlayPoint(v, '#059669', `V${idx + 1}`, 3.2));
        }
        if (def.showFoci) {
          a.foci.forEach((f, idx) => addOverlayPoint(f, '#e11d48', `F${idx + 1}`, 3.5));
        }
      }

      this.registry.set(def.id, {
        kind: def.kind,
        primary: curve,
        auxiliaries,
        signature: this.objectSignature(def, ev),
      });
      this.runtimeToDoc.set(curve.id, def.id);
    }
  }

  private updateRuntimeEntry(
    def: GeoObjectDefinition,
    entry: RuntimeEntry,
    ev: EvaluatedObject | undefined,
    isSelected: boolean,
    palette: (typeof THEME_PALETTE)['light'] | (typeof THEME_PALETTE)['dark']
  ): void {
    const visible = this.isEffectiveVisible(def, ev);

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
        withLabel: false,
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
        withLabel: false,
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
        withLabel: false,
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
        withLabel: false,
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
        withLabel: false,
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
      return;
    }

    if (def.kind === 'measurement' && isThreePointAngleMetric(def.metric)) {
      const worldPerPx =
        this.board && this.board.canvasWidth > 0
          ? Math.abs(this.currentViewportBBox[2] - this.currentViewportBBox[0]) / this.board.canvasWidth
          : 0.022;
      const arcData = buildAngleArcXY(ev, def, worldPerPx);
      const curve = entry.primary as unknown as RuntimeElement & { dataX: number[]; dataY: number[] };
      curve.dataX = arcData.xs;
      curve.dataY = arcData.ys;
      curve.setAttribute({
        visible,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1 : def.style.strokeWidth,
        fillColor: def.style.fillColor,
        fillOpacity: def.style.fillOpacity > 0 ? def.style.fillOpacity : 0.14,
      });
      if (entry.auxiliaries[0]) {
        (entry.auxiliaries[0] as unknown as RuntimeElement).setAttribute({
          visible: visible && def.style.labelVisible,
          fontSize: def.style.fontSize || 12,
          color: isSelected ? palette.selectedStroke : def.style.strokeColor,
        });
      }
      return;
    }

    if (def.kind === 'transformed_object' && ev && ev.kind === 'transformed_object') {
      if (ev.shapeKind === 'point') {
        (entry.primary as unknown as RuntimeElement).setAttribute({
          name: def.name,
          visible,
          size: isSelected ? def.style.pointSize + 1.5 : def.style.pointSize,
          fillColor: def.style.fillColor,
          strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
          strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
          withLabel: false,
        });
      } else if (ev.shapeKind === 'polygon') {
        const poly = entry.primary as unknown as RuntimeElement & { borders?: RuntimeElement[] };
        poly.setAttribute({
          name: def.name,
          visible,
          fillColor: def.style.fillColor,
          fillOpacity: def.style.fillOpacity,
          withLabel: false,
        });
        if (poly.borders) {
          for (const b of poly.borders) {
            b.setAttribute({
              visible,
              strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
              strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
              dash: def.style.dash,
            });
          }
        }
      } else {
        (entry.primary as unknown as RuntimeElement).setAttribute({
          name: def.name,
          visible,
          strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
          strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
          dash: def.style.dash,
          fillColor: def.style.fillColor,
          fillOpacity: def.style.fillOpacity,
          withLabel: false,
        });
      }
      return;
    }

    if (def.kind === 'polar_curve') {
      const polarSegs = ev && ev.kind === 'polar_curve' ? ev.polarSegments ?? [] : [];
      const splitNeg = Boolean(def.showNegativeRadiusStyle);
      const posSegs = splitNeg
        ? polarSegs.filter((s) => !s.isNegativeRadius).map((s) => s.points)
        : polarSegs.map((s) => s.points);
      const posXY = flattenSegmentsToXY(posSegs);
      const curve = entry.primary as unknown as RuntimeElement & { dataX: number[]; dataY: number[] };
      curve.dataX = posXY.xs;
      curve.dataY = posXY.ys;
      curve.setAttribute({
        name: def.name,
        visible,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        dash: def.style.dash,
        withLabel: false,
      });
      if (splitNeg && entry.auxiliaries[0]) {
        const negSegs = polarSegs.filter((s) => s.isNegativeRadius).map((s) => s.points);
        const negXY = flattenSegmentsToXY(negSegs);
        const negCurve = entry.auxiliaries[0] as unknown as RuntimeElement & {
          dataX: number[];
          dataY: number[];
        };
        negCurve.dataX = negXY.xs;
        negCurve.dataY = negXY.ys;
        negCurve.setAttribute({
          visible: visible && negXY.xs.length > 0,
          strokeColor: isSelected ? palette.selectedStroke : (def.negativeRadiusColor ?? '#e11d48'),
          strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        });
      }
      return;
    }

    if (def.kind === 'inequality_region') {
      const regData = ev && ev.kind === 'inequality_region' ? ev.regionData : undefined;
      const fillXY = flattenClosedPolygonsToXY(regData?.fillPolygons);
      const hatchXY = flattenLinePairsToXY(regData?.hatchSegments);
      const solidXY = flattenLinePairsToXY(regData?.solidBoundarySegments);
      const dashedXY = flattenLinePairsToXY(regData?.dashedBoundarySegments);
      const hatchMode = def.hatchPattern ?? 'solid';
      const showBoundary = def.showBoundary ?? true;
      const effectiveFillOpacity =
        hatchMode === 'none'
          ? 0
          : hatchMode === 'transparent'
            ? Math.min(0.12, def.style.fillOpacity)
            : hatchMode === 'solid'
              ? def.style.fillOpacity
              : Math.min(0.14, def.style.fillOpacity * 0.55);

      const fillCurve = entry.primary as unknown as RuntimeElement & { dataX: number[]; dataY: number[] };
      fillCurve.dataX = fillXY.xs;
      fillCurve.dataY = fillXY.ys;
      fillCurve.setAttribute({
        visible: visible && fillXY.xs.length > 0 && effectiveFillOpacity > 0,
        fillColor: def.style.fillColor,
        fillOpacity: effectiveFillOpacity,
      });

      const hatchCurve = entry.auxiliaries[0] as unknown as (RuntimeElement & { dataX: number[]; dataY: number[] }) | undefined;
      if (hatchCurve) {
        hatchCurve.dataX = hatchXY.xs;
        hatchCurve.dataY = hatchXY.ys;
        hatchCurve.setAttribute({
          visible: visible && hatchXY.xs.length > 0,
          strokeColor: def.style.strokeColor,
        });
      }

      const solidCurve = entry.auxiliaries[1] as unknown as (RuntimeElement & { dataX: number[]; dataY: number[] }) | undefined;
      if (solidCurve) {
        solidCurve.dataX = solidXY.xs;
        solidCurve.dataY = solidXY.ys;
        solidCurve.setAttribute({
          visible: visible && showBoundary && solidXY.xs.length > 0,
          strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
          strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        });
      }

      const dashedCurve = entry.auxiliaries[2] as unknown as (RuntimeElement & { dataX: number[]; dataY: number[] }) | undefined;
      if (dashedCurve) {
        dashedCurve.dataX = dashedXY.xs;
        dashedCurve.dataY = dashedXY.ys;
        dashedCurve.setAttribute({
          visible: visible && showBoundary && dashedXY.xs.length > 0,
          strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
          strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        });
      }
      return;
    }

    if (def.kind === 'numerical_analysis') {
      const naEv = ev && ev.kind === 'numerical_analysis' ? ev : undefined;
      const shadeXY = flattenClosedPolygonsToXY(naEv?.shadedPolygons);
      const vizXY = flattenClosedPolygonsToXY(naEv?.vizPolygons);
      const shadeCurve = entry.primary as unknown as RuntimeElement & { dataX: number[]; dataY: number[] };
      shadeCurve.dataX = shadeXY.xs;
      shadeCurve.dataY = shadeXY.ys;
      shadeCurve.setAttribute({
        visible: visible && shadeXY.xs.length > 0,
        fillColor: def.style.fillColor,
        fillOpacity: def.style.fillOpacity,
      });
      const vizCurve = entry.auxiliaries[0] as unknown as (RuntimeElement & { dataX: number[]; dataY: number[] }) | undefined;
      if (vizCurve) {
        vizCurve.dataX = vizXY.xs;
        vizCurve.dataY = vizXY.ys;
        vizCurve.setAttribute({
          visible: visible && vizXY.xs.length > 0,
          strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
          fillColor: def.style.fillColor,
        });
      }
      return;
    }

    if (
      def.kind === 'function_plot' ||
      def.kind === 'parametric_curve' ||
      def.kind === 'circular_arc' ||
      def.kind === 'circular_sector' ||
      def.kind === 'implicit_curve' ||
      isConicKind(def.kind) ||
      isMarkerKind(def.kind)
    ) {
      const segs = ev && 'segments' in ev ? ev.segments : undefined;
      const { xs, ys } = flattenSegmentsToXY(segs);
      const curve = entry.primary as unknown as RuntimeElement & { dataX: number[]; dataY: number[] };
      curve.dataX = xs;
      curve.dataY = ys;
      curve.setAttribute({
        name: def.name,
        visible,
        strokeColor: isSelected ? palette.selectedStroke : def.style.strokeColor,
        strokeWidth: isSelected ? def.style.strokeWidth + 1.2 : def.style.strokeWidth,
        dash: def.style.dash,
        ...(def.kind === 'circular_sector'
          ? { fillColor: def.style.fillColor, fillOpacity: def.style.fillOpacity > 0 ? def.style.fillOpacity : 0.16 }
          : {}),
        withLabel: false,
      });
    }
  }

  private bindPointDragHandlers(
    docId: ObjectId,
    kind: 'free_point' | 'point_on_object',
    pt: JXG.Point
  ): void {
    pt.on('down', (e?: Event) => {
      if (e && 'button' in e && (e as MouseEvent).button !== 0) return;
      if (e && ((e as MouseEvent).ctrlKey || (e as MouseEvent).metaKey || (e as MouseEvent).shiftKey)) return;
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
    this.latestEvals = evaluateDocument(
      this.currentDoc,
      { ...this.currentOverrides, [draggedId]: override },
      this.currentViewportBBox
    );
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
        this.latestEvals = evaluateDocument(
          this.currentDoc,
          this.currentOverrides,
          this.currentViewportBBox
        );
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
        this.updateRuntimeEntry(def, entry, this.latestEvals.get(id), false, palette);
      }
      this.syncSelectionHalos();
      this.syncPolarGrid(this.currentDoc);
    }

    this.board.update();
  }

  private bindBoardEvents(): void {
    if (!this.board) return;

    this.board.on('down', (e: Event) => {
      if (e && 'button' in e && (e as MouseEvent).button !== 0) return;
      const pos = JXG.getPosition(e, 0);
      this.pointerDownScreen = { x: pos[0] ?? 0, y: pos[1] ?? 0 };
    });

    this.board.on('up', (e: Event) => {
      if (this.dragSession) {
        this.finalizeDrag(this.dragSession.docId);
        this.pointerDownScreen = null;
        return;
      }

      if (e && 'button' in e && (e as MouseEvent).button !== 0) {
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
      const me = e as MouseEvent;
      this.callbacks.onBoardClick([x, y], hitId, {
        ctrlOrMeta: Boolean(me.ctrlKey || me.metaKey),
        shift: Boolean(me.shiftKey),
      });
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
        if (typeof requestAnimationFrame === 'undefined') {
          this.resize();
          return;
        }
        if (this.resizeRafId !== null) {
          cancelAnimationFrame(this.resizeRafId);
        }
        this.resizeRafId = requestAnimationFrame(() => {
          this.resizeRafId = null;
          this.resize();
        });
      });
      // Observe parent (<main>) so collapsing/expanding sidebars always triggers resize
      this.resizeObserver.observe(container.parentElement ?? container);
    }
  }

  private syncSquareGrid(): number {
    if (!this.board) return 1;
    const raw = this.board.getBoundingBox();
    const bbox: BoundingBox = [
      raw[0] ?? DEFAULT_BOUNDING_BOX[0],
      raw[1] ?? DEFAULT_BOUNDING_BOX[1],
      raw[2] ?? DEFAULT_BOUNDING_BOX[2],
      raw[3] ?? DEFAULT_BOUNDING_BOX[3],
    ];
    const widthPx = Math.max(1, this.board.canvasWidth || this.container?.clientWidth || 800);
    const heightPx = Math.max(1, this.board.canvasHeight || this.container?.clientHeight || 600);
    const step = computeSharedSquareGridStep(bbox, widthPx, heightPx, 64);

    const axes = this.board.defaultAxes as unknown as { x?: RuntimeAxis; y?: RuntimeAxis } | undefined;
    if (axes?.x?.defaultTicks) {
      axes.x.defaultTicks.setAttribute({
        insertTicks: false,
        ticksDistance: step,
        minorTicks: 0,
      });
    }
    if (axes?.y?.defaultTicks) {
      axes.y.defaultTicks.setAttribute({
        insertTicks: false,
        ticksDistance: step,
        minorTicks: 0,
      });
    }
    const grids = this.board.grids as unknown as RuntimeElement[] | undefined;
    if (grids) {
      for (const grid of grids) {
        grid.setAttribute({
          majorStep: [step, step],
        });
      }
    }
    if (this.container) {
      const unitX = Number.isFinite(this.board.unitX) ? this.board.unitX : 0;
      const unitY = Number.isFinite(this.board.unitY) ? this.board.unitY : 0;
      this.container.dataset.gridStepX = String(step);
      this.container.dataset.gridStepY = String(step);
      this.container.dataset.unitX = unitX.toFixed(6);
      this.container.dataset.unitY = unitY.toFixed(6);
      this.container.dataset.gridCellWidthPx = (step * unitX).toFixed(4);
      this.container.dataset.gridCellHeightPx = (step * unitY).toFixed(4);
    }
    return step;
  }

  private emitViewportMetrics(): void {
    if (!this.board) return;
    this.syncSquareGrid();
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
    this.currentViewportBBox = bbox;
    this.callbacks.onViewportChange(bbox, zoomPercent, axisScaleRatio);

    // Re-evaluate viewport-dependent curves (functions, parabolas, hyperbolas, conics, polar) on zoom/pan
    if (this.currentDoc && !this.isUpdatingViewportCurves) {
      this.syncPolarGrid(this.currentDoc);
      const hasViewportCurves = Object.values(this.currentDoc.objects).some(
        (o) =>
          o.kind === 'function_plot' ||
          o.kind === 'conic_parabola' ||
          o.kind === 'conic_hyperbola' ||
          o.kind === 'general_conic' ||
          o.kind === 'conic_five_points' ||
          o.kind === 'parabola_four_points' ||
          o.kind === 'polar_curve' ||
          o.kind === 'implicit_curve' ||
          o.kind === 'inequality_region' ||
          o.kind === 'numerical_analysis' ||
          o.kind === 'numerical_intersection'
      );
      if (hasViewportCurves) {
        this.isUpdatingViewportCurves = true;
        try {
          this.latestEvals = evaluateDocument(
            this.currentDoc,
            this.currentOverrides,
            this.currentViewportBBox
          );
          const palette = THEME_PALETTE[this.theme];
          for (const [id, entry] of this.registry.entries()) {
            const def = this.currentDoc.objects[id];
            if (!def) continue;
            if (
              def.kind === 'function_plot' ||
              def.kind === 'conic_parabola' ||
              def.kind === 'conic_hyperbola' ||
              def.kind === 'general_conic' ||
              def.kind === 'conic_five_points' ||
              def.kind === 'parabola_four_points' ||
              def.kind === 'polar_curve' ||
              def.kind === 'implicit_curve' ||
              def.kind === 'inequality_region' ||
              def.kind === 'numerical_analysis' ||
              def.kind === 'numerical_intersection'
            ) {
              this.updateRuntimeEntry(
                def,
                entry,
                this.latestEvals.get(id),
                false,
                palette
              );
            }
          }
        } finally {
          this.isUpdatingViewportCurves = false;
        }
      }
    }
  }
}
