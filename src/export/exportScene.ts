import {
  evaluateDocument,
  type EvaluatedObject,
  type Vec2,
} from '../geometry/evaluation/evaluator';
import { clipLineToBBox } from '../geometry/constructions/generalConic';
import type { PolylineSegment } from '../geometry/constructions/functionsAndConics';
import {
  DEFAULT_BOUNDING_BOX,
  isCircleKind,
  isInfiniteLineKind,
  isLinearKind,
  isPointKind,
  isPolygonKind,
  shouldRenderRightAngleSquare,
  type BoundingBox,
  type GeometryDocument,
  type ObjectId,
} from '../geometry/model/document';
import {
  resolveEffectiveLabelOffset,
  resolveLeaderLineGeometry,
  resolveObjectAnchor,
  resolveObjectLabelColor,
  resolveObjectLabelContent,
} from '../geometry/labels/labelEngine';
import type { CompiledExportLabel } from './mathSvgRenderer';
import { degToRad, formatAngleLabel, formatPiFractionLatex } from '../mathematics/polar';
import {
  ACADEMIC_STYLE_PRESETS,
  type AcademicStylePreset,
  type AcademicStylePresetId,
} from './stylePresets';

export interface ExportOptions {
  widthMm: number;
  heightMm: number;
  boundsMode: 'viewport' | 'content' | 'manual';
  manualBounds?: BoundingBox;
  padding: number;
  stylePreset: AcademicStylePresetId;
  showAxes: boolean;
  showGrid: boolean;
  includeLabels: boolean;
  includeAuxiliary: boolean;
  transparentBackground: boolean;
  selectedOnly?: ReadonlySet<ObjectId>;
  precision: number;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  widthMm: 160,
  heightMm: 120,
  boundsMode: 'viewport',
  padding: 1.0,
  stylePreset: 'default',
  showAxes: true,
  showGrid: true,
  includeLabels: true,
  includeAuxiliary: true,
  transparentBackground: false,
  precision: 3,
};

export interface ScenePoint {
  id: ObjectId;
  name: string;
  x: number;
  y: number;
  radiusPt: number;
  fillColor: string;
  strokeColor: string;
  labelVisible: boolean;
  labelOffsetX: number;
  labelOffsetY: number;
  labelText?: string;
  labelContentType?: 'plain' | 'latex' | 'mixed';
  labelColor?: string;
  labelFontSize?: number;
  auxiliary: boolean;
}

export interface SceneLinear {
  id: ObjectId;
  name: string;
  kind: 'line' | 'segment' | 'ray' | 'vector';
  p1: Vec2;
  p2: Vec2;
  strokeColor: string;
  strokeWidth: number;
  dash: 0 | 1 | 2 | 3;
  auxiliary: boolean;
}

export interface SceneCircle {
  id: ObjectId;
  name: string;
  center: Vec2;
  radius: number;
  strokeColor: string;
  strokeWidth: number;
  dash: 0 | 1 | 2 | 3;
  fillColor: string;
  fillOpacity: number;
  auxiliary: boolean;
}

export interface ScenePolygon {
  id: ObjectId;
  name: string;
  vertices: Vec2[];
  strokeColor: string;
  strokeWidth: number;
  dash: 0 | 1 | 2 | 3;
  fillColor: string;
  fillOpacity: number;
  auxiliary: boolean;
}

export interface SceneCurve {
  id: ObjectId;
  name: string;
  kind:
    | 'function_plot'
    | 'parametric_curve'
    | 'circular_arc'
    | 'conic_parabola'
    | 'conic_ellipse'
    | 'conic_hyperbola'
    | 'general_conic'
    | 'polar_curve'
    | 'implicit_curve';
  segments: PolylineSegment[];
  strokeColor: string;
  strokeWidth: number;
  dash: 0 | 1 | 2 | 3;
  expression?: string;
  paramName?: string;
  xExpr?: string;
  yExpr?: string;
  tMin?: number;
  tMax?: number;
  conicCenter?: Vec2;
  semiMajorA?: number;
  semiMinorB?: number;
}

export interface SceneMarker {
  id: ObjectId;
  name: string;
  kind: 'right_angle_marker' | 'equal_length_marker' | 'equal_angle_marker' | 'parallel_marker' | 'angle_arc';
  segments: PolylineSegment[];
  strokeColor: string;
  strokeWidth: number;
  labelText?: string;
  labelPos?: Vec2;
}

export interface SceneText {
  id: ObjectId;
  name: string;
  x: number;
  y: number;
  text: string;
  contentType: 'plain' | 'latex' | 'mixed';
  displayMode: boolean;
  fontSize: number;
  color: string;
  fontFamily: string;
}

export interface SceneRegion {
  id: ObjectId;
  name: string;
  fillPolygons: Vec2[][];
  hatchSegments: Array<[Vec2, Vec2]>;
  solidBoundarySegments: Array<[Vec2, Vec2]>;
  dashedBoundarySegments: Array<[Vec2, Vec2]>;
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
  strokeWidth: number;
  hatchPattern: string;
  showBoundary: boolean;
  auxiliary: boolean;
}

export interface SceneLeaderLine {
  id: ObjectId;
  p1: Vec2;
  p2: Vec2;
  style: 'solid' | 'dashed' | 'dotted';
  width: number;
  opacity: number;
  color: string;
}

export interface ExportScene {
  widthMm: number;
  heightMm: number;
  /** Final equal-aspect mathematical bounds [xMin, yMax, xMax, yMin] */
  bounds: BoundingBox;
  preset: AcademicStylePreset;
  options: ExportOptions;
  regions: SceneRegion[];
  points: ScenePoint[];
  linears: SceneLinear[];
  circles: SceneCircle[];
  polygons: ScenePolygon[];
  curves: SceneCurve[];
  markers: SceneMarker[];
  texts: SceneText[];
  leaders: SceneLeaderLine[];
  compiledLabels?: Record<string, CompiledExportLabel>;
  warnings?: string[];
  skippedUndefinedCount: number;
}

/**
 * Exact parametric clipping of an infinite line or ray to axis-aligned bounds [xMin, yMax, xMax, yMin].
 */
export function clipLineToBounds(
  p1: Vec2,
  p2: Vec2,
  bounds: BoundingBox,
  domain: 'line' | 'ray' | 'segment'
): [Vec2, Vec2] | null {
  const [xMin, yMax, xMax, yMin] = bounds;
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  if (Math.hypot(dx, dy) < 1e-12) return null;

  let tMin = domain === 'line' ? -Infinity : 0;
  let tMax = domain === 'segment' ? 1 : Infinity;

  const clipAxis = (p0: number, d: number, minVal: number, maxVal: number): boolean => {
    if (Math.abs(d) < 1e-12) {
      return p0 >= minVal && p0 <= maxVal;
    }
    let t1 = (minVal - p0) / d;
    let t2 = (maxVal - p0) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    return tMin <= tMax;
  };

  if (!clipAxis(p1[0], dx, xMin, xMax)) return null;
  if (!clipAxis(p1[1], dy, yMin, yMax)) return null;
  if (!Number.isFinite(tMin) || !Number.isFinite(tMax)) return null;

  return [
    [p1[0] + tMin * dx, p1[1] + tMin * dy],
    [p1[0] + tMax * dx, p1[1] + tMax * dy],
  ];
}

function fitBoundsToAspect(raw: BoundingBox, widthMm: number, heightMm: number): BoundingBox {
  const [xMin, yMax, xMax, yMin] = raw;
  const w = Math.max(1e-6, xMax - xMin);
  const h = Math.max(1e-6, yMax - yMin);
  const cx = (xMin + xMax) / 2;
  const cy = (yMin + yMax) / 2;
  const targetRatio = Math.max(0.1, widthMm / Math.max(1, heightMm));
  const curRatio = w / h;

  if (curRatio < targetRatio) {
    const newW = h * targetRatio;
    return [cx - newW / 2, cy + h / 2, cx + newW / 2, cy - h / 2];
  }
  const newH = w / targetRatio;
  return [cx - w / 2, cy + newH / 2, cx + w / 2, cy - newH / 2];
}

function computeContentBounds(
  doc: GeometryDocument,
  evals: Map<ObjectId, EvaluatedObject>,
  padding: number
): BoundingBox {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const add = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (const id of doc.constructionOrder) {
    const def = doc.objects[id];
    const ev = evals.get(id);
    if (!def || !def.visible || !ev || ev.status !== 'defined') continue;
    if ('x' in ev && ev.x !== undefined && ev.y !== undefined) add(ev.x, ev.y);
    if (
      'p1' in ev &&
      ev.p1 &&
      ev.p2 &&
      (def.kind === 'segment_two_points' ||
        def.kind === 'vector_two_points' ||
        (ev.kind === 'transformed_object' &&
          (ev.shapeKind === 'segment' || ev.shapeKind === 'vector')))
    ) {
      add(ev.p1[0], ev.p1[1]);
      add(ev.p2[0], ev.p2[1]);
    }
    if ('center' in ev && ev.center && ev.radius !== undefined) {
      add(ev.center[0] - ev.radius, ev.center[1] - ev.radius);
      add(ev.center[0] + ev.radius, ev.center[1] + ev.radius);
    }
    if ('vertices' in ev && ev.vertices) {
      for (const v of ev.vertices) add(v[0], v[1]);
    }
    if ('segments' in ev && ev.segments) {
      for (const poly of ev.segments) {
        for (const p of poly) add(p[0], p[1]);
      }
    }
    if (ev.kind === 'measurement' && ev.angleVertices) {
      add(ev.angleVertices[1][0], ev.angleVertices[1][1]);
    }
  }

  if (!Number.isFinite(minX)) return [...DEFAULT_BOUNDING_BOX];
  const pad = Math.max(0.5, padding);
  return [minX - pad, maxY + pad, maxX + pad, minY - pad];
}

/**
 * Build a pure, frozen, renderer-independent ExportScene from GeometryDocument.
 * Does NOT mutate the persistent document and does NOT read from the live JSXGraph DOM.
 */
export function buildExportScene(
  doc: GeometryDocument,
  partialOptions: Partial<ExportOptions> = {},
  viewportBounds?: BoundingBox
): ExportScene {
  const options: ExportOptions = { ...DEFAULT_EXPORT_OPTIONS, ...partialOptions };
  const widthMm = Math.max(20, Math.min(1000, options.widthMm));
  const heightMm = Math.max(20, Math.min(1000, options.heightMm));
  const preset = ACADEMIC_STYLE_PRESETS[options.stylePreset] ?? ACADEMIC_STYLE_PRESETS.default;

  // Initial evaluation to determine content bounds if requested
  const baseBounds: BoundingBox =
    options.boundsMode === 'manual' && options.manualBounds
      ? [...options.manualBounds]
      : viewportBounds
        ? [...viewportBounds]
        : [...doc.viewport.boundingBox];

  const initialEvals = evaluateDocument(doc, {}, baseBounds);
  const rawBounds =
    options.boundsMode === 'content'
      ? computeContentBounds(doc, initialEvals, options.padding)
      : baseBounds;

  const bounds = fitBoundsToAspect(rawBounds, widthMm, heightMm);
  // Final evaluation locked to exact equal-aspect export bounds (ensures viewport-dependent curves match!)
  const evals = evaluateDocument(doc, {}, bounds);

  const regions: SceneRegion[] = [];
  const points: ScenePoint[] = [];
  const linears: SceneLinear[] = [];
  const circles: SceneCircle[] = [];
  const polygons: ScenePolygon[] = [];
  const curves: SceneCurve[] = [];
  const markers: SceneMarker[] = [];
  const texts: SceneText[] = [];
  const leaders: SceneLeaderLine[] = [];
  let skippedUndefinedCount = 0;

  const [bxMinAll, byMaxAll, bxMaxAll, byMinAll] = bounds;
  const MM_TO_PX_EXPORT = 96 / 25.4;
  const exportWidthPx = Math.max(1, widthMm * MM_TO_PX_EXPORT);
  const exportHeightPx = Math.max(1, heightMm * MM_TO_PX_EXPORT);
  const worldPerPxX = Math.max(1e-9, bxMaxAll - bxMinAll) / exportWidthPx;
  const worldPerPxY = Math.max(1e-9, byMaxAll - byMinAll) / exportHeightPx;
  const evalsRecord: Record<ObjectId, EvaluatedObject> = {};
  for (const [eid, eobj] of evals.entries()) evalsRecord[eid] = eobj;
  const placedLabelBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  const emittedCustomLabelIds = new Set<string>();

  const emitLeaderForLabel = (
    def: GeometryDocument['objects'][string],
    ev: EvaluatedObject,
    anchorWorld: Vec2,
    ox: number,
    oy: number,
    labelText: string,
    fontSize: number,
    labelColor: string
  ) => {
    const anchorSx = ((anchorWorld[0] - bounds[0]) / Math.max(1e-9, bounds[2] - bounds[0])) * exportWidthPx;
    const anchorSy = ((bounds[1] - anchorWorld[1]) / Math.max(1e-9, bounds[1] - bounds[3])) * exportHeightPx;
    const estW = Math.min(200, Math.max(24, labelText.length * 7.5 + 10));
    const estH = fontSize + 10;
    const geo = resolveLeaderLineGeometry({
      def,
      ev,
      anchorX: anchorSx,
      anchorY: anchorSy,
      labelBox: {
        left: anchorSx + ox - estW * 0.2,
        top: anchorSy - oy - estH * 0.5,
        width: estW,
        height: estH,
      },
      labelColor,
      grayscale: preset.monochrome,
    });
    if (!geo) return;
    leaders.push({
      id: `${def.id}__leader`,
      p1: [bounds[0] + geo.x1 * worldPerPxX, bounds[1] - geo.y1 * worldPerPxY],
      p2: [bounds[0] + geo.x2 * worldPerPxX, bounds[1] - geo.y2 * worldPerPxY],
      style: geo.style,
      width: geo.width,
      opacity: geo.opacity,
      color: geo.color,
    });
  };

  const pushResolvedPoint = (
    def: GeometryDocument['objects'][string],
    ev: EvaluatedObject,
    x: number,
    y: number,
    opts: { radiusPt: number; fillColor: string; strokeColor: string }
  ) => {
    const lbl = resolveObjectLabelContent(def, ev);
    const [ox, oy] = resolveEffectiveLabelOffset({
      def,
      anchorWorld: [x, y],
      objects: doc.objects,
      evals: evalsRecord,
      bbox: bounds,
      boardWidthPx: exportWidthPx,
      boardHeightPx: exportHeightPx,
      placedBoxes: placedLabelBoxes,
    });
    const labelColor = resolveObjectLabelColor(def, {
      fallbackColor: preset.labelColor,
      grayscale: preset.monochrome,
      evaluation: ev,
    });
    const labelFontSize = def.style.fontSize * preset.fontSizeScale;
    const labelVisible = options.includeLabels && def.style.labelVisible && !lbl.hidden;
    points.push({
      id: def.id,
      name: def.name,
      x,
      y,
      radiusPt: opts.radiusPt,
      fillColor: opts.fillColor,
      strokeColor: opts.strokeColor,
      labelVisible,
      labelOffsetX: ox,
      labelOffsetY: oy,
      labelText: lbl.text,
      labelContentType: lbl.contentType,
      labelColor,
      labelFontSize,
      auxiliary: def.auxiliary,
    });
    if (labelVisible && lbl.text.trim()) {
      emitLeaderForLabel(def, ev, [x, y], ox, oy, lbl.text, labelFontSize, labelColor);
    }
  };

  const emitCustomNonPointLabel = (def: GeometryDocument['objects'][string], ev: EvaluatedObject) => {
    if (emittedCustomLabelIds.has(def.id)) return;
    if (!options.includeLabels || !def.style.labelVisible) return;
    const valMode = def.style.labelValueDisplayMode;
    if (valMode === 'hidden') return;
    const hasCustomLabel =
      (def.style.labelMode !== undefined && def.style.labelMode !== 'name') ||
      valMode === 'value_only' ||
      valMode === 'label_and_value' ||
      Boolean(def.style.labelCaption && def.style.labelCaption.trim().length > 0) ||
      def.style.labelPlacementMode === 'manual';
    if (!hasCustomLabel) return;
    const anchor = resolveObjectAnchor(def, ev, bounds);
    if (!anchor) return;
    const content = resolveObjectLabelContent(def, ev);
    if (content.hidden || !content.text.trim()) return;
    const [ox, oy] = resolveEffectiveLabelOffset({
      def,
      anchorWorld: anchor,
      objects: doc.objects,
      evals: evalsRecord,
      bbox: bounds,
      boardWidthPx: exportWidthPx,
      boardHeightPx: exportHeightPx,
      placedBoxes: placedLabelBoxes,
    });
    const labelColor = resolveObjectLabelColor(def, {
      fallbackColor: preset.labelColor,
      grayscale: preset.monochrome,
      evaluation: ev,
    });
    const labelFontSize = def.style.fontSize * preset.fontSizeScale;
    emittedCustomLabelIds.add(def.id);
    texts.push({
      id: `${def.id}__label`,
      name: `${def.name}_label`,
      x: anchor[0] + ox * worldPerPxX,
      y: anchor[1] + oy * worldPerPxY,
      text: content.text,
      contentType: content.contentType,
      displayMode: false,
      fontSize: labelFontSize,
      color: labelColor,
      fontFamily: preset.fontFamily,
    });
    emitLeaderForLabel(def, ev, anchor, ox, oy, content.text, labelFontSize, labelColor);
  };

  const resolveStroke = (orig: string, isAux: boolean) =>
    preset.monochrome ? (isAux ? preset.auxiliaryStroke : preset.lineStroke) : orig;
  const resolveFill = (orig: string) => (preset.monochrome ? preset.lineStroke : orig);

  // Phase A2: Emit native vector Polar Grid circles, radial lines, and angle/radius labels when active
  const gridMode = doc.viewport.gridMode ?? 'cartesian';
  const emitPolarGrid = options.showGrid && (gridMode === 'polar' || gridMode === 'both');
  if (emitPolarGrid) {
    const [bxMin, byMax, bxMax, byMin] = bounds;
    const maxR = Math.max(
      Math.hypot(bxMin, byMax),
      Math.hypot(bxMax, byMax),
      Math.hypot(bxMin, byMin),
      Math.hypot(bxMax, byMin),
      2
    );
    const rawStep = maxR / 6;
    const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(1e-6, rawStep))));
    const norm = rawStep / pow10;
    const rStep = (norm <= 1.5 ? 1 : norm <= 3.5 ? 2 : norm <= 7.5 ? 5 : 10) * pow10;
    const numRings = Math.min(10, Math.max(2, Math.ceil(maxR / rStep)));
    const outerR = numRings * rStep;
    const angleStepDeg = doc.viewport.polarAngleStepDeg ?? 30;
    const angleUnit = doc.viewport.polarAngleUnit ?? 'rad';
    const showLabels = options.includeLabels && doc.viewport.polarShowLabels !== false;

    for (let k = 1; k <= numRings; k++) {
      const rad = k * rStep;
      circles.push({
        id: `__polar_ring_${k}`,
        name: '',
        center: [0, 0],
        radius: rad,
        strokeColor: preset.gridColor,
        strokeWidth: 0.7,
        dash: 0,
        fillColor: 'none',
        fillOpacity: 0,
        auxiliary: true,
      });
      if (showLabels && k <= 6 && rad <= bxMax - rStep * 0.2) {
        texts.push({
          id: `__polar_rlbl_${k}`,
          name: '',
          x: rad + rStep * 0.08,
          y: rStep * 0.14,
          text: `${Number(rad.toFixed(3))}`,
          contentType: 'plain',
          fontSize: 8,
          color: preset.axisColor,
          fontFamily: 'sans-serif',
          displayMode: false,
        });
      }
    }

    const labelR = Math.min(outerR * 0.72, Math.max(Math.min(Math.abs(bxMax), Math.abs(byMax)) * 0.84, rStep * 2));
    for (let deg = 0; deg < 360; deg += angleStepDeg) {
      const ang = degToRad(deg);
      const clipped = clipLineToBounds(
        [0, 0],
        [outerR * Math.cos(ang), outerR * Math.sin(ang)],
        bounds,
        'segment'
      );
      if (clipped) {
        linears.push({
          id: `__polar_ray_${deg}`,
          name: '',
          kind: 'segment',
          p1: clipped[0],
          p2: clipped[1],
          strokeColor: preset.gridColor,
          strokeWidth: deg % 90 === 0 ? 0.8 : 0.6,
          dash: deg % 90 === 0 ? 0 : 1,
          auxiliary: true,
        });
      }
      if (showLabels && deg % (angleStepDeg === 15 ? 30 : angleStepDeg) === 0) {
        const lx = labelR * Math.cos(ang);
        const ly = labelR * Math.sin(ang);
        if (lx >= bxMin && lx <= bxMax && ly >= byMin && ly <= byMax) {
          texts.push({
            id: `__polar_albl_${deg}`,
            name: '',
            x: lx,
            y: ly,
            text: angleUnit === 'rad' ? formatPiFractionLatex(ang) : formatAngleLabel(ang, 'deg'),
            contentType: angleUnit === 'rad' ? 'latex' : 'plain',
            fontSize: 8,
            color: preset.axisColor,
            fontFamily: 'sans-serif',
            displayMode: false,
          });
        }
      }
    }
  }

  for (const id of doc.constructionOrder) {
    const def = doc.objects[id];
    if (!def || !def.visible) continue;
    if (!options.includeAuxiliary && def.auxiliary) continue;
    if (options.selectedOnly && options.selectedOnly.size > 0 && !options.selectedOnly.has(id)) {
      continue;
    }

    const ev = evals.get(id);
    if (!ev || ev.status !== 'defined') {
      skippedUndefinedCount++;
      continue;
    }

    const strokeWidth = def.style.strokeWidth * preset.strokeWidthScale;
    const dash: 0 | 1 | 2 | 3 = def.auxiliary && preset.monochrome ? preset.auxiliaryDash : def.style.dash;

    if (isPointKind(def.kind) && 'x' in ev && ev.x !== undefined && ev.y !== undefined) {
      pushResolvedPoint(def, ev, ev.x, ev.y, {
        radiusPt: def.style.pointSize * preset.pointSizeScale,
        fillColor: preset.monochrome ? preset.pointFill : def.style.fillColor,
        strokeColor: preset.pointStroke,
      });
      continue;
    }

    if (isLinearKind(def.kind) && 'p1' in ev && ev.p1 && ev.p2) {
      const domain = isInfiniteLineKind(def.kind)
        ? 'line'
        : def.kind === 'ray_two_points'
          ? 'ray'
          : 'segment';
      const clipped = clipLineToBounds(ev.p1, ev.p2, bounds, domain);
      if (clipped) {
        linears.push({
          id,
          name: def.name,
          kind: def.kind === 'vector_two_points' ? 'vector' : domain,
          p1: clipped[0],
          p2: clipped[1],
          strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
          strokeWidth,
          dash,
          auxiliary: def.auxiliary,
        });
      }
      emitCustomNonPointLabel(def, ev);
      continue;
    }

    if (isCircleKind(def.kind) && 'center' in ev && ev.center && ev.radius !== undefined) {
      circles.push({
        id,
        name: def.name,
        center: ev.center,
        radius: ev.radius,
        strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
        strokeWidth,
        dash,
        fillColor: resolveFill(def.style.fillColor),
        fillOpacity: def.style.fillOpacity * preset.fillOpacityScale,
        auxiliary: def.auxiliary,
      });
      emitCustomNonPointLabel(def, ev);
      continue;
    }

    if (isPolygonKind(def.kind) && 'vertices' in ev && ev.vertices && ev.vertices.length >= 3) {
      polygons.push({
        id,
        name: def.name,
        vertices: ev.vertices,
        strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
        strokeWidth,
        dash,
        fillColor: resolveFill(def.style.fillColor),
        fillOpacity: def.style.fillOpacity * preset.fillOpacityScale,
        auxiliary: def.auxiliary,
      });
      emitCustomNonPointLabel(def, ev);
      continue;
    }

    if (def.kind === 'transformed_object' && ev.kind === 'transformed_object') {
      if (ev.shapeKind === 'point' && ev.x !== undefined && ev.y !== undefined) {
        pushResolvedPoint(def, ev, ev.x, ev.y, {
          radiusPt: def.style.pointSize * preset.pointSizeScale,
          fillColor: preset.monochrome ? preset.pointFill : def.style.fillColor,
          strokeColor: preset.pointStroke,
        });
      } else if (
        (ev.shapeKind === 'line' ||
          ev.shapeKind === 'segment' ||
          ev.shapeKind === 'ray' ||
          ev.shapeKind === 'vector') &&
        ev.p1 &&
        ev.p2
      ) {
        const dom = ev.shapeKind === 'vector' ? 'segment' : ev.shapeKind;
        const clipped = clipLineToBounds(ev.p1, ev.p2, bounds, dom);
        if (clipped) {
          linears.push({
            id,
            name: def.name,
            kind: ev.shapeKind,
            p1: clipped[0],
            p2: clipped[1],
            strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
            strokeWidth,
            dash,
            auxiliary: def.auxiliary,
          });
        }
        emitCustomNonPointLabel(def, ev);
      } else if (ev.shapeKind === 'circle' && ev.center && ev.radius !== undefined) {
        circles.push({
          id,
          name: def.name,
          center: ev.center,
          radius: ev.radius,
          strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
          strokeWidth,
          dash,
          fillColor: resolveFill(def.style.fillColor),
          fillOpacity: def.style.fillOpacity * preset.fillOpacityScale,
          auxiliary: def.auxiliary,
        });
        emitCustomNonPointLabel(def, ev);
      } else if (ev.shapeKind === 'polygon' && ev.vertices && ev.vertices.length >= 3) {
        polygons.push({
          id,
          name: def.name,
          vertices: ev.vertices,
          strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
          strokeWidth,
          dash,
          fillColor: resolveFill(def.style.fillColor),
          fillOpacity: def.style.fillOpacity * preset.fillOpacityScale,
          auxiliary: def.auxiliary,
        });
        emitCustomNonPointLabel(def, ev);
      }
      continue;
    }

    if (def.kind === 'polar_curve' && ev.kind === 'polar_curve' && ev.polarSegments) {
      const splitNeg = Boolean(def.showNegativeRadiusStyle);
      const posSegs = splitNeg
        ? ev.polarSegments.filter((s) => !s.isNegativeRadius).map((s) => s.points)
        : ev.polarSegments.map((s) => s.points);
      if (posSegs.length > 0) {
        curves.push({
          id,
          name: def.name,
          kind: 'polar_curve',
          segments: posSegs,
          strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
          strokeWidth,
          dash,
          expression: def.expression,
        });
      }
      if (splitNeg) {
        const negSegs = ev.polarSegments.filter((s) => s.isNegativeRadius).map((s) => s.points);
        if (negSegs.length > 0) {
          curves.push({
            id: `${id}__neg`,
            name: `${def.name} (r<0)`,
            kind: 'polar_curve',
            segments: negSegs,
            strokeColor: resolveStroke(def.negativeRadiusColor ?? '#e11d48', true),
            strokeWidth,
            dash: 2,
            expression: def.expression,
          });
        }
      }
      emitCustomNonPointLabel(def, ev);
      continue;
    }

    if (def.kind === 'circular_sector' && ev.kind === 'circular_sector' && ev.segments && ev.segments[0] && ev.segments[0].length >= 3) {
      polygons.push({
        id,
        name: def.name,
        vertices: ev.segments[0],
        strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
        strokeWidth,
        dash,
        fillColor: resolveFill(def.style.fillColor),
        fillOpacity: def.style.fillOpacity > 0 ? def.style.fillOpacity : 0.16,
        auxiliary: def.auxiliary,
      });
      continue;
    }

    if (
      (def.kind === 'function_plot' ||
        def.kind === 'parametric_curve' ||
        def.kind === 'circular_arc' ||
        def.kind === 'conic_parabola' ||
        def.kind === 'conic_ellipse' ||
        def.kind === 'conic_hyperbola' ||
        def.kind === 'general_conic' ||
        def.kind === 'conic_five_points' ||
        def.kind === 'parabola_four_points' ||
        def.kind === 'implicit_curve') &&
      'segments' in ev &&
      ev.segments
    ) {
      if (ev.segments.length > 0) {
        curves.push({
          id,
          name: def.name,
          kind:
            def.kind === 'conic_five_points' || def.kind === 'parabola_four_points'
              ? 'general_conic'
              : def.kind,
          segments: ev.segments,
          strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
          strokeWidth,
          dash,
          expression: def.kind === 'function_plot' ? def.expression : undefined,
          paramName: def.kind === 'function_plot' || def.kind === 'parametric_curve' ? def.paramName : undefined,
          xExpr: def.kind === 'parametric_curve' ? def.xExpr : undefined,
          yExpr: def.kind === 'parametric_curve' ? def.yExpr : undefined,
          tMin: def.kind === 'parametric_curve' ? def.tMin : undefined,
          tMax: def.kind === 'parametric_curve' ? def.tMax : undefined,
          conicCenter:
            'conicCenter' in ev
              ? ev.conicCenter
              : ev.kind === 'general_conic' && ev.analysis?.center
                ? ev.analysis.center
                : undefined,
          semiMajorA:
            'semiMajorA' in ev
              ? ev.semiMajorA
              : ev.kind === 'general_conic' && ev.analysis?.semiMajor !== null
                ? ev.analysis?.semiMajor
                : undefined,
          semiMinorB:
            'semiMinorB' in ev
              ? ev.semiMinorB
              : ev.kind === 'general_conic' && ev.analysis?.semiMinor !== null
                ? ev.analysis?.semiMinor
                : undefined,
        });
      }

      // Export enabled analytic overlays & single_point for general_conic
      if (def.kind === 'general_conic' && ev.kind === 'general_conic' && ev.analysis) {
        const a = ev.analysis;
        if (a.classification === 'single_point' && a.center) {
          points.push({
            id: `${id}_pt`,
            name: def.name,
            x: a.center[0],
            y: a.center[1],
            radiusPt: Math.max(3.5, def.style.pointSize),
            fillColor: resolveStroke(def.style.strokeColor, def.auxiliary),
            strokeColor: '#ffffff',
            labelVisible: options.includeLabels && def.style.labelVisible,
            labelOffsetX: 6,
            labelOffsetY: 6,
            auxiliary: def.auxiliary,
          });
        }
        const pushOverlayLine = (
          suffix: string,
          line: { p1: Vec2; p2: Vec2; stdform: [number, number, number] },
          color: string,
          lineDash: 0 | 1 | 2 | 3
        ) => {
          const clipped = clipLineToBBox(line, bounds);
          if (!clipped) return;
          linears.push({
            id: `${id}_${suffix}`,
            name: suffix,
            kind: 'line',
            p1: clipped[0],
            p2: clipped[1],
            strokeColor: resolveStroke(color, true),
            strokeWidth: Math.max(1, strokeWidth * 0.65),
            dash: lineDash,
            auxiliary: true,
          });
        };
        if (def.showPrincipalAxes) {
          a.principalAxes.forEach((ax, i) => pushOverlayLine(`axis${i}`, ax, '#64748b', 2));
        }
        if (def.showDirectrices) {
          a.directrices.forEach((dr, i) => pushOverlayLine(`dir${i}`, dr, '#d97706', 1));
        }
        if ('showAsymptotes' in def && def.showAsymptotes) {
          a.asymptotes.forEach((as, i) => pushOverlayLine(`asym${i}`, as, '#e11d48', 2));
        }
        if ('showCenter' in def && def.showCenter && (a.center || a.vertex)) {
          const cPt = a.center ?? a.vertex!;
          points.push({
            id: `${id}_center`,
            name: a.vertex ? 'V' : 'C',
            x: cPt[0],
            y: cPt[1],
            radiusPt: 3.2,
            fillColor: '#0f172a',
            strokeColor: '#ffffff',
            labelVisible: options.includeLabels,
            labelOffsetX: 6,
            labelOffsetY: 6,
            auxiliary: true,
          });
        }
        if (def.showVertices) {
          a.vertices.forEach((v, i) =>
            points.push({
              id: `${id}_v${i}`,
              name: `V${i + 1}`,
              x: v[0],
              y: v[1],
              radiusPt: 3,
              fillColor: '#059669',
              strokeColor: '#ffffff',
              labelVisible: options.includeLabels,
              labelOffsetX: 6,
              labelOffsetY: 6,
              auxiliary: true,
            })
          );
        }
        if (def.showFoci) {
          a.foci.forEach((f, i) =>
            points.push({
              id: `${id}_f${i}`,
              name: `F${i + 1}`,
              x: f[0],
              y: f[1],
              radiusPt: 3.2,
              fillColor: '#e11d48',
              strokeColor: '#ffffff',
              labelVisible: options.includeLabels,
              labelOffsetX: 6,
              labelOffsetY: 6,
              auxiliary: true,
            })
          );
        }
      }
      emitCustomNonPointLabel(def, ev);
      continue;
    }

    if (def.kind === 'conic_feature' && ev.kind === 'conic_feature') {
      if (ev.shapeKind === 'point' && ev.x !== undefined && ev.y !== undefined) {
        pushResolvedPoint(def, ev, ev.x, ev.y, {
          radiusPt: def.style.pointSize,
          fillColor: resolveStroke(def.style.fillColor, def.auxiliary),
          strokeColor: '#ffffff',
        });
      } else if (ev.shapeKind === 'line' && ev.p1 && ev.p2 && ev.stdform) {
        const clipped = clipLineToBBox(
          { p1: ev.p1, p2: ev.p2, stdform: [ev.stdform[0], ev.stdform[1], ev.stdform[2]] },
          bounds
        );
        if (clipped) {
          linears.push({
            id,
            name: def.name,
            kind: 'line',
            p1: clipped[0],
            p2: clipped[1],
            strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
            strokeWidth,
            dash,
            auxiliary: def.auxiliary,
          });
        }
        emitCustomNonPointLabel(def, ev);
      }
      continue;
    }

    if (
      (def.kind === 'right_angle_marker' ||
        def.kind === 'equal_length_marker' ||
        def.kind === 'equal_angle_marker' ||
        def.kind === 'parallel_marker') &&
      ev.kind === def.kind &&
      'segments' in ev &&
      ev.segments &&
      ev.segments.length > 0
    ) {
      markers.push({
        id,
        name: def.name,
        kind: def.kind,
        segments: ev.segments,
        strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
        strokeWidth,
      });
      continue;
    }

    if (
      def.kind === 'measurement' &&
      (def.metric === 'angle_three_points' ||
        def.metric === 'angle_three_points_ccw' ||
        def.metric === 'angle_three_points_cw' ||
        def.metric === 'angle_three_points_reflex' ||
        def.metric === 'angle_lines') &&
      ev.kind === 'measurement' &&
      ev.angleVertices &&
      ev.angleDeg !== undefined
    ) {
      const [pA, pB, pC] = ev.angleVertices;
      const a1 = Math.atan2(pA[1] - pB[1], pA[0] - pB[0]);
      const a2 = Math.atan2(pC[1] - pB[1], pC[0] - pB[0]);
      let delta = a2 - a1;
      while (delta > Math.PI) delta -= 2 * Math.PI;
      while (delta < -Math.PI) delta += 2 * Math.PI;
      delta = ev.angleSweep ?? delta;
      const worldPerPx = Math.abs(bounds[2] - bounds[0]) / Math.max(exportWidthPx, 300);
      const armLen = Math.min(Math.hypot(pA[0] - pB[0], pA[1] - pB[1]), Math.hypot(pC[0] - pB[0], pC[1] - pB[1]));
      const rawR = def.arcSizePx !== undefined ? def.arcSizePx * worldPerPx : 0.7;
      const r = Math.min(Math.max(rawR, 0.15), Math.max(0.25, armLen * 0.45));
      const isRightAngle = shouldRenderRightAngleSquare(def, ev.value);
      const mid = a1 + delta / 2;
      const showLabel = options.includeLabels && def.style.labelVisible;
      const customCaption = def.style.labelCaption?.trim();
      const labelText = showLabel
        ? customCaption && def.style.labelMode && def.style.labelMode !== 'name'
          ? customCaption.replace(/^\$+|\$+$/g, '')
          : `${ev.angleDeg.toFixed(1)}°`
        : undefined;

      if (isRightAngle) {
        const s = r * 0.72;
        const u1x = Math.cos(a1), u1y = Math.sin(a1);
        const u2x = Math.cos(a1 + delta), u2y = Math.sin(a1 + delta);
        const cornerA: Vec2 = [pB[0] + s * u1x, pB[1] + s * u1y];
        const cornerMid: Vec2 = [pB[0] + s * (u1x + u2x), pB[1] + s * (u1y + u2y)];
        const cornerB: Vec2 = [pB[0] + s * u2x, pB[1] + s * u2y];
        markers.push({
          id,
          name: def.name,
          kind: 'right_angle_marker',
          segments: [[cornerA, cornerMid, cornerB]],
          strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
          strokeWidth,
          labelText,
          labelPos: [pB[0] + (r + 0.45) * Math.cos(mid), pB[1] + (r + 0.45) * Math.sin(mid)],
        });
      } else {
        const steps = Math.max(24, Math.ceil((Math.abs(delta) * 24) / Math.PI));
        const arc: Vec2[] = [];
        for (let i = 0; i <= steps; i++) {
          const ang = a1 + (delta * i) / steps;
          arc.push([pB[0] + r * Math.cos(ang), pB[1] + r * Math.sin(ang)]);
        }
        markers.push({
          id,
          name: def.name,
          kind: 'angle_arc',
          segments: [arc],
          strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
          strokeWidth,
          labelText,
          labelPos: [pB[0] + (r + 0.45) * Math.cos(mid), pB[1] + (r + 0.45) * Math.sin(mid)],
        });
      }
      continue;
    }

    if (def.kind === 'inequality_region' && ev.kind === 'inequality_region' && ev.regionData) {
      const hatchMode = def.hatchPattern ?? 'solid';
      const effectiveFillOpacity =
        hatchMode === 'none'
          ? 0
          : hatchMode === 'transparent'
            ? Math.min(0.12, def.style.fillOpacity)
            : hatchMode === 'solid'
              ? def.style.fillOpacity
              : Math.min(0.14, def.style.fillOpacity * 0.55);
      regions.push({
        id,
        name: def.name,
        fillPolygons: ev.regionData.fillPolygons,
        hatchSegments: ev.regionData.hatchSegments,
        solidBoundarySegments: ev.regionData.solidBoundarySegments,
        dashedBoundarySegments: ev.regionData.dashedBoundarySegments,
        fillColor: resolveFill(def.style.fillColor),
        fillOpacity: effectiveFillOpacity * preset.fillOpacityScale,
        strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
        strokeWidth,
        hatchPattern: hatchMode,
        showBoundary: def.showBoundary ?? true,
        auxiliary: def.auxiliary,
      });
      emitCustomNonPointLabel(def, ev);
      continue;
    }

    if (def.kind === 'numerical_analysis' && ev.kind === 'numerical_analysis') {
      const shadePolys = ev.shadedPolygons ?? [];
      if (shadePolys.length > 0) {
        regions.push({
          id,
          name: def.name,
          fillPolygons: shadePolys,
          hatchSegments: [],
          solidBoundarySegments: [],
          dashedBoundarySegments: [],
          fillColor: resolveFill(def.style.fillColor),
          fillOpacity: def.style.fillOpacity * preset.fillOpacityScale,
          strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
          strokeWidth,
          hatchPattern: 'solid',
          showBoundary: false,
          auxiliary: def.auxiliary,
        });
      }
      if (ev.vizPolygons && ev.vizPolygons.length > 0) {
        for (let vi = 0; vi < ev.vizPolygons.length; vi++) {
          const vp = ev.vizPolygons[vi]!;
          if (vp.length >= 3) {
            polygons.push({
              id: `${id}_viz_${vi}`,
              name: `${def.name}_viz_${vi}`,
              vertices: vp,
              strokeColor: resolveStroke(def.style.strokeColor, def.auxiliary),
              strokeWidth: Math.max(0.7, strokeWidth * 0.65),
              dash: 0,
              fillColor: resolveFill(def.style.fillColor),
              fillOpacity: Math.min(0.14, def.style.fillOpacity * 0.5) * preset.fillOpacityScale,
              auxiliary: def.auxiliary,
            });
          }
        }
      }
      emitCustomNonPointLabel(def, ev);
      continue;
    }

    if (def.kind === 'text_annotation' && ev.kind === 'text_annotation' && ev.x !== undefined && ev.y !== undefined) {
      if (options.includeLabels) {
        emittedCustomLabelIds.add(def.id);
    texts.push({
          id,
          name: def.name,
          x: ev.x,
          y: ev.y,
          text: ev.text,
          contentType: def.contentType ?? 'plain',
          displayMode: def.displayMode ?? false,
          fontSize: def.style.fontSize * preset.fontSizeScale,
          color: preset.monochrome ? preset.labelColor : def.style.strokeColor,
          fontFamily: preset.fontFamily,
        });
      }
    }
  }

  // Emit custom/manually-positioned non-point object labels (curves, polygons, circles, lines)
  for (const id of doc.constructionOrder) {
    const def = doc.objects[id];
    if (!def || !def.visible || def.kind === 'text_annotation' || def.kind === 'inequality_region' || isPointKind(def.kind)) {
      continue;
    }
    if (!options.includeAuxiliary && def.auxiliary) continue;
    if (options.selectedOnly && options.selectedOnly.size > 0 && !options.selectedOnly.has(id)) continue;
    const ev = evals.get(id);
    if (!ev || ev.status !== 'defined') continue;
    if (def.kind === 'conic_feature' && ev.kind === 'conic_feature' && ev.shapeKind === 'point') continue;
    if (def.kind === 'transformed_object' && ev.kind === 'transformed_object' && ev.shapeKind === 'point') continue;
    emitCustomNonPointLabel(def, ev);
  }

  return {
    widthMm,
    heightMm,
    bounds,
    preset,
    options,
    regions,
    points,
    linears,
    circles,
    polygons,
    curves,
    markers,
    texts,
    leaders,
    skippedUndefinedCount,
  };
}
