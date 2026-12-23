import {
  computeAngleBisector,
  computeMidpoint,
  computeOrthogonalProjection,
  computeParallelLine,
  computePerpendicularBisector,
  computePerpendicularLine,
} from '../constructions/derived';
import { arcPoint, constructCircularArc, containsArcPoint, projectArcPoint, sampleCircularArc, sampleCircularSector, type CircularArc } from '../constructions/circularArc';
import { resolveDynamicLabelText } from '../../mathematics/latexSafety';
import {
  extractQuadraticFromEquation,
  type QuadraticCoefficients,
} from '../../mathematics/quadraticPolynomial';
import {
  analyzeGeneralConic,
  sampleGeneralConic,
  type GeneralConicAnalysis,
} from '../constructions/generalConic';
import {
  solveConicThrough5Points,
  solveParabolaThrough4Points,
} from '../constructions/conicThroughPoints';
import {
  evaluatePolarPointFromAst,
  samplePolarCurve,
  type PolarCurveMetadata,
  type PolarCurveSegment,
  type PolarSamplingBudgetStatus,
} from '../constructions/polarCurves';
import {
  extractImplicitContour,
  type ImplicitContourComponent,
  type ImplicitContourStats,
  type ImplicitContourStatus,
} from '../constructions/implicitContour';
import {
  extractInequalityRegion,
  type EvaluatedInequalityRegionData,
} from '../constructions/inequalityRegion';
import { splitImplicitEquation } from '../../mathematics/implicitExpression';
import {
  measureCartesianArea,
  measureCartesianArcLength,
  measureImplicitPolylineLength,
  measureInequalityRegionArea,
  measureParametricArcLength,
  measurePolarArea,
  measurePolarArcLength,
} from '../../mathematics/numerical/curveMeasurements';
import { differentiate1D } from '../../mathematics/numerical/numericalDifferentiation';
import {
  computeFunctionTangentOrNormal,
  computeImplicitTangentOrNormal,
  computeParametricTangentOrNormal,
  computePolarTangentOrNormal,
} from '../../mathematics/numerical/tangentAndNormal';
import {
  intersectExplicitFunctions,
  intersectImplicitSystems,
  type AdvancedIntersectionResult,
  type ImplicitCurveHandle,
} from '../../mathematics/numerical/advancedIntersections';
import type { NumericalStatus, QuadratureMethod } from '../../mathematics/numerical/numericalTypes';
import { degToRad } from '../../mathematics/polar';
import {
  sampleEllipse,
  sampleFunctionSegments,
  sampleHyperbola,
  sampleParabola,
  sampleParametricCurve,
  type PolylineSegment,
} from '../constructions/functionsAndConics';
import {
  intersectCircleCircle,
  intersectCirclePolygonBoundary,
  intersectLinearCircle,
  intersectLinearLinear,
  intersectLinearPolygonBoundary,
  intersectPolygonPolygonBoundary,
  type CircleGeometry,
  type LinearDomain,
  type LinearGeometry,
} from '../constructions/intersections';
import {
  computeCircleTangents,
  computeTriangleCenter,
} from '../constructions/tangentsAndCenters';
import {
  transformPoint,
  transformRadius,
  type TransformParams,
} from '../constructions/transformations';
import { getDependencyGraph } from '../dependencies/dependencyGraph';
import {
  isCircleKind,
  isInfiniteLineKind,
  isLinearKind,
  isPointKind,
  isPolygonKind,
  type BoundingBox,
  type ConstrainedParamType,
  type GeoObjectDefinition,
  type GeometryDocument,
  type ObjectId,
  type RegularPolygonOrientation,
} from '../model/document';
import {
  EPS_ABS,
  EPS_ANG,
  distance2D,
  epsLen,
  isZeroVector,
  pointToLineDistance,
} from '../validation/tolerances';
import type { ExprEvalResult } from '../../mathematics/ast';
import { evaluateAst, evaluateExpressionString, parseExpression } from '../../mathematics/expressionEngine';

export type EvaluationStatus = 'defined' | 'undefined' | 'degenerate';
export type Vec2 = readonly [number, number];

export interface EvaluatedBase {
  id: ObjectId;
  kind: GeoObjectDefinition['kind'];
  status: EvaluationStatus;
  reason?: string;
}

export interface EvaluatedPoint extends EvaluatedBase {
  kind:
    | 'free_point'
    | 'point_on_object'
    | 'point_expression'
    | 'polygon_vertex'
    | 'intersection_point'
    | 'midpoint_two_points'
    | 'midpoint_segment'
    | 'orthogonal_projection'
    | 'tangent_point'
    | 'triangle_center'
    | 'polar_point';
  x?: number;
  y?: number;
  r?: number;
  thetaRad?: number;
  isNegativeRadius?: boolean;
}

export interface EvaluatedLinear extends EvaluatedBase {
  kind:
    | 'line_two_points'
    | 'segment_two_points'
    | 'ray_two_points'
    | 'vector_two_points'
    | 'perpendicular_line'
    | 'parallel_line'
    | 'perpendicular_bisector'
    | 'angle_bisector'
    | 'tangent_line';
  p1?: Vec2;
  p2?: Vec2;
  length?: number;
  dx?: number;
  dy?: number;
  stdform?: readonly [number, number, number];
}

export interface EvaluatedCircle extends EvaluatedBase {
  kind:
    | 'circle_center_point'
    | 'circle_center_radius'
    | 'circle_three_points'
    | 'incircle'
    | 'circumcircle';
  center?: Vec2;
  radius?: number;
  area?: number;
  circumference?: number;
}

export interface EvaluatedPolygon extends EvaluatedBase {
  kind: 'triangle' | 'polygon' | 'regular_polygon';
  vertices?: Vec2[];
  area?: number;
  perimeter?: number;
  isSelfIntersecting?: boolean;
  sideLength?: number;
}

export interface EvaluatedNumeric extends EvaluatedBase {
  kind: 'numeric_slider' | 'numeric_expression' | 'measurement';
  value?: number;
  angleDeg?: number;
  angleSweep?: number;
  angleVertices?: readonly [Vec2, Vec2, Vec2];
}

export interface EvaluatedTransformed extends EvaluatedBase {
  kind: 'transformed_object';
  shapeKind?: 'point' | 'line' | 'segment' | 'ray' | 'vector' | 'circle' | 'polygon';
  x?: number;
  y?: number;
  p1?: Vec2;
  p2?: Vec2;
  length?: number;
  dx?: number;
  dy?: number;
  stdform?: readonly [number, number, number];
  center?: Vec2;
  radius?: number;
  vertices?: Vec2[];
  area?: number;
  perimeter?: number;
  isSelfIntersecting?: boolean;
}

export interface EvaluatedCurve extends EvaluatedBase {
  kind: 'function_plot' | 'parametric_curve' | 'circular_arc' | 'circular_sector' | 'conic_parabola' | 'conic_ellipse' | 'conic_hyperbola';
  segments?: PolylineSegment[];
  arc?: CircularArc;
  area?: number;
  perimeter?: number;
  conicCenter?: Vec2;
  conicVertex?: Vec2;
  semiMajorA?: number;
  semiMinorB?: number;
  focalC?: number;
  evalFn?: (x: number, callDepth?: number) => ExprEvalResult;
  evalParam?: (t: number) => { ok: true; x: number; y: number } | { ok: false };
}

export interface EvaluatedText extends EvaluatedBase {
  kind: 'text_annotation';
  x?: number;
  y?: number;
  text: string;
}

export interface EvaluatedMarker extends EvaluatedBase {
  kind: 'right_angle_marker' | 'equal_length_marker' | 'equal_angle_marker' | 'parallel_marker';
  segments?: PolylineSegment[];
  verifiedPerpendicular?: boolean;
  vertex?: Vec2;
  anchor?: Vec2;
}

export interface EvaluatedGeneralConic extends EvaluatedBase {
  kind: 'general_conic' | 'conic_five_points' | 'parabola_four_points';
  analysis?: GeneralConicAnalysis;
  segments?: PolylineSegment[];
  maxPointResidual?: number;
  solutionCount?: number;
  warnings?: string[];
}

export interface EvaluatedConicFeature extends EvaluatedBase {
  kind: 'conic_feature';
  shapeKind?: 'point' | 'line';
  x?: number;
  y?: number;
  p1?: Vec2;
  p2?: Vec2;
  stdform?: readonly [number, number, number];
}

export interface EvaluatedPolarCurve extends EvaluatedBase {
  kind: 'polar_curve';
  segments?: PolylineSegment[];
  polarSegments?: PolarCurveSegment[];
  budgetStatus?: PolarSamplingBudgetStatus;
  metadata?: PolarCurveMetadata;
}

export interface EvaluatedImplicitCurve extends EvaluatedBase {
  kind: 'implicit_curve';
  segments?: PolylineSegment[];
  contourStatus?: ImplicitContourStatus;
  components?: ImplicitContourComponent[];
  stats?: ImplicitContourStats;
  warnings?: string[];
}

export interface EvaluatedInequalityRegion extends EvaluatedBase {
  kind: 'inequality_region';
  regionData?: EvaluatedInequalityRegionData;
  labelAnchor?: Vec2 | null;
}

export interface EvaluatedNumericalAnalysis extends EvaluatedBase {
  kind: 'numerical_analysis';
  value?: number;
  numericalStatus?: NumericalStatus;
  method?: QuadratureMethod | string;
  interval?: readonly [number, number] | null;
  evaluations?: number;
  subdivisionsUsed?: number;
  estimatedError?: number | null;
  crossingRoots?: number[];
  shadedPolygons?: Array<Array<Vec2>>;
  vizPolygons?: Array<Array<Vec2>>;
  evalPoint?: Vec2 | null;
  touchesDomainBoundary?: boolean;
  repeatedTraversalSuspected?: boolean;
  warnings?: string[];
  labelAnchor?: Vec2 | null;
}

export interface EvaluatedNumericalTangent extends EvaluatedBase {
  kind: 'numerical_tangent';
  p1?: Vec2;
  p2?: Vec2;
  stdform?: readonly [number, number, number];
  contactPoint?: Vec2;
  isVertical?: boolean;
  slope?: number | null;
  numericalStatus?: NumericalStatus;
  evaluations?: number;
  warnings?: string[];
}

export interface EvaluatedNumericalIntersection extends EvaluatedBase {
  kind: 'numerical_intersection';
  x?: number;
  y?: number;
  residual1?: number;
  residual2?: number;
  isTangential?: boolean;
  totalFound?: number;
  coincidentSuspected?: boolean;
  numericalStatus?: NumericalStatus;
  evaluations?: number;
  warnings?: string[];
}

export type EvaluatedObject =
  | EvaluatedPoint
  | EvaluatedLinear
  | EvaluatedCircle
  | EvaluatedPolygon
  | EvaluatedNumeric
  | EvaluatedTransformed
  | EvaluatedCurve
  | EvaluatedGeneralConic
  | EvaluatedConicFeature
  | EvaluatedPolarCurve
  | EvaluatedImplicitCurve
  | EvaluatedInequalityRegion
  | EvaluatedNumericalAnalysis
  | EvaluatedNumericalTangent
  | EvaluatedNumericalIntersection
  | EvaluatedText
  | EvaluatedMarker;

export type EvaluationMap = Map<ObjectId, EvaluatedObject>;

export interface TransientOverride {
  x?: number;
  y?: number;
  parameter?: number;
  edgeIndex?: number;
  value?: number; // Transient numeric slider value during slider drag / animation
}

function getDefinedPoint(evalMap: EvaluationMap, id: ObjectId): Vec2 | null {
  const ev = evalMap.get(id);
  if (!ev || ev.status !== 'defined') return null;
  if (
    (isPointKind(ev.kind) ||
      (ev.kind === 'transformed_object' && ev.shapeKind === 'point') ||
      (ev.kind === 'conic_feature' && ev.shapeKind === 'point')) &&
    'x' in ev &&
    ev.x !== undefined &&
    ev.y !== undefined
  ) {
    return [ev.x, ev.y];
  }
  return null;
}

function getDefinedLinear(evalMap: EvaluationMap, id: ObjectId): LinearGeometry | null {
  const ev = evalMap.get(id);
  if (!ev || ev.status !== 'defined') return null;
  if (isLinearKind(ev.kind) && 'p1' in ev && ev.p1 && ev.p2) {
    let domain: LinearDomain = 'line';
    if (ev.kind === 'segment_two_points') domain = 'segment';
    else if (ev.kind === 'ray_two_points') domain = 'ray';
    else if (ev.kind === 'vector_two_points') domain = 'vector';
    else if (isInfiniteLineKind(ev.kind)) domain = 'line';
    return { p1: ev.p1, p2: ev.p2, domain };
  }
  if (
    ev.kind === 'transformed_object' &&
    (ev.shapeKind === 'line' || ev.shapeKind === 'segment' || ev.shapeKind === 'ray' || ev.shapeKind === 'vector') &&
    ev.p1 &&
    ev.p2
  ) {
    return { p1: ev.p1, p2: ev.p2, domain: ev.shapeKind };
  }
  if (ev.kind === 'conic_feature' && ev.shapeKind === 'line' && ev.p1 && ev.p2) {
    return { p1: ev.p1, p2: ev.p2, domain: 'line' };
  }
  return null;
}

function getDefinedCircle(evalMap: EvaluationMap, id: ObjectId): CircleGeometry | null {
  const ev = evalMap.get(id);
  if (!ev || ev.status !== 'defined') return null;
  if (
    (isCircleKind(ev.kind) || (ev.kind === 'transformed_object' && ev.shapeKind === 'circle')) &&
    'center' in ev &&
    ev.center &&
    ev.radius !== undefined
  ) {
    return { center: ev.center, radius: ev.radius };
  }
  return null;
}

function getDefinedPolygonVertices(evalMap: EvaluationMap, id: ObjectId): Vec2[] | null {
  const ev = evalMap.get(id);
  if (!ev || ev.status !== 'defined') return null;
  if (
    (isPolygonKind(ev.kind) || (ev.kind === 'transformed_object' && ev.shapeKind === 'polygon')) &&
    'vertices' in ev &&
    ev.vertices &&
    ev.vertices.length >= 3
  ) {
    return ev.vertices;
  }
  return null;
}

function getDefinedLinearOrPolygonEdge(
  evalMap: EvaluationMap,
  id: ObjectId,
  edgeIndex?: number
): LinearGeometry | null {
  if (edgeIndex !== undefined && edgeIndex >= 0) {
    const verts = getDefinedPolygonVertices(evalMap, id);
    if (verts && verts.length >= 3) {
      const n = verts.length;
      const idx = edgeIndex % n;
      const p1 = verts[idx];
      const p2 = verts[(idx + 1) % n];
      if (p1 && p2) {
        return { p1, p2, domain: 'segment' };
      }
    }
    return null;
  }
  return getDefinedLinear(evalMap, id);
}

function getTriangleVertices(
  evalMap: EvaluationMap,
  vertices?: readonly [ObjectId, ObjectId, ObjectId],
  triangleId?: ObjectId
): [Vec2, Vec2, Vec2] | null {
  if (triangleId) {
    const tri = evalMap.get(triangleId);
    if (tri && tri.kind === 'triangle' && tri.vertices && tri.vertices.length === 3) {
      return [tri.vertices[0]!, tri.vertices[1]!, tri.vertices[2]!];
    }
    return null;
  }
  if (vertices) {
    const a = getDefinedPoint(evalMap, vertices[0]);
    const b = getDefinedPoint(evalMap, vertices[1]);
    const c = getDefinedPoint(evalMap, vertices[2]);
    if (a && b && c) return [a, b, c];
  }
  return null;
}

export function normalizeAngle(theta: number): number {
  const twoPi = 2 * Math.PI;
  const mod = theta % twoPi;
  return mod < 0 ? mod + twoPi : mod;
}

export function computeRegularPolygonVertices(
  p1: Vec2,
  p2: Vec2,
  sides: number,
  orientation: RegularPolygonOrientation
): Vec2[] | null {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const scale = Math.max(Math.abs(p1[0]), Math.abs(p1[1]), Math.abs(p2[0]), Math.abs(p2[1]), 1);
  if (isZeroVector(dx, dy, scale) || sides < 3) return null;

  const turn = ((orientation === 'ccw' ? 1 : -1) * 2 * Math.PI) / sides;
  const cosT = Math.cos(turn);
  const sinT = Math.sin(turn);

  const vertices: Vec2[] = [p1, p2];
  let vx = dx;
  let vy = dy;
  let currX = p2[0];
  let currY = p2[1];

  for (let i = 2; i < sides; i++) {
    const nextVx = vx * cosT - vy * sinT;
    const nextVy = vx * sinT + vy * cosT;
    vx = nextVx;
    vy = nextVy;
    currX += vx;
    currY += vy;
    vertices.push([currX, currY]);
  }
  return vertices;
}

function segmentsProperlyIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const cross = (o: Vec2, p: Vec2, q: Vec2) =>
    (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  const scale = Math.max(
    distance2D(a[0], a[1], b[0], b[1]),
    distance2D(c[0], c[1], d[0], d[1]),
    1
  );
  const eps = epsLen(scale) * scale;
  return (
    ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
    ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))
  );
}

export function isPolygonSelfIntersecting(vertices: readonly Vec2[]): boolean {
  const n = vertices.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = vertices[i]!;
    const b = vertices[(i + 1) % n]!;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = vertices[j]!;
      const d = vertices[(j + 1) % n]!;
      if (segmentsProperlyIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

/**
 * Computes polygon area using translated coordinates (v - v0) for numerical stability
 * under large coordinate offsets, plus perimeter and self-intersection flag.
 */
export function computePolygonMetrics(vertices: readonly Vec2[]): {
  area: number;
  perimeter: number;
  isSelfIntersecting: boolean;
} {
  const n = vertices.length;
  if (n < 3) return { area: 0, perimeter: 0, isSelfIntersecting: false };
  const ox = vertices[0]![0];
  const oy = vertices[0]![1];
  let signed2 = 0;
  let perimeter = 0;
  for (let i = 0; i < n; i++) {
    const p = vertices[i]!;
    const q = vertices[(i + 1) % n]!;
    signed2 += (p[0] - ox) * (q[1] - oy) - (q[0] - ox) * (p[1] - oy);
    perimeter += distance2D(p[0], p[1], q[0], q[1]);
  }
  return {
    area: Math.abs(signed2) / 2,
    perimeter,
    isSelfIntersecting: isPolygonSelfIntersecting(vertices),
  };
}

function makeLineStdForm(p1: Vec2, p2: Vec2): readonly [number, number, number] {
  const a = p1[1] - p2[1];
  const b = p2[0] - p1[0];
  const c = p1[0] * p2[1] - p2[0] * p1[1];
  return [c, a, b];
}

function evaluateConstrainedPoint(
  targetEval: EvaluatedObject | undefined,
  paramType: ConstrainedParamType,
  parameter: number,
  edgeIndex?: number
): { status: 'defined'; x: number; y: number } | { status: 'undefined' | 'degenerate'; reason: string } {
  if (!targetEval || targetEval.status !== 'defined') {
    return { status: 'undefined', reason: 'parent_undefined' };
  }

  if (
    (paramType === 'line' || paramType === 'segment' || paramType === 'ray') &&
    'p1' in targetEval &&
    targetEval.p1 &&
    targetEval.p2
  ) {
    let t = parameter;
    if (paramType === 'segment') t = Math.max(0, Math.min(1, t));
    else if (paramType === 'ray') t = Math.max(0, t);
    const [x1, y1] = targetEval.p1;
    const [x2, y2] = targetEval.p2;
    return { status: 'defined', x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
  }

  if (
    paramType === 'circle' &&
    'center' in targetEval &&
    targetEval.center &&
    targetEval.radius !== undefined
  ) {
    const theta = normalizeAngle(parameter);
    return {
      status: 'defined',
      x: targetEval.center[0] + targetEval.radius * Math.cos(theta),
      y: targetEval.center[1] + targetEval.radius * Math.sin(theta),
    };
  }

  if (
    paramType === 'polygon_boundary' &&
    'vertices' in targetEval &&
    targetEval.vertices &&
    targetEval.vertices.length >= 3
  ) {
    const verts = targetEval.vertices;
    const idx = Math.max(0, Math.min(verts.length - 1, edgeIndex ?? 0));
    const v1 = verts[idx]!;
    const v2 = verts[(idx + 1) % verts.length]!;
    const t = Math.max(0, Math.min(1, parameter));
    return { status: 'defined', x: v1[0] + t * (v2[0] - v1[0]), y: v1[1] + t * (v2[1] - v1[1]) };
  }

  if (paramType === 'function_graph' && targetEval.kind === 'function_plot' && targetEval.evalFn) {
    const r = targetEval.evalFn(parameter, 0);
    if (!r.ok || !Number.isFinite(r.value)) {
      return { status: 'undefined', reason: 'outside_function_domain' };
    }
    return { status: 'defined', x: parameter, y: r.value };
  }

  if (paramType === 'circular_arc' && targetEval.kind === 'circular_arc' && targetEval.arc) {
    const [x,y] = arcPoint(targetEval.arc,parameter);
    return {status:'defined',x,y};
  }

  if (paramType === 'parametric_curve' && targetEval.kind === 'parametric_curve' && targetEval.evalParam) {
    const r = targetEval.evalParam(parameter);
    if (!r.ok) return { status: 'undefined', reason: 'outside_curve_domain' };
    return { status: 'defined', x: r.x, y: r.y };
  }

  return { status: 'undefined', reason: 'incompatible_parent' };
}

export function projectPointOntoObject(
  x: number,
  y: number,
  targetEval: EvaluatedObject
): { paramType: ConstrainedParamType; parameter: number; edgeIndex?: number; x: number; y: number } | null {
  if (targetEval.status !== 'defined') return null;

  if (targetEval.kind === 'circular_arc' && targetEval.arc) {
    return {paramType:'circular_arc',...projectArcPoint(targetEval.arc,[x,y])};
  }

  if (targetEval.kind === 'function_plot' && targetEval.evalFn) {
    const r = targetEval.evalFn(x, 0);
    if (!r.ok) return null;
    return { paramType: 'function_graph', parameter: x, x, y: r.value };
  }

  if (
    (isLinearKind(targetEval.kind) ||
      (targetEval.kind === 'transformed_object' &&
        (targetEval.shapeKind === 'line' ||
          targetEval.shapeKind === 'segment' ||
          targetEval.shapeKind === 'ray' ||
          targetEval.shapeKind === 'vector'))) &&
    'p1' in targetEval &&
    targetEval.p1 &&
    targetEval.p2
  ) {
    const [x1, y1] = targetEval.p1;
    const [x2, y2] = targetEval.p2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq <= EPS_ABS * EPS_ABS) return null;

    let t = ((x - x1) * dx + (y - y1) * dy) / lenSq;
    let paramType: ConstrainedParamType = 'line';
    const isSeg =
      targetEval.kind === 'segment_two_points' ||
      targetEval.kind === 'vector_two_points' ||
      (targetEval.kind === 'transformed_object' &&
        (targetEval.shapeKind === 'segment' || targetEval.shapeKind === 'vector'));
    const isRay =
      targetEval.kind === 'ray_two_points' ||
      (targetEval.kind === 'transformed_object' && targetEval.shapeKind === 'ray');
    if (isSeg) {
      paramType = 'segment';
      t = Math.max(0, Math.min(1, t));
    } else if (isRay) {
      paramType = 'ray';
      t = Math.max(0, t);
    }

    return { paramType, parameter: t, x: x1 + t * dx, y: y1 + t * dy };
  }

  if (
    (isCircleKind(targetEval.kind) ||
      (targetEval.kind === 'transformed_object' && targetEval.shapeKind === 'circle')) &&
    'center' in targetEval &&
    targetEval.center &&
    targetEval.radius !== undefined
  ) {
    const [cx, cy] = targetEval.center;
    const theta = normalizeAngle(Math.atan2(y - cy, x - cx));
    return {
      paramType: 'circle',
      parameter: theta,
      x: cx + targetEval.radius * Math.cos(theta),
      y: cy + targetEval.radius * Math.sin(theta),
    };
  }

  if (
    (isPolygonKind(targetEval.kind) ||
      (targetEval.kind === 'transformed_object' && targetEval.shapeKind === 'polygon')) &&
    'vertices' in targetEval &&
    targetEval.vertices &&
    targetEval.vertices.length >= 3
  ) {
    const verts = targetEval.vertices;
    let bestDist = Infinity;
    let bestEdge = 0;
    let bestT = 0;
    let bestX = verts[0]![0];
    let bestY = verts[0]![1];

    for (let i = 0; i < verts.length; i++) {
      const v1 = verts[i]!;
      const v2 = verts[(i + 1) % verts.length]!;
      const dx = v2[0] - v1[0];
      const dy = v2[1] - v1[1];
      const lenSq = dx * dx + dy * dy;
      const t =
        lenSq <= EPS_ABS * EPS_ABS
          ? 0
          : Math.max(0, Math.min(1, ((x - v1[0]) * dx + (y - v1[1]) * dy) / lenSq));
      const px = v1[0] + t * dx;
      const py = v1[1] + t * dy;
      const d = distance2D(x, y, px, py);
      if (d < bestDist) {
        bestDist = d;
        bestEdge = i;
        bestT = t;
        bestX = px;
        bestY = py;
      }
    }

    return { paramType: 'polygon_boundary', parameter: bestT, edgeIndex: bestEdge, x: bestX, y: bestY };
  }

  return null;
}

/**
 * Unified Pure Topological Evaluator for GeometryDocument v4 (all 37 object kinds).
 * Evaluates Geometry, Numeric Objects, Sliders, Expressions, Transformations, Functions, Curves & Conics
 * in one unified DAG pass.
 */
export function evaluateDocument(
  doc: GeometryDocument,
  transientOverrides?: Record<ObjectId, TransientOverride>,
  viewportOverride?: BoundingBox
): EvaluationMap {
  const result: EvaluationMap = new Map();
  const numIntersectionCache = new Map<string, AdvancedIntersectionResult>();
  const numericVars: Record<string, number> = {};
  const userFunctions: Record<string, (x: number, callDepth: number) => ExprEvalResult> = {};
  const bbox = viewportOverride ?? doc.viewport.boundingBox;

  const graph = getDependencyGraph(doc);
  let order: ObjectId[];
  try {
    order = graph.getTopologicalOrder();
  } catch {
    order = [...doc.constructionOrder];
  }

  const registerNumeric = (def: GeoObjectDefinition, val: number) => {
    if (Number.isFinite(val)) {
      numericVars[def.name] = val;
      numericVars[def.id] = val;
    }
  };

  for (const id of order) {
    const def = doc.objects[id];
    if (!def) continue;
    const override = transientOverrides?.[id];

    switch (def.kind) {
      case 'numeric_slider': {
        const val = override?.value ?? def.value;
        if (!Number.isFinite(val)) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'non_finite' });
        } else {
          registerNumeric(def, val);
          result.set(id, { id, kind: def.kind, status: 'defined', value: val });
        }
        break;
      }

      case 'numeric_expression': {
        const ev = evaluateExpressionString(def.expression, {
          variables: numericVars,
          functions: userFunctions,
        });
        if (!ev.ok) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: ev.code });
        } else {
          registerNumeric(def, ev.value);
          result.set(id, { id, kind: def.kind, status: 'defined', value: ev.value });
        }
        break;
      }

      case 'measurement': {
        let val: number | null = null;
        let angleDeg: number | undefined;
        let angleSweep: number | undefined;
        let angleVertices: readonly [Vec2, Vec2, Vec2] | undefined;
        let reason = 'parent_undefined';

        switch (def.metric) {
          case 'distance_points': {
            const p1 = def.parents[0] ? getDefinedPoint(result, def.parents[0]) : null;
            const p2 = def.parents[1] ? getDefinedPoint(result, def.parents[1]) : null;
            if (p1 && p2) val = distance2D(p1[0], p1[1], p2[0], p2[1]);
            break;
          }
          case 'segment_length':
          case 'vector_magnitude': {
            const lin = def.parents[0]
              ? getDefinedLinearOrPolygonEdge(result, def.parents[0], def.edgeIndex)
              : null;
            if (lin) val = distance2D(lin.p1[0], lin.p1[1], lin.p2[0], lin.p2[1]);
            break;
          }
          case 'distance_point_line': {
            const p = def.parents[0] ? getDefinedPoint(result, def.parents[0]) : null;
            const lin = def.parents[1] ? getDefinedLinear(result, def.parents[1]) : null;
            if (p && lin) {
              const d = pointToLineDistance(p[0], p[1], lin.p1[0], lin.p1[1], lin.p2[0], lin.p2[1]);
              if (d !== null) val = d;
            }
            break;
          }
          case 'angle_three_points':
          case 'angle_three_points_ccw':
          case 'angle_three_points_cw':
          case 'angle_three_points_reflex': {
            const a = def.parents[0] ? getDefinedPoint(result, def.parents[0]) : null;
            const b = def.parents[1] ? getDefinedPoint(result, def.parents[1]) : null;
            const c = def.parents[2] ? getDefinedPoint(result, def.parents[2]) : null;
            if (a && b && c) {
              const ux = a[0] - b[0];
              const uy = a[1] - b[1];
              const vx = c[0] - b[0];
              const vy = c[1] - b[1];
              const scale = Math.max(Math.hypot(ux, uy), Math.hypot(vx, vy), 1);
              if (isZeroVector(ux, uy, scale) || isZeroVector(vx, vy, scale)) {
                reason = 'zero_length_arm';
              } else {
                // Numerically stable atan2-based oriented angle in [0, 2π), unoriented interior in [0, π], or reflex in [π, 2π]
                const signed = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
                if (def.metric === 'angle_three_points_ccw') {
                  angleSweep = normalizeAngle(signed);
                } else if (def.metric === 'angle_three_points_cw') {
                  angleSweep = -normalizeAngle(-signed);
                } else if (def.metric === 'angle_three_points_reflex') {
                  const ccw = normalizeAngle(signed);
                  angleSweep = ccw >= Math.PI - 1e-9 ? ccw : -(2 * Math.PI - ccw);
                } else {
                  angleSweep = signed;
                }
                val = Math.abs(angleSweep);
                angleDeg = (val * 180) / Math.PI;
                angleVertices = [a, b, c];
              }
            }
            break;
          }
          case 'angle_lines': {
            const l1 = def.parents[0]
              ? getDefinedLinearOrPolygonEdge(result, def.parents[0], def.edgeIndex)
              : null;
            const l2 = def.parents[1]
              ? getDefinedLinearOrPolygonEdge(result, def.parents[1], def.edgeIndex2)
              : null;
            if (l1 && l2) {
              const ux = l1.p2[0] - l1.p1[0];
              const uy = l1.p2[1] - l1.p1[1];
              const vx = l2.p2[0] - l2.p1[0];
              const vy = l2.p2[1] - l2.p1[1];
              const raw = Math.atan2(Math.abs(ux * vy - uy * vx), Math.abs(ux * vx + uy * vy));
              val = raw;
              angleDeg = (raw * 180) / Math.PI;
              const det = ux * vy - uy * vx;
              const uLen = Math.hypot(ux, uy);
              const vLen = Math.hypot(vx, vy);
              if (uLen > 1e-12 && vLen > 1e-12 && Math.abs(det) > 1e-10 * uLen * vLen) {
                const t = ((l2.p1[0] - l1.p1[0]) * vy - (l2.p1[1] - l1.p1[1]) * vx) / det;
                const vxPt = l1.p1[0] + t * ux;
                const vyPt = l1.p1[1] + t * uy;
                const uHatX = ux / uLen;
                const uHatY = uy / uLen;
                const flip = ux * vx + uy * vy < 0 ? -1 : 1;
                const vHatX = (flip * vx) / vLen;
                const vHatY = (flip * vy) / vLen;
                const armA: Vec2 = [vxPt + uHatX * 2, vyPt + uHatY * 2];
                const armC: Vec2 = [vxPt + vHatX * 2, vyPt + vHatY * 2];
                const signed = Math.atan2(uHatX * vHatY - uHatY * vHatX, uHatX * vHatX + uHatY * vHatY);
                angleVertices = [armA, [vxPt, vyPt], armC];
                angleSweep = signed;
              }
            }
            break;
          }
          case 'polygon_perimeter':
          case 'polygon_area': {
            const verts = def.parents[0] ? getDefinedPolygonVertices(result, def.parents[0]) : null;
            if (verts) {
              const m = computePolygonMetrics(verts);
              val = def.metric === 'polygon_area' ? m.area : m.perimeter;
            }
            break;
          }
          case 'circle_circumference':
          case 'circle_area': {
            const parentEv = def.parents[0] ? result.get(def.parents[0]) : undefined;
            if (parentEv?.status === 'defined' && parentEv.kind === 'circular_sector') {
              val =
                def.metric === 'circle_area'
                  ? (parentEv.area ?? null)
                  : parentEv.arc
                    ? Math.abs(parentEv.arc.sweep) * parentEv.arc.radius + 2 * parentEv.arc.radius
                    : null;
              break;
            }
            if (parentEv?.status === 'defined' && parentEv.kind === 'circular_arc' && parentEv.arc) {
              if (def.metric === 'circle_circumference') {
                val = Math.abs(parentEv.arc.sweep) * parentEv.arc.radius;
              }
              break;
            }
            const cir = def.parents[0] ? getDefinedCircle(result, def.parents[0]) : null;
            if (cir) {
              val =
                def.metric === 'circle_area'
                  ? Math.PI * cir.radius * cir.radius
                  : 2 * Math.PI * cir.radius;
            }
            break;
          }
          case 'line_slope': {
            const lin = def.parents[0] ? getDefinedLinear(result, def.parents[0]) : null;
            if (lin) {
              const dx = lin.p2[0] - lin.p1[0];
              const dy = lin.p2[1] - lin.p1[1];
              const len = Math.hypot(dx, dy);
              if (Math.abs(dx) <= epsLen(len)) {
                reason = 'vertical_line_undefined_slope';
              } else {
                val = dy / dx;
              }
            }
            break;
          }
          case 'point_x':
          case 'point_y': {
            const p = def.parents[0] ? getDefinedPoint(result, def.parents[0]) : null;
            if (p) val = def.metric === 'point_x' ? p[0] : p[1];
            break;
          }
        }

        if (val === null || !Number.isFinite(val)) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason });
        } else {
          registerNumeric(def, val);
          result.set(id, {
            id,
            kind: def.kind,
            status: 'defined',
            value: val,
            ...(angleDeg !== undefined ? { angleDeg } : {}),
            ...(angleVertices ? { angleVertices } : {}),
            ...(angleSweep !== undefined ? { angleSweep } : {}),
          });
        }
        break;
      }

      case 'free_point': {
        const x = override?.x ?? def.x;
        const y = override?.y ?? def.y;
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'non_finite' });
        } else {
          result.set(id, { id, kind: def.kind, status: 'defined', x, y });
        }
        break;
      }

      case 'point_expression': {
        const rx = evaluateExpressionString(def.xExpr, {
          variables: numericVars,
          functions: userFunctions,
        });
        const ry = evaluateExpressionString(def.yExpr, {
          variables: numericVars,
          functions: userFunctions,
        });
        if (!rx.ok || !ry.ok) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'undefined',
            reason: !rx.ok ? rx.code : !ry.ok ? ry.code : 'undefined',
          });
        } else {
          result.set(id, { id, kind: def.kind, status: 'defined', x: rx.value, y: ry.value });
        }
        break;
      }

      case 'point_on_object': {
        const targetEval = result.get(def.targetId);
        const param = override?.parameter ?? def.parameter;
        const edgeIdx = override?.edgeIndex ?? def.edgeIndex;
        const ev = evaluateConstrainedPoint(targetEval, def.paramType, param, edgeIdx);
        if (ev.status === 'defined') {
          result.set(id, { id, kind: def.kind, status: 'defined', x: ev.x, y: ev.y });
        } else {
          result.set(id, { id, kind: def.kind, status: ev.status, reason: ev.reason });
        }
        break;
      }

      case 'polygon_vertex': {
        const verts = getDefinedPolygonVertices(result, def.polygonId);
        if (!verts || !verts[def.vertexIndex]) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
        } else {
          const [vx, vy] = verts[def.vertexIndex]!;
          result.set(id, { id, kind: def.kind, status: 'defined', x: vx, y: vy });
        }
        break;
      }

      case 'line_two_points':
      case 'segment_two_points':
      case 'ray_two_points':
      case 'vector_two_points': {
        const id1 =
          def.kind === 'ray_two_points'
            ? def.origin
            : def.kind === 'vector_two_points'
              ? def.from
              : def.p1;
        const id2 =
          def.kind === 'ray_two_points'
            ? def.through
            : def.kind === 'vector_two_points'
              ? def.to
              : def.p2;
        const p1 = getDefinedPoint(result, id1);
        const p2 = getDefinedPoint(result, id2);
        if (!p1 || !p2) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const dx = p2[0] - p1[0];
        const dy = p2[1] - p1[1];
        const scale = Math.max(Math.abs(p1[0]), Math.abs(p1[1]), Math.abs(p2[0]), Math.abs(p2[1]), 1);
        if (isZeroVector(dx, dy, scale)) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'coincident_points' });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          p1,
          p2,
          dx,
          dy,
          length: Math.hypot(dx, dy),
          stdform: makeLineStdForm(p1, p2),
        });
        break;
      }

      case 'circle_center_point': {
        const c = getDefinedPoint(result, def.center);
        const p = getDefinedPoint(result, def.through);
        if (!c || !p) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const r = distance2D(c[0], c[1], p[0], p[1]);
        const scale = Math.max(Math.abs(c[0]), Math.abs(c[1]), Math.abs(p[0]), Math.abs(p[1]), 1);
        if (r <= epsLen(scale)) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'zero_radius' });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          center: c,
          radius: r,
          area: Math.PI * r * r,
          circumference: 2 * Math.PI * r,
        });
        break;
      }

      case 'circle_center_radius': {
        const c = getDefinedPoint(result, def.center);
        if (!c) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        let r = def.radius;
        if (def.radiusExpr) {
          const evR = evaluateExpressionString(def.radiusExpr, {
            variables: numericVars,
            functions: userFunctions,
          });
          if (!evR.ok) {
            result.set(id, { id, kind: def.kind, status: 'undefined', reason: evR.code });
            break;
          }
          r = evR.value;
        }
        const scale = Math.max(Math.abs(c[0]), Math.abs(c[1]), Math.abs(r), 1);
        if (!Number.isFinite(r) || r <= epsLen(scale)) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'zero_radius' });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          center: c,
          radius: r,
          area: Math.PI * r * r,
          circumference: 2 * Math.PI * r,
        });
        break;
      }

      case 'circle_three_points': {
        const p1 = getDefinedPoint(result, def.p1);
        const p2 = getDefinedPoint(result, def.p2);
        const p3 = getDefinedPoint(result, def.p3);
        if (!p1 || !p2 || !p3) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const circum = computeTriangleCenter(p1, p2, p3, 'circumcenter');
        if (circum.status !== 'defined' || !circum.point || circum.radius === undefined) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: circum.reason });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          center: circum.point,
          radius: circum.radius,
          area: Math.PI * circum.radius * circum.radius,
          circumference: 2 * Math.PI * circum.radius,
        });
        break;
      }

      case 'circumcircle': {
        const triVerts = getTriangleVertices(result, undefined, def.triangleId);
        if (!triVerts) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const circum = computeTriangleCenter(triVerts[0], triVerts[1], triVerts[2], 'circumcenter');
        if (circum.status !== 'defined' || !circum.point || circum.radius === undefined) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: circum.reason });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          center: circum.point,
          radius: circum.radius,
          area: Math.PI * circum.radius * circum.radius,
          circumference: 2 * Math.PI * circum.radius,
        });
        break;
      }

      case 'incircle': {
        const triVerts = getTriangleVertices(result, def.vertices, def.triangleId);
        if (!triVerts) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const inc = computeTriangleCenter(triVerts[0], triVerts[1], triVerts[2], 'incenter');
        if (inc.status !== 'defined' || !inc.point || inc.radius === undefined) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: inc.reason });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          center: inc.point,
          radius: inc.radius,
          area: Math.PI * inc.radius * inc.radius,
          circumference: 2 * Math.PI * inc.radius,
        });
        break;
      }

      case 'triangle':
      case 'polygon': {
        const coords: Vec2[] = [];
        let missing = false;
        for (const vid of def.vertices) {
          const pt = getDefinedPoint(result, vid);
          if (!pt) {
            missing = true;
            break;
          }
          coords.push(pt);
        }
        if (missing || coords.length < 3) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const metrics = computePolygonMetrics(coords);
        let hasZeroEdge = false;
        let maxCoord = 1;
        for (const v of coords) {
          maxCoord = Math.max(maxCoord, Math.abs(v[0]), Math.abs(v[1]));
        }
        for (let i = 0; i < coords.length; i++) {
          const a = coords[i]!;
          const b = coords[(i + 1) % coords.length]!;
          if (distance2D(a[0], a[1], b[0], b[1]) <= epsLen(maxCoord)) {
            hasZeroEdge = true;
            break;
          }
        }
        if (hasZeroEdge) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'degenerate',
            reason: 'zero_length_edge',
            vertices: coords,
            ...metrics,
          });
          break;
        }
        if (def.kind === 'triangle') {
          const [a, b, c] = coords as [Vec2, Vec2, Vec2];
          const ab = distance2D(a[0], a[1], b[0], b[1]);
          const ac = distance2D(a[0], a[1], c[0], c[1]);
          const sinT =
            Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (ab * ac);
          if (sinT <= EPS_ANG) {
            result.set(id, {
              id,
              kind: def.kind,
              status: 'degenerate',
              reason: 'collinear_points',
              vertices: coords,
              ...metrics,
            });
            break;
          }
        }
        result.set(id, { id, kind: def.kind, status: 'defined', vertices: coords, ...metrics });
        break;
      }

      case 'regular_polygon': {
        const p1 = getDefinedPoint(result, def.p1);
        const p2 = getDefinedPoint(result, def.p2);
        if (!p1 || !p2) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const verts = computeRegularPolygonVertices(p1, p2, def.sides, def.orientation);
        if (!verts) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'coincident_points' });
          break;
        }
        const metrics = computePolygonMetrics(verts);
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          vertices: verts,
          sideLength: distance2D(p1[0], p1[1], p2[0], p2[1]),
          ...metrics,
        });
        break;
      }

      case 'intersection_point': {
        const l1 = getDefinedLinear(result, def.obj1);
        const l2 = getDefinedLinear(result, def.obj2);
        const a1 = result.get(def.obj1);
        const a2 = result.get(def.obj2);
        const arc1 = a1?.kind === 'circular_arc' ? a1.arc : undefined;
        const arc2 = a2?.kind === 'circular_arc' ? a2.arc : undefined;
        const c1 = getDefinedCircle(result, def.obj1) ?? arc1;
        const c2 = getDefinedCircle(result, def.obj2) ?? arc2;
        const poly1 = getDefinedPolygonVertices(result, def.obj1);
        const poly2 = getDefinedPolygonVertices(result, def.obj2);
        const inDomain = (p: Vec2) => (!arc1 || containsArcPoint(arc1, p)) && (!arc2 || containsArcPoint(arc2, p));

        // Phase A4.7 Task 5: Polygon Boundary Intersections (Line/Seg/Ray, Circle/Arc, Polygon, Transformed Polygon)
        if (poly1 || poly2) {
          let pts: Vec2[];
          if (l1 && poly2) pts = intersectLinearPolygonBoundary(l1, poly2);
          else if (poly1 && l2) pts = intersectLinearPolygonBoundary(l2, poly1);
          else if (c1 && poly2) pts = intersectCirclePolygonBoundary(c1, poly2, inDomain);
          else if (poly1 && c2) pts = intersectCirclePolygonBoundary(c2, poly1, inDomain);
          else if (poly1 && poly2) pts = intersectPolygonPolygonBoundary(poly1, poly2);
          else {
            result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
            break;
          }

          const pt = pts[def.branchIndex];
          if (pt && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
            result.set(id, { id, kind: def.kind, status: 'defined', x: pt[0], y: pt[1] });
          } else {
            result.set(id, {
              id,
              kind: def.kind,
              status: 'undefined',
              reason: pts.length === 0 ? 'no_intersection' : 'branch_out_of_range',
            });
          }
          break;
        }

        let res;
        if (l1 && l2) res = intersectLinearLinear(l1, l2);
        else if (l1 && c2) res = intersectLinearCircle(l1, c2);
        else if (c1 && l2) res = intersectLinearCircle(l2, c1);
        else if (c1 && c2) res = intersectCircleCircle(c1, c2);
        else {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }

        if (res.branches) {
          const branchPt = res.branches[def.branchIndex];
          if (branchPt && inDomain(branchPt)) {
            result.set(id, { id, kind: def.kind, status: 'defined', x: branchPt[0], y: branchPt[1] });
          } else {
            result.set(id, {
              id,
              kind: def.kind,
              status: res.classification === 'degenerate' ? 'degenerate' : 'undefined',
              reason: res.reason ?? 'outside_finite_domain',
            });
          }
        } else if (res.classification === 'one' && res.points[0] && inDomain(res.points[0])) {
          const [ix, iy] = res.points[0];
          result.set(id, { id, kind: def.kind, status: 'defined', x: ix, y: iy });
        } else if (res.classification === 'two' && res.points[def.branchIndex] && inDomain(res.points[def.branchIndex]!)) {
          const [ix, iy] = res.points[def.branchIndex]!;
          result.set(id, { id, kind: def.kind, status: 'defined', x: ix, y: iy });
        } else {
          result.set(id, {
            id,
            kind: def.kind,
            status: res.classification === 'degenerate' ? 'degenerate' : 'undefined',
            reason: res.reason ?? res.classification,
          });
        }
        break;
      }

      case 'midpoint_two_points': {
        const p1 = getDefinedPoint(result, def.p1);
        const p2 = getDefinedPoint(result, def.p2);
        if (!p1 || !p2) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const [mx, my] = computeMidpoint(p1, p2);
        result.set(id, { id, kind: def.kind, status: 'defined', x: mx, y: my });
        break;
      }

      case 'midpoint_segment': {
        const edgeLin = getDefinedLinearOrPolygonEdge(result, def.segmentId, def.edgeIndex);
        if (!edgeLin) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const [mx, my] = computeMidpoint(edgeLin.p1, edgeLin.p2);
        result.set(id, { id, kind: def.kind, status: 'defined', x: mx, y: my });
        break;
      }

      case 'perpendicular_line': {
        const pt = getDefinedPoint(result, def.pointId);
        const lin = getDefinedLinearOrPolygonEdge(result, def.lineId, def.edgeIndex);
        if (!pt || !lin) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const res = computePerpendicularLine(pt, lin.p1, lin.p2);
        if (res.status !== 'defined' || !res.p1 || !res.p2 || !res.stdform) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: res.reason });
          break;
        }
        result.set(id, { id, kind: def.kind, status: 'defined', p1: res.p1, p2: res.p2, stdform: res.stdform });
        break;
      }

      case 'parallel_line': {
        const pt = getDefinedPoint(result, def.pointId);
        const lin = getDefinedLinearOrPolygonEdge(result, def.lineId, def.edgeIndex);
        if (!pt || !lin) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const res = computeParallelLine(pt, lin.p1, lin.p2);
        if (res.status !== 'defined' || !res.p1 || !res.p2 || !res.stdform) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: res.reason });
          break;
        }
        result.set(id, { id, kind: def.kind, status: 'defined', p1: res.p1, p2: res.p2, stdform: res.stdform });
        break;
      }

      case 'perpendicular_bisector': {
        let p1: Vec2 | null = null;
        let p2: Vec2 | null = null;
        if (def.segmentId) {
          const edgeLin = getDefinedLinearOrPolygonEdge(result, def.segmentId, def.edgeIndex);
          if (edgeLin) {
            p1 = edgeLin.p1;
            p2 = edgeLin.p2;
          }
        } else if (def.p1 && def.p2) {
          p1 = getDefinedPoint(result, def.p1);
          p2 = getDefinedPoint(result, def.p2);
        }
        if (!p1 || !p2) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const res = computePerpendicularBisector(p1, p2);
        if (res.status !== 'defined' || !res.p1 || !res.p2 || !res.stdform) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: res.reason });
          break;
        }
        result.set(id, { id, kind: def.kind, status: 'defined', p1: res.p1, p2: res.p2, stdform: res.stdform });
        break;
      }

      case 'angle_bisector': {
        const a = getDefinedPoint(result, def.p1);
        const v = getDefinedPoint(result, def.vertex);
        const c = getDefinedPoint(result, def.p2);
        if (!a || !v || !c) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const res = computeAngleBisector(a, v, c, def.variant);
        if (res.status !== 'defined' || !res.p1 || !res.p2 || !res.stdform) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: res.reason });
          break;
        }
        result.set(id, { id, kind: def.kind, status: 'defined', p1: res.p1, p2: res.p2, stdform: res.stdform });
        break;
      }

      case 'orthogonal_projection': {
        const pt = getDefinedPoint(result, def.pointId);
        const lin = getDefinedLinearOrPolygonEdge(result, def.lineId, def.edgeIndex);
        if (!pt || !lin) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        // Uses Supporting Line (unclamped) so obtuse-triangle altitudes land naturally outside the segment
        const res = computeOrthogonalProjection(pt, lin.p1, lin.p2);
        if (res.status !== 'defined') {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: res.reason });
          break;
        }
        result.set(id, { id, kind: def.kind, status: 'defined', x: res.point[0], y: res.point[1] });
        break;
      }

      case 'tangent_line':
      case 'tangent_point': {
        const pt = getDefinedPoint(result, def.pointId);
        const cir = getDefinedCircle(result, def.circleId);
        if (!pt || !cir) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const res = computeCircleTangents(pt, cir);
        const branch =
          res.classification === 'one'
            ? res.branches[0]
            : res.classification === 'two'
              ? res.branches[def.branchIndex]
              : undefined;

        if (!branch) {
          result.set(id, {
            id,
            kind: def.kind,
            status: res.classification === 'degenerate' ? 'degenerate' : 'undefined',
            reason: res.reason ?? 'no_tangent',
          });
          break;
        }

        if (def.kind === 'tangent_point') {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'defined',
            x: branch.tangentPoint[0],
            y: branch.tangentPoint[1],
          });
        } else {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'defined',
            p1: branch.lineP1,
            p2: branch.lineP2,
            stdform: branch.stdform,
          });
        }
        break;
      }

      case 'triangle_center': {
        const triVerts = getTriangleVertices(result, def.vertices, def.triangleId);
        if (!triVerts) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const res = computeTriangleCenter(triVerts[0], triVerts[1], triVerts[2], def.centerType);
        if (res.status !== 'defined' || !res.point) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: res.reason });
          break;
        }
        result.set(id, { id, kind: def.kind, status: 'defined', x: res.point[0], y: res.point[1] });
        break;
      }

      case 'transformed_object': {
        const src = result.get(def.sourceId);
        if (!src || src.status !== 'defined') {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }

        const params: TransformParams = { op: def.op };
        let paramInvalid = false;

        if (def.op === 'translate') {
          const vec = def.vectorId ? getDefinedLinear(result, def.vectorId) : null;
          if (!vec) paramInvalid = true;
          else params.vector = [vec.p2[0] - vec.p1[0], vec.p2[1] - vec.p1[1]];
        } else if (def.op === 'reflect_line') {
          const ax = def.axisId ? getDefinedLinear(result, def.axisId) : null;
          if (!ax) paramInvalid = true;
          else {
            params.axisP1 = ax.p1;
            params.axisP2 = ax.p2;
          }
        } else if (def.op === 'reflect_point') {
          const cen = def.centerId ? getDefinedPoint(result, def.centerId) : null;
          if (!cen) paramInvalid = true;
          else params.center = cen;
        } else if (def.op === 'rotate') {
          const cen = def.centerId ? getDefinedPoint(result, def.centerId) : null;
          const ang = def.angleExpr
            ? evaluateExpressionString(def.angleExpr, { variables: numericVars, functions: userFunctions })
            : null;
          if (!cen || !ang || !ang.ok) paramInvalid = true;
          else {
            params.center = cen;
            params.angleRad = ang.value;
          }
        } else if (def.op === 'dilate') {
          const cen = def.centerId ? getDefinedPoint(result, def.centerId) : null;
          const fac = def.factorExpr
            ? evaluateExpressionString(def.factorExpr, { variables: numericVars, functions: userFunctions })
            : null;
          if (!cen || !fac || !fac.ok) paramInvalid = true;
          else if (Math.abs(fac.value) < 1e-12 && src.kind !== 'free_point' && !isPointKind(src.kind)) {
            result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'zero_scale_dilation' });
            break;
          } else {
            params.center = cen;
            params.factor = fac.value;
          }
        }

        if (paramInvalid) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }

        const srcPt = getDefinedPoint(result, def.sourceId);
        const srcLin = getDefinedLinear(result, def.sourceId);
        const srcCir = getDefinedCircle(result, def.sourceId);
        const srcPoly = getDefinedPolygonVertices(result, def.sourceId);

        if (srcPt) {
          const tp = transformPoint(srcPt, params);
          if (tp.status !== 'defined') {
            result.set(id, { id, kind: def.kind, status: 'degenerate', reason: tp.reason });
          } else {
            result.set(id, {
              id,
              kind: def.kind,
              status: 'defined',
              shapeKind: 'point',
              x: tp.point[0],
              y: tp.point[1],
            });
          }
        } else if (srcLin) {
          const t1 = transformPoint(srcLin.p1, params);
          const t2 = transformPoint(srcLin.p2, params);
          if (t1.status !== 'defined' || t2.status !== 'defined') {
            result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'transform_failed' });
          } else {
            const dx = t2.point[0] - t1.point[0];
            const dy = t2.point[1] - t1.point[1];
            const scale = Math.max(Math.abs(t1.point[0]), Math.abs(t1.point[1]), 1);
            if (isZeroVector(dx, dy, scale)) {
              result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'zero_scale_collapse' });
            } else {
              result.set(id, {
                id,
                kind: def.kind,
                status: 'defined',
                shapeKind: srcLin.domain,
                p1: t1.point,
                p2: t2.point,
                dx,
                dy,
                length: Math.hypot(dx, dy),
                stdform: makeLineStdForm(t1.point, t2.point),
              });
            }
          }
        } else if (srcCir) {
          const tc = transformPoint(srcCir.center, params);
          const tr = transformRadius(srcCir.radius, params);
          if (tc.status !== 'defined' || tr === null) {
            result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'zero_radius' });
          } else {
            result.set(id, {
              id,
              kind: def.kind,
              status: 'defined',
              shapeKind: 'circle',
              center: tc.point,
              radius: tr,
              area: Math.PI * tr * tr,
            });
          }
        } else if (srcPoly) {
          const nextVerts: Vec2[] = [];
          let failed = false;
          for (const v of srcPoly) {
            const tv = transformPoint(v, params);
            if (tv.status !== 'defined') {
              failed = true;
              break;
            }
            nextVerts.push(tv.point);
          }
          if (failed || (params.op === 'dilate' && params.factor === 0)) {
            result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'zero_scale_collapse' });
          } else {
            const m = computePolygonMetrics(nextVerts);
            result.set(id, {
              id,
              kind: def.kind,
              status: 'defined',
              shapeKind: 'polygon',
              vertices: nextVerts,
              ...m,
            });
          }
        } else {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'unsupported_source' });
        }
        break;
      }

      case 'function_plot': {
        const parsed = parseExpression(def.expression);
        if (!parsed.ok) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: parsed.code });
          break;
        }
        const varsSnap = { ...numericVars };
        const funcsSnap = { ...userFunctions };
        const paramName = def.paramName;
        const ast = parsed.ast;

        const evalFn = (x: number, callDepth = 0): ExprEvalResult => {
          if (def.domainMin !== undefined && x < def.domainMin) {
            return { ok: false, code: 'domain_error', message: 'Outside domainMin' };
          }
          if (def.domainMax !== undefined && x > def.domainMax) {
            return { ok: false, code: 'domain_error', message: 'Outside domainMax' };
          }
          return evaluateAst(
            ast,
            { variables: { ...varsSnap, [paramName]: x }, functions: funcsSnap },
            callDepth
          );
        };

        userFunctions[def.name] = evalFn;
        const xMin = def.domainMin !== undefined ? Math.max(bbox[0], def.domainMin) : bbox[0];
        const xMax = def.domainMax !== undefined ? Math.min(bbox[2], def.domainMax) : bbox[2];
        const segments = sampleFunctionSegments(evalFn, xMin, xMax, bbox[3], bbox[1]);

        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          segments,
          evalFn,
        });
        break;
      }

      case 'circular_arc': {
        const points = def.parents.map(p => getDefinedPoint(result,p));
        const arc = points.every(p => p !== null) ? constructCircularArc(points as Vec2[],def.arcMode) : null;
        result.set(id, arc
          ? {id,kind:def.kind,status:'defined',arc,segments:[sampleCircularArc(arc)]}
          : {id,kind:def.kind,status:points.some(p=>p===null)?'undefined':'degenerate',reason:'invalid_arc'});
        break;
      }

      case 'circular_sector': {
        const points = def.parents.map(p => getDefinedPoint(result, p));
        const arc = points.every(p => p !== null) ? constructCircularArc(points as Vec2[], def.sectorMode) : null;
        result.set(
          id,
          arc
            ? {
                id,
                kind: def.kind,
                status: 'defined',
                arc,
                segments: [sampleCircularSector(arc)],
                area: 0.5 * arc.radius * arc.radius * Math.abs(arc.sweep),
                perimeter: 2 * arc.radius + arc.radius * Math.abs(arc.sweep),
              }
            : {
                id,
                kind: def.kind,
                status: points.some(p => p === null) ? 'undefined' : 'degenerate',
                reason: 'invalid_sector',
              }
        );
        break;
      }

      case 'parametric_curve': {
        const px = parseExpression(def.xExpr);
        const py = parseExpression(def.yExpr);
        if (!px.ok || !py.ok) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'syntax_error' });
          break;
        }
        const varsSnap = { ...numericVars };
        const funcsSnap = { ...userFunctions };
        const pName = def.paramName;

        const evalX = (t: number) =>
          evaluateAst(px.ast, { variables: { ...varsSnap, [pName]: t }, functions: funcsSnap });
        const evalY = (t: number) =>
          evaluateAst(py.ast, { variables: { ...varsSnap, [pName]: t }, functions: funcsSnap });

        const segments = sampleParametricCurve(evalX, evalY, def.tMin, def.tMax);
        const evalParam = (t: number) => {
          const rx = evalX(t);
          const ry = evalY(t);
          if (!rx.ok || !ry.ok) return { ok: false as const };
          return { ok: true as const, x: rx.value, y: ry.value };
        };

        result.set(id, {
          id,
          kind: def.kind,
          status: segments.length > 0 ? 'defined' : 'undefined',
          segments,
          evalParam,
        });
        break;
      }

      case 'conic_parabola': {
        const focus = getDefinedPoint(result, def.focusId);
        const dir = getDefinedLinear(result, def.directrixId);
        if (!focus || !dir) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const span = Math.max(bbox[2] - bbox[0], bbox[1] - bbox[3], 12);
        const res = sampleParabola(focus, dir.p1, dir.p2, span);
        if (res.status !== 'defined') {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: res.reason });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          conicVertex: res.vertex,
          segments: res.segments,
        });
        break;
      }

      case 'conic_ellipse':
      case 'conic_hyperbola': {
        const f1 = getDefinedPoint(result, def.focus1Id);
        const f2 = getDefinedPoint(result, def.focus2Id);
        if (!f1 || !f2) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }

        let aVal: number | null = null;
        if (def.throughPointId) {
          const tp = getDefinedPoint(result, def.throughPointId);
          if (tp) {
            const d1 = distance2D(tp[0], tp[1], f1[0], f1[1]);
            const d2 = distance2D(tp[0], tp[1], f2[0], f2[1]);
            aVal = def.kind === 'conic_ellipse' ? (d1 + d2) * 0.5 : Math.abs(d1 - d2) * 0.5;
          }
        } else if (def.semiMajorExpr) {
          const evA = evaluateExpressionString(def.semiMajorExpr, {
            variables: numericVars,
            functions: userFunctions,
          });
          if (evA.ok) aVal = evA.value;
        }

        if (aVal === null || !Number.isFinite(aVal)) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'invalid_parameter' });
          break;
        }

        const res =
          def.kind === 'conic_ellipse' ? sampleEllipse(f1, f2, aVal) : sampleHyperbola(f1, f2, aVal);
        if (res.status !== 'defined') {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: res.reason });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          conicCenter: res.center,
          semiMajorA: res.a,
          semiMinorB: res.b,
          focalC: res.c,
          segments: res.segments,
        });
        break;
      }

      case 'general_conic': {
        const evalEnv = { variables: numericVars, functions: userFunctions };
        let coeffs: QuadraticCoefficients | null = null;
        let failReason: string | undefined;

        if (def.inputMode === 'equation' && def.equation) {
          const ex = extractQuadraticFromEquation(def.equation, evalEnv);
          if (!ex.ok) {
            failReason = `${ex.code}: ${ex.message}`;
          } else {
            coeffs = ex.coeffs;
          }
        } else if (def.inputMode === 'coefficients' && def.coeffExprs) {
          const out: Partial<QuadraticCoefficients> = {};
          for (const key of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
            const evRes = evaluateExpressionString(def.coeffExprs[key], evalEnv);
            if (!evRes.ok || !Number.isFinite(evRes.value)) {
              failReason = `Invalid coefficient ${key}`;
              break;
            }
            out[key] = evRes.value;
          }
          if (!failReason) {
            coeffs = out as QuadraticCoefficients;
          }
        } else {
          failReason = 'missing_definition';
        }

        if (!coeffs || failReason) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'undefined',
            reason: failReason ?? 'invalid_conic',
          });
          break;
        }

        const analysis = analyzeGeneralConic(coeffs);
        const segments = sampleGeneralConic(analysis, bbox, 180);
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          analysis,
          segments,
        });
        break;
      }

      case 'conic_feature': {
        const parentEv = result.get(def.conicId);
        if (def.role === 'center') {
          const cir = getDefinedCircle(result, def.conicId);
          if (cir) {
            result.set(id, { id, kind: def.kind, status: 'defined', x: cir.center[0], y: cir.center[1] });
            break;
          }
          if (
            parentEv?.status === 'defined' &&
            (parentEv.kind === 'conic_ellipse' || parentEv.kind === 'conic_hyperbola') &&
            'center' in parentEv &&
            Array.isArray(parentEv.center)
          ) {
            result.set(id, { id, kind: def.kind, status: 'defined', x: parentEv.center[0] as number, y: parentEv.center[1] as number });
            break;
          }
        }
        if (
          !parentEv ||
          parentEv.status !== 'defined' ||
          (parentEv.kind !== 'general_conic' &&
            parentEv.kind !== 'conic_five_points' &&
            parentEv.kind !== 'parabola_four_points') ||
          !parentEv.analysis
        ) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const a = parentEv.analysis;
        let pt: Vec2 | null = null;
        let lin: { p1: Vec2; p2: Vec2; stdform: readonly [number, number, number] } | null = null;

        switch (def.role) {
          case 'center':
            pt = a.center ?? a.vertex;
            break;
          case 'vertex_0':
            pt = a.vertices[0] ?? null;
            break;
          case 'vertex_1':
            pt = a.vertices[1] ?? null;
            break;
          case 'focus_0':
            pt = a.foci[0] ?? null;
            break;
          case 'focus_1':
            pt = a.foci[1] ?? null;
            break;
          case 'major_axis':
            lin = a.principalAxes[0] ?? null;
            break;
          case 'minor_axis':
            lin = a.principalAxes[1] ?? null;
            break;
          case 'directrix_0':
            lin = a.directrices[0] ?? null;
            break;
          case 'directrix_1':
            lin = a.directrices[1] ?? null;
            break;
          case 'asymptote_0':
            lin = a.asymptotes[0] ?? null;
            break;
          case 'asymptote_1':
            lin = a.asymptotes[1] ?? null;
            break;
        }

        if (pt) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'defined',
            shapeKind: 'point',
            x: pt[0],
            y: pt[1],
          });
        } else if (lin) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'defined',
            shapeKind: 'line',
            p1: lin.p1,
            p2: lin.p2,
            stdform: lin.stdform,
          });
        } else {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'feature_unavailable' });
        }
        break;
      }

      case 'text_annotation': {
        const resolvedText = def.text.includes('{{')
          ? resolveDynamicLabelText(
              def.text,
              { variables: numericVars, functions: userFunctions },
              def.precision ?? 2
            )
          : def.text;
        if (def.anchorId) {
          const anchor = result.get(def.anchorId);
          if (!anchor || anchor.status !== 'defined') {
            result.set(id, {
              id,
              kind: def.kind,
              status: 'undefined',
              reason: 'parent_undefined',
              text: resolvedText,
            });
            break;
          }
          let ax = def.x;
          let ay = def.y;
          if ('x' in anchor && anchor.x !== undefined && anchor.y !== undefined) {
            ax = anchor.x;
            ay = anchor.y;
          } else if ('center' in anchor && anchor.center) {
            ax = anchor.center[0];
            ay = anchor.center[1];
          } else if ('p1' in anchor && anchor.p1 && anchor.p2) {
            ax = (anchor.p1[0] + anchor.p2[0]) / 2;
            ay = (anchor.p1[1] + anchor.p2[1]) / 2;
          } else if ('vertices' in anchor && anchor.vertices && anchor.vertices.length > 0) {
            ax = anchor.vertices.reduce((s, v) => s + v[0], 0) / anchor.vertices.length;
            ay = anchor.vertices.reduce((s, v) => s + v[1], 0) / anchor.vertices.length;
          }
          result.set(id, {
            id,
            kind: def.kind,
            status: 'defined',
            x: ax + def.offsetX,
            y: ay + def.offsetY,
            text: resolvedText,
          });
        } else {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'defined',
            x: override?.x ?? def.x,
            y: override?.y ?? def.y,
            text: resolvedText,
          });
        }
        break;
      }

      case 'right_angle_marker': {
        const p1 = getDefinedPoint(result, def.p1);
        const v = getDefinedPoint(result, def.vertex);
        const p2 = getDefinedPoint(result, def.p2);
        if (!p1 || !v || !p2) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const d1 = distance2D(v[0], v[1], p1[0], p1[1]);
        const d2 = distance2D(v[0], v[1], p2[0], p2[1]);
        const scale = Math.max(d1, d2, 1);
        if (d1 <= epsLen(scale) || d2 <= epsLen(scale)) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'zero_length_arm' });
          break;
        }
        const u1: Vec2 = [(p1[0] - v[0]) / d1, (p1[1] - v[1]) / d1];
        const u2: Vec2 = [(p2[0] - v[0]) / d2, (p2[1] - v[1]) / d2];
        const dot = Math.abs(u1[0] * u2[0] + u1[1] * u2[1]);
        const verifiedPerpendicular = dot <= 1e-4;
        const sz = Math.min(def.size ?? 0.45, Math.min(d1, d2) * 0.4);
        const c1: Vec2 = [v[0] + u1[0] * sz, v[1] + u1[1] * sz];
        const c2: Vec2 = [v[0] + (u1[0] + u2[0]) * sz, v[1] + (u1[1] + u2[1]) * sz];
        const c3: Vec2 = [v[0] + u2[0] * sz, v[1] + u2[1] * sz];
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          vertex: v,
          verifiedPerpendicular,
          segments: [[c1, c2, c3]],
        });
        break;
      }

      case 'equal_length_marker': {
        const lin = getDefinedLinear(result, def.segmentId);
        if (!lin) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const dx = lin.p2[0] - lin.p1[0];
        const dy = lin.p2[1] - lin.p1[1];
        const len = Math.hypot(dx, dy);
        if (len <= epsLen(Math.max(len, 1))) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'zero_length' });
          break;
        }
        const ux = dx / len;
        const uy = dy / len;
        const nx = -uy;
        const ny = ux;
        const mx = (lin.p1[0] + lin.p2[0]) / 2;
        const my = (lin.p1[1] + lin.p2[1]) / 2;
        const halfTick = Math.min(0.22, len * 0.14);
        const spacing = Math.min(0.16, len * 0.08);
        const segments: PolylineSegment[] = [];
        for (let k = 0; k < def.tickCount; k++) {
          const offset = (k - (def.tickCount - 1) / 2) * spacing;
          const cx = mx + ux * offset;
          const cy = my + uy * offset;
          segments.push([
            [cx - nx * halfTick, cy - ny * halfTick],
            [cx + nx * halfTick, cy + ny * halfTick],
          ]);
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          anchor: [mx, my],
          segments,
        });
        break;
      }

      case 'equal_angle_marker': {
        const p1 = getDefinedPoint(result, def.p1);
        const v = getDefinedPoint(result, def.vertex);
        const p2 = getDefinedPoint(result, def.p2);
        if (!p1 || !v || !p2) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const d1 = distance2D(v[0], v[1], p1[0], p1[1]);
        const d2 = distance2D(v[0], v[1], p2[0], p2[1]);
        if (d1 <= epsLen(Math.max(d1, 1)) || d2 <= epsLen(Math.max(d2, 1))) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'zero_length_arm' });
          break;
        }
        const a1 = Math.atan2(p1[1] - v[1], p1[0] - v[0]);
        const a2 = Math.atan2(p2[1] - v[1], p2[0] - v[0]);
        let delta = a2 - a1;
        while (delta > Math.PI) delta -= 2 * Math.PI;
        while (delta < -Math.PI) delta += 2 * Math.PI;
        const baseR = Math.min(0.65, Math.min(d1, d2) * 0.45);
        const dr = 0.13;
        const steps = 20;
        const segments: PolylineSegment[] = [];
        for (let k = 0; k < def.arcCount; k++) {
          const r = baseR + k * dr;
          const arc: Vec2[] = [];
          for (let i = 0; i <= steps; i++) {
            const ang = a1 + (delta * i) / steps;
            arc.push([v[0] + r * Math.cos(ang), v[1] + r * Math.sin(ang)]);
          }
          segments.push(arc);
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          vertex: v,
          segments,
        });
        break;
      }

      case 'parallel_marker': {
        const lin = getDefinedLinear(result, def.lineId);
        if (!lin) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const dx = lin.p2[0] - lin.p1[0];
        const dy = lin.p2[1] - lin.p1[1];
        const len = Math.hypot(dx, dy);
        if (len <= epsLen(Math.max(len, 1))) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'zero_length' });
          break;
        }
        const ux = dx / len;
        const uy = dy / len;
        const nx = -uy;
        const ny = ux;
        const mx = (lin.p1[0] + lin.p2[0]) / 2;
        const my = (lin.p1[1] + lin.p2[1]) / 2;
        const arm = 0.24;
        const spread = 0.18;
        const spacing = 0.22;
        const segments: PolylineSegment[] = [];
        for (let k = 0; k < def.chevronCount; k++) {
          const offset = (k - (def.chevronCount - 1) / 2) * spacing;
          const tip: Vec2 = [mx + ux * (offset + arm * 0.5), my + uy * (offset + arm * 0.5)];
          const left: Vec2 = [tip[0] - ux * arm + nx * spread, tip[1] - uy * arm + ny * spread];
          const right: Vec2 = [tip[0] - ux * arm - nx * spread, tip[1] - uy * arm - ny * spread];
          segments.push([left, tip, right]);
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          anchor: [mx, my],
          segments,
        });
        break;
      }

      case 'conic_five_points': {
        const pts: Vec2[] = [];
        for (const pid of def.points) {
          const p = getDefinedPoint(result, pid);
          if (!p) break;
          pts.push(p);
        }
        if (pts.length !== 5) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const solved = solveConicThrough5Points(pts as [Vec2, Vec2, Vec2, Vec2, Vec2]);
        if (!solved.ok || !solved.analysis) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'undefined',
            reason: solved.status,
            warnings: solved.warnings,
          });
          break;
        }
        const activeBBox = viewportOverride ?? doc.viewport.boundingBox;
        const segments = sampleGeneralConic(solved.analysis, activeBBox);
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          analysis: solved.analysis,
          segments,
          maxPointResidual: solved.maxPointResidual,
          warnings: solved.warnings,
        });
        break;
      }

      case 'parabola_four_points': {
        const pts: Vec2[] = [];
        for (const pid of def.points) {
          const p = getDefinedPoint(result, pid);
          if (!p) break;
          pts.push(p);
        }
        if (pts.length !== 4) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const solved = solveParabolaThrough4Points(pts as [Vec2, Vec2, Vec2, Vec2]);
        const branch = solved.solutions[def.branchIndex ?? 0];
        if (!solved.ok || !branch) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'undefined',
            reason: solved.status,
            solutionCount: solved.solutions.length,
            warnings: solved.warnings,
          });
          break;
        }
        const activeBBox = viewportOverride ?? doc.viewport.boundingBox;
        const segments = sampleGeneralConic(branch.analysis, activeBBox);
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          analysis: branch.analysis,
          segments,
          maxPointResidual: branch.maxPointResidual,
          solutionCount: solved.solutions.length,
          warnings: solved.warnings,
        });
        break;
      }

      case 'polar_curve': {
        const sampled = samplePolarCurve({
          expression: def.expression,
          variant: def.variant,
          thetaMin: def.thetaMin,
          thetaMax: def.thetaMax,
          angleUnit: def.angleUnit,
          sampleBudget: def.sampleBudget,
          env: { variables: numericVars, functions: userFunctions },
          bbox: doc.viewport.boundingBox,
        });
        if (!sampled.ok) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'undefined',
            reason: sampled.reason,
          });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          segments: sampled.segments.map((s) => s.points),
          polarSegments: sampled.segments,
          budgetStatus: sampled.budgetStatus,
          metadata: sampled.metadata,
        });
        break;
      }

      case 'polar_point': {
        const curveDef = doc.objects[def.curveId];
        if (!curveDef || curveDef.kind !== 'polar_curve') {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const curveEv = result.get(def.curveId);
        if (!curveEv || curveEv.status !== 'defined') {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const thetaEval = evaluateExpressionString(def.thetaExpr, {
          variables: numericVars,
          functions: userFunctions,
        });
        if (!thetaEval.ok || !Number.isFinite(thetaEval.value)) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'invalid_theta' });
          break;
        }
        const thetaVal = thetaEval.value;
        // Domain check: if theta falls outside [thetaMin, thetaMax], propagate undefined
        if (thetaVal < curveDef.thetaMin - 1e-9 || thetaVal > curveDef.thetaMax + 1e-9) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'theta_out_of_domain' });
          break;
        }
        const parsedCurve = parseExpression(curveDef.expression);
        if (!parsedCurve.ok) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'invalid_curve_expression' });
          break;
        }
        const ptEv = evaluatePolarPointFromAst(
          parsedCurve.ast,
          thetaVal,
          curveDef.variant,
          def.branch ?? 'positive',
          { variables: numericVars, functions: userFunctions }
        );
        if (!ptEv.ok) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: ptEv.reason });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          x: ptEv.x,
          y: ptEv.y,
          r: ptEv.r,
          thetaRad: ptEv.theta,
          isNegativeRadius: ptEv.isNegativeRadius,
        });
        break;
      }

      case 'implicit_curve': {
        const contour = extractImplicitContour({
          equation: def.equation,
          bbox: def.domainBounds ?? doc.viewport.boundingBox,
          quality: def.quality ?? 'standard',
          env: { variables: numericVars, functions: userFunctions },
        });
        if (!contour.ok) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'undefined',
            reason: contour.reason,
          });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          segments: contour.segments,
          contourStatus: contour.status,
          components: contour.components,
          stats: contour.stats,
          warnings: contour.warnings,
        });
        break;
      }

      case 'inequality_region': {
        const reg = extractInequalityRegion({
          constraints: def.constraints,
          combineMode: def.combineMode,
          hatchPattern: def.hatchPattern ?? 'solid',
          bbox: viewportOverride ?? doc.viewport.boundingBox,
          quality: def.quality ?? 'standard',
          env: { variables: numericVars, functions: userFunctions },
        });
        if (!reg.ok) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'undefined',
            reason: reg.reason,
          });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          regionData: reg.data,
          labelAnchor: reg.data.labelAnchor,
        });
        break;
      }

      case 'numerical_analysis': {
        const activeBBox = viewportOverride ?? doc.viewport.boundingBox;
        const env = { variables: numericVars, functions: userFunctions };
        const evalNumExpr = (raw: string | undefined): number | null => {
          if (!raw || !raw.trim()) return null;
          const r = evaluateExpressionString(raw, env);
          return r.ok && Number.isFinite(r.value) ? r.value : null;
        };
        const targetDef = doc.objects[def.targetId];
        const targetEv = result.get(def.targetId);
        if (!targetDef || !targetEv || targetEv.status !== 'defined') {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'undefined',
            reason: 'parent_undefined',
            numericalStatus: 'invalid_domain',
            warnings: ['Target mathematical object is undefined.'],
          });
          break;
        }

        const makeScalarFromFnPlot = (fnObj: Extract<GeoObjectDefinition, { kind: 'function_plot' }>) => {
          const parsed = parseExpression(fnObj.expression);
          if (!parsed.ok) return null;
          const ast = parsed.ast;
          return (x: number): number | null => {
            const ev = evaluateAst(ast, {
              variables: { ...numericVars, [fnObj.paramName]: x },
              functions: userFunctions,
            });
            return ev.ok && Number.isFinite(ev.value) ? ev.value : null;
          };
        };

        if (
          def.op === 'signed_integral' ||
          def.op === 'geometric_area' ||
          def.op === 'area_between'
        ) {
          if (targetDef.kind !== 'function_plot') {
            result.set(id, {
              id,
              kind: def.kind,
              status: 'undefined',
              reason: 'unsupported_target',
              numericalStatus: 'unsupported',
              warnings: ['Cartesian integration requires an explicit function_plot target.'],
            });
            break;
          }
          const f = makeScalarFromFnPlot(targetDef);
          const a = evalNumExpr(def.intervalMinExpr);
          const b = evalNumExpr(def.intervalMaxExpr);
          let g: ((x: number) => number | null) | undefined;
          if (def.op === 'area_between' && def.secondaryId) {
            const secDef = doc.objects[def.secondaryId];
            if (!secDef || secDef.kind !== 'function_plot') {
              result.set(id, {
                id,
                kind: def.kind,
                status: 'undefined',
                reason: 'secondary_unsupported',
                numericalStatus: 'unsupported',
                warnings: ['Secondary curve for AreaBetween must be a function_plot.'],
              });
              break;
            }
            g = makeScalarFromFnPlot(secDef) ?? undefined;
          }
          if (!f || a === null || b === null) {
            result.set(id, {
              id,
              kind: def.kind,
              status: 'undefined',
              reason: 'invalid_bounds',
              numericalStatus: 'invalid_domain',
              warnings: ['Integration bounds or integrand expression are invalid.'],
            });
            break;
          }
          const res = measureCartesianArea({
            f,
            g,
            a,
            b,
            mode: def.op,
            method: def.method ?? 'adaptive_simpson',
            subdivisions: def.subdivisions,
            absTol: def.tolerance,
            relTol: def.tolerance,
            buildVizPolygons: Boolean(def.showMethodViz),
          });
          if (res.value !== null && Number.isFinite(res.value)) {
            numericVars[def.name] = res.value;
          }
          const midX = 0.5 * (a + b);
          const midY = (f(midX) ?? 0) * 0.5;
          result.set(id, {
            id,
            kind: def.kind,
            status: res.value !== null ? 'defined' : 'undefined',
            reason: res.value === null ? res.status : undefined,
            value: res.value ?? undefined,
            numericalStatus: res.status,
            method: res.method,
            interval: res.interval,
            evaluations: res.evaluations,
            subdivisionsUsed: res.subdivisionsUsed,
            estimatedError: res.estimatedError,
            crossingRoots: res.crossingRoots,
            shadedPolygons: def.showShading === false ? [] : res.shadedPolygons,
            vizPolygons: res.vizPolygons,
            warnings: res.warnings,
            labelAnchor: [midX, midY],
          });
          break;
        }

        if (def.op === 'polar_area') {
          if (targetDef.kind !== 'polar_curve') {
            result.set(id, {
              id,
              kind: def.kind,
              status: 'undefined',
              reason: 'unsupported_target',
              numericalStatus: 'unsupported',
              warnings: ['PolarArea requires a polar_curve target.'],
            });
            break;
          }
          const parsed = parseExpression(targetDef.expression);
          const aRaw = evalNumExpr(def.intervalMinExpr) ?? targetDef.thetaMin;
          const bRaw = evalNumExpr(def.intervalMaxExpr) ?? targetDef.thetaMax;
          const alphaRad = targetDef.angleUnit === 'deg' ? degToRad(aRaw) : aRaw;
          const betaRad = targetDef.angleUnit === 'deg' ? degToRad(bRaw) : bRaw;
          if (!parsed.ok) {
            result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parse_error', numericalStatus: 'invalid_domain' });
            break;
          }
          const rFn = (th: number): number | null => {
            const ev = evaluateAst(parsed.ast, {
              variables: { ...numericVars, theta: th, θ: th, t: th },
              functions: userFunctions,
            });
            return ev.ok && Number.isFinite(ev.value) ? ev.value : null;
          };
          const res = measurePolarArea({
            rFn,
            variant: targetDef.variant,
            alphaRad,
            betaRad,
            method: def.method ?? 'adaptive_simpson',
            subdivisions: def.subdivisions,
            absTol: def.tolerance,
            relTol: def.tolerance,
          });
          if (res.value !== null && Number.isFinite(res.value)) {
            numericVars[def.name] = res.value;
          }
          result.set(id, {
            id,
            kind: def.kind,
            status: res.value !== null ? 'defined' : 'undefined',
            reason: res.value === null ? res.status : undefined,
            value: res.value ?? undefined,
            numericalStatus: res.status,
            method: res.method,
            interval: res.intervalRad,
            evaluations: res.evaluations,
            estimatedError: res.estimatedError,
            repeatedTraversalSuspected: res.repeatedTraversalSuspected,
            shadedPolygons: def.showShading === false ? [] : res.shadedPolygons,
            warnings: res.warnings,
            labelAnchor: [0.5, 0.5],
          });
          break;
        }

        if (def.op === 'region_area') {
          if (targetDef.kind !== 'inequality_region') {
            result.set(id, {
              id,
              kind: def.kind,
              status: 'undefined',
              reason: 'unsupported_target',
              numericalStatus: 'unsupported',
              warnings: ['RegionArea requires an inequality_region target.'],
            });
            break;
          }
          const res = measureInequalityRegionArea({
            constraints: targetDef.constraints,
            combineMode: targetDef.combineMode,
            domain: activeBBox,
            env,
            baseGrid: def.subdivisions ? Math.min(72, Math.max(24, def.subdivisions)) : 48,
            maxSubdivisionDepth: 3,
          });
          if (res.value !== null && Number.isFinite(res.value)) {
            numericVars[def.name] = res.value;
          }
          const anchor =
            targetEv.kind === 'inequality_region' && targetEv.labelAnchor
              ? targetEv.labelAnchor
              : ([0, 0] as Vec2);
          result.set(id, {
            id,
            kind: def.kind,
            status: res.value !== null ? 'defined' : 'undefined',
            reason: res.value === null ? res.status : undefined,
            value: res.value ?? undefined,
            numericalStatus: res.status,
            method: res.method,
            evaluations: res.evaluations,
            estimatedError: res.empiricalConvergenceDiff,
            touchesDomainBoundary: res.touchesDomainBoundary,
            warnings: res.warnings,
            labelAnchor: anchor,
          });
          break;
        }

        if (def.op === 'arc_length') {
          if (targetDef.kind === 'function_plot') {
            const f = makeScalarFromFnPlot(targetDef);
            const a = evalNumExpr(def.intervalMinExpr);
            const b = evalNumExpr(def.intervalMaxExpr);
            if (!f || a === null || b === null) {
              result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'invalid_bounds', numericalStatus: 'invalid_domain' });
              break;
            }
            const res = measureCartesianArcLength(f, a, b, { absTol: def.tolerance, relTol: def.tolerance });
            if (res.value !== null) numericVars[def.name] = res.value;
            const midX = 0.5 * (a + b);
            result.set(id, {
              id,
              kind: def.kind,
              status: res.value !== null ? 'defined' : 'undefined',
              value: res.value ?? undefined,
              numericalStatus: res.status,
              method: 'adaptive_simpson',
              interval: res.interval,
              evaluations: res.evaluations,
              estimatedError: res.estimatedError,
              warnings: res.warnings,
              labelAnchor: [midX, f(midX) ?? 0],
            });
            break;
          }
          if (targetDef.kind === 'parametric_curve') {
            const px = parseExpression(targetDef.xExpr);
            const py = parseExpression(targetDef.yExpr);
            const t0 = evalNumExpr(def.intervalMinExpr) ?? targetDef.tMin;
            const t1 = evalNumExpr(def.intervalMaxExpr) ?? targetDef.tMax;
            if (!px.ok || !py.ok) {
              result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parse_error', numericalStatus: 'invalid_domain' });
              break;
            }
            const xFn = (t: number) => {
              const e = evaluateAst(px.ast, { variables: { ...numericVars, [targetDef.paramName]: t }, functions: userFunctions });
              return e.ok && Number.isFinite(e.value) ? e.value : null;
            };
            const yFn = (t: number) => {
              const e = evaluateAst(py.ast, { variables: { ...numericVars, [targetDef.paramName]: t }, functions: userFunctions });
              return e.ok && Number.isFinite(e.value) ? e.value : null;
            };
            const res = measureParametricArcLength(xFn, yFn, t0, t1, { absTol: def.tolerance, relTol: def.tolerance });
            if (res.value !== null) numericVars[def.name] = res.value;
            const tm = 0.5 * (t0 + t1);
            result.set(id, {
              id,
              kind: def.kind,
              status: res.value !== null ? 'defined' : 'undefined',
              value: res.value ?? undefined,
              numericalStatus: res.status,
              method: 'adaptive_simpson',
              interval: res.interval,
              evaluations: res.evaluations,
              estimatedError: res.estimatedError,
              warnings: res.warnings,
              labelAnchor: [xFn(tm) ?? 0, yFn(tm) ?? 0],
            });
            break;
          }
          if (targetDef.kind === 'polar_curve' && targetDef.variant === 'explicit') {
            const p = parseExpression(targetDef.expression);
            const aRaw = evalNumExpr(def.intervalMinExpr) ?? targetDef.thetaMin;
            const bRaw = evalNumExpr(def.intervalMaxExpr) ?? targetDef.thetaMax;
            const aRad = targetDef.angleUnit === 'deg' ? degToRad(aRaw) : aRaw;
            const bRad = targetDef.angleUnit === 'deg' ? degToRad(bRaw) : bRaw;
            if (!p.ok) {
              result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parse_error', numericalStatus: 'invalid_domain' });
              break;
            }
            const rFn = (th: number) => {
              const e = evaluateAst(p.ast, { variables: { ...numericVars, theta: th, θ: th, t: th }, functions: userFunctions });
              return e.ok && Number.isFinite(e.value) ? e.value : null;
            };
            const res = measurePolarArcLength(rFn, aRad, bRad, { absTol: def.tolerance, relTol: def.tolerance });
            if (res.value !== null) numericVars[def.name] = res.value;
            result.set(id, {
              id,
              kind: def.kind,
              status: res.value !== null ? 'defined' : 'undefined',
              value: res.value ?? undefined,
              numericalStatus: res.status,
              method: 'adaptive_simpson',
              interval: res.interval,
              evaluations: res.evaluations,
              estimatedError: res.estimatedError,
              warnings: res.warnings,
              labelAnchor: [0, 0],
            });
            break;
          }
          if (targetDef.kind === 'implicit_curve' && targetEv.kind === 'implicit_curve') {
            const res = measureImplicitPolylineLength(targetEv.segments ?? []);
            if (res.value !== null) numericVars[def.name] = res.value;
            result.set(id, {
              id,
              kind: def.kind,
              status: res.value !== null ? 'defined' : 'undefined',
              value: res.value ?? undefined,
              numericalStatus: res.status,
              method: 'implicit_polyline',
              evaluations: res.evaluations,
              estimatedError: null,
              warnings: res.warnings,
              labelAnchor: [0, 0],
            });
            break;
          }
          result.set(id, {
            id,
            kind: def.kind,
            status: 'undefined',
            reason: 'unsupported_target',
            numericalStatus: 'unsupported',
            warnings: ['ArcLength is supported for function_plot, parametric_curve, explicit polar_curve, and implicit_curve.'],
          });
          break;
        }

        if (def.op === 'derivative_at') {
          if (targetDef.kind !== 'function_plot') {
            result.set(id, {
              id,
              kind: def.kind,
              status: 'undefined',
              reason: 'unsupported_target',
              numericalStatus: 'unsupported',
              warnings: ['DerivativeAt requires a function_plot target.'],
            });
            break;
          }
          const f = makeScalarFromFnPlot(targetDef);
          const x0 = evalNumExpr(def.evalPointExpr);
          if (!f || x0 === null) {
            result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'invalid_point', numericalStatus: 'invalid_domain' });
            break;
          }
          const d = differentiate1D(f, x0);
          const y0 = f(x0);
          if (d.value !== null && Number.isFinite(d.value)) {
            numericVars[def.name] = d.value;
          }
          result.set(id, {
            id,
            kind: def.kind,
            status: d.value !== null ? 'defined' : 'undefined',
            reason: d.value === null ? d.classification : undefined,
            value: d.value ?? undefined,
            numericalStatus: d.status,
            method: d.method,
            evaluations: d.evaluations,
            estimatedError: d.estimatedError,
            evalPoint: y0 !== null ? [x0, y0] : null,
            warnings: d.warnings,
            labelAnchor: y0 !== null ? [x0, y0] : null,
          });
          break;
        }
        break;
      }

      case 'numerical_tangent': {
        const env = { variables: numericVars, functions: userFunctions };
        const curveDef = doc.objects[def.curveId];
        const curveEv = result.get(def.curveId);
        if (!curveDef || !curveEv || curveEv.status !== 'defined') {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined', numericalStatus: 'invalid_domain' });
          break;
        }

        let ptCoord: Vec2 | null = null;
        if (def.pointId) {
          const ptEv = result.get(def.pointId);
          if (ptEv && ptEv.status === 'defined' && 'x' in ptEv && ptEv.x !== undefined && ptEv.y !== undefined) {
            ptCoord = [ptEv.x, ptEv.y];
          }
        }
        let atVal: number | null = null;
        if (def.atExpr && def.atExpr.trim()) {
          const evAt = evaluateExpressionString(def.atExpr, env);
          if (evAt.ok && Number.isFinite(evAt.value)) atVal = evAt.value;
        }

        let tnRes = null;
        if (curveDef.kind === 'function_plot') {
          const parsed = parseExpression(curveDef.expression);
          const x0 = atVal ?? ptCoord?.[0] ?? null;
          if (parsed.ok && x0 !== null) {
            const f = (x: number) => {
              const e = evaluateAst(parsed.ast, { variables: { ...numericVars, [curveDef.paramName]: x }, functions: userFunctions });
              return e.ok && Number.isFinite(e.value) ? e.value : null;
            };
            tnRes = computeFunctionTangentOrNormal(f, x0, def.lineKind);
          }
        } else if (curveDef.kind === 'parametric_curve') {
          const px = parseExpression(curveDef.xExpr);
          const py = parseExpression(curveDef.yExpr);
          if (px.ok && py.ok && atVal !== null) {
            const xFn = (t: number) => {
              const e = evaluateAst(px.ast, { variables: { ...numericVars, [curveDef.paramName]: t }, functions: userFunctions });
              return e.ok && Number.isFinite(e.value) ? e.value : null;
            };
            const yFn = (t: number) => {
              const e = evaluateAst(py.ast, { variables: { ...numericVars, [curveDef.paramName]: t }, functions: userFunctions });
              return e.ok && Number.isFinite(e.value) ? e.value : null;
            };
            tnRes = computeParametricTangentOrNormal(xFn, yFn, atVal, def.lineKind);
          }
        } else if (curveDef.kind === 'polar_curve' && curveDef.variant === 'explicit') {
          const p = parseExpression(curveDef.expression);
          if (p.ok && atVal !== null) {
            const thRad = curveDef.angleUnit === 'deg' ? degToRad(atVal) : atVal;
            const rFn = (th: number) => {
              const e = evaluateAst(p.ast, { variables: { ...numericVars, theta: th, θ: th, t: th }, functions: userFunctions });
              return e.ok && Number.isFinite(e.value) ? e.value : null;
            };
            tnRes = computePolarTangentOrNormal(rFn, thRad, def.lineKind);
          }
        } else if (curveDef.kind === 'implicit_curve' && ptCoord) {
          const split = splitImplicitEquation(curveDef.equation);
          if (split.ok) {
            const lAst = parseExpression(split.lhs);
            const rAst = split.rhs ? parseExpression(split.rhs) : null;
            if (lAst.ok && (!rAst || rAst.ok)) {
              const F = (x: number, y: number) => {
                const l = evaluateAst(lAst.ast, { variables: { ...numericVars, x, y }, functions: userFunctions });
                if (!l.ok || !Number.isFinite(l.value)) return null;
                if (!rAst || !rAst.ok) return l.value;
                const r = evaluateAst(rAst.ast, { variables: { ...numericVars, x, y }, functions: userFunctions });
                return r.ok && Number.isFinite(r.value) ? l.value - r.value : null;
              };
              tnRes = computeImplicitTangentOrNormal(F, ptCoord[0], ptCoord[1], def.lineKind);
            }
          }
        } else if (curveDef.kind === 'general_conic' && curveEv.kind === 'general_conic' && curveEv.analysis && ptCoord) {
          const { A, B, C, D, E, F: Fc } = curveEv.analysis.normalizedCoefficients;
          const F = (x: number, y: number) => A * x * x + B * x * y + C * y * y + D * x + E * y + Fc;
          tnRes = computeImplicitTangentOrNormal(F, ptCoord[0], ptCoord[1], def.lineKind);
        }

        if (!tnRes || !tnRes.stdform || !tnRes.p1 || !tnRes.p2 || !tnRes.point) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'undefined',
            reason: tnRes?.status ?? 'invalid_tangent',
            numericalStatus: tnRes?.status ?? 'invalid_domain',
            warnings: tnRes?.warnings ?? ['Could not construct tangent/normal line at the specified point.'],
          });
          break;
        }

        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          p1: tnRes.p1,
          p2: tnRes.p2,
          stdform: tnRes.stdform,
          contactPoint: tnRes.point,
          isVertical: tnRes.isVertical,
          slope: tnRes.slope,
          numericalStatus: tnRes.status,
          evaluations: tnRes.evaluations,
          warnings: tnRes.warnings,
        });
        break;
      }

      case 'numerical_intersection': {
        const activeBBox = viewportOverride ?? doc.viewport.boundingBox;
        const c1Def = doc.objects[def.curve1Id];
        const c2Def = doc.objects[def.curve2Id];
        const c1Ev = result.get(def.curve1Id);
        const c2Ev = result.get(def.curve2Id);
        if (!c1Def || !c2Def || !c1Ev || !c2Ev || c1Ev.status !== 'defined' || c2Ev.status !== 'defined') {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined', numericalStatus: 'invalid_domain' });
          break;
        }

        const pairKey = `${def.curve1Id}::${def.curve2Id}`;
        let interRes = numIntersectionCache.get(pairKey);
        if (!interRes) {
          const [bxMin, , bxMax] = activeBBox;
          const loX = Math.min(bxMin, bxMax);
          const hiX = Math.max(bxMin, bxMax);

          if (c1Def.kind === 'function_plot' && c2Def.kind === 'function_plot') {
            const p1 = parseExpression(c1Def.expression);
            const p2 = parseExpression(c2Def.expression);
            if (p1.ok && p2.ok) {
              const f1 = (x: number) => {
                const e = evaluateAst(p1.ast, { variables: { ...numericVars, [c1Def.paramName]: x }, functions: userFunctions });
                return e.ok && Number.isFinite(e.value) ? e.value : null;
              };
              const f2 = (x: number) => {
                const e = evaluateAst(p2.ast, { variables: { ...numericVars, [c2Def.paramName]: x }, functions: userFunctions });
                return e.ok && Number.isFinite(e.value) ? e.value : null;
              };
              interRes = intersectExplicitFunctions(f1, f2, loX, hiX);
            }
          }

          if (!interRes) {
            const buildHandle = (oDef: GeoObjectDefinition, oEv: EvaluatedObject): ImplicitCurveHandle | null => {
              if (oDef.kind === 'function_plot' && oEv.kind === 'function_plot') {
                const p = parseExpression(oDef.expression);
                if (!p.ok) return null;
                return {
                  F: (x, y) => {
                    const e = evaluateAst(p.ast, { variables: { ...numericVars, [oDef.paramName]: x }, functions: userFunctions });
                    return e.ok && Number.isFinite(e.value) ? y - e.value : null;
                  },
                  segments: oEv.segments ?? [],
                };
              }
              if (oDef.kind === 'implicit_curve' && oEv.kind === 'implicit_curve') {
                const split = splitImplicitEquation(oDef.equation);
                if (!split.ok) return null;
                const l = parseExpression(split.lhs);
                const r = split.rhs ? parseExpression(split.rhs) : null;
                if (!l.ok || (r && !r.ok)) return null;
                return {
                  F: (x, y) => {
                    const lv = evaluateAst(l.ast, { variables: { ...numericVars, x, y }, functions: userFunctions });
                    if (!lv.ok || !Number.isFinite(lv.value)) return null;
                    if (!r || !r.ok) return lv.value;
                    const rv = evaluateAst(r.ast, { variables: { ...numericVars, x, y }, functions: userFunctions });
                    return rv.ok && Number.isFinite(rv.value) ? lv.value - rv.value : null;
                  },
                  segments: oEv.segments ?? [],
                };
              }
              if (
                (oDef.kind === 'general_conic' ||
                  oDef.kind === 'conic_five_points' ||
                  oDef.kind === 'parabola_four_points') &&
                (oEv.kind === 'general_conic' ||
                  oEv.kind === 'conic_five_points' ||
                  oEv.kind === 'parabola_four_points') &&
                oEv.analysis
              ) {
                const { A, B, C, D, E, F: Fc } = oEv.analysis.normalizedCoefficients;
                return {
                  F: (x, y) => A * x * x + B * x * y + C * y * y + D * x + E * y + Fc,
                  segments: oEv.segments ?? [],
                };
              }
              if ('stdform' in oEv && oEv.stdform && 'p1' in oEv && oEv.p1 && oEv.p2) {
                const [c, a, b] = oEv.stdform;
                return {
                  F: (x, y) => c + a * x + b * y,
                  segments: [[oEv.p1, oEv.p2]],
                };
              }
              if ('center' in oEv && oEv.center && 'radius' in oEv && oEv.radius !== undefined) {
                const [cx, cy] = oEv.center;
                const rad = oEv.radius;
                const seg: Vec2[] = [];
                for (let k = 0; k <= 64; k++) {
                  const ang = (2 * Math.PI * k) / 64;
                  seg.push([cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)]);
                }
                return {
                  F: (x, y) => (x - cx) * (x - cx) + (y - cy) * (y - cy) - rad * rad,
                  segments: [seg],
                };
              }
              if (oDef.kind === 'polar_curve' && oDef.variant === 'explicit' && oEv.kind === 'polar_curve') {
                const p = parseExpression(oDef.expression);
                if (!p.ok) return null;
                return {
                  F: (x, y) => {
                    const th = Math.atan2(y, x);
                    const thNorm = th < 0 ? th + 2 * Math.PI : th;
                    const e = evaluateAst(p.ast, { variables: { ...numericVars, theta: thNorm, θ: thNorm, t: thNorm }, functions: userFunctions });
                    if (!e.ok || !Number.isFinite(e.value)) return null;
                    return Math.hypot(x, y) - Math.abs(e.value);
                  },
                  segments: oEv.segments ?? [],
                };
              }
              return null;
            };

            const h1 = buildHandle(c1Def, c1Ev);
            const h2 = buildHandle(c2Def, c2Ev);
            if (h1 && h2) {
              interRes = intersectImplicitSystems(h1, h2, activeBBox);
            } else {
              interRes = {
                points: [],
                status: 'unsupported',
                coincidentSuspected: false,
                evaluations: 0,
                warnings: ['Unsupported curve combination for NumericalIntersect.'],
              };
            }
          }
          numIntersectionCache.set(pairKey, interRes);
        }

        const slotPt = interRes.points[def.slotIndex];
        if (!slotPt) {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'undefined',
            reason: interRes.coincidentSuspected ? 'coincident_curves' : 'slot_empty',
            totalFound: interRes.points.length,
            coincidentSuspected: interRes.coincidentSuspected,
            numericalStatus: interRes.status,
            evaluations: interRes.evaluations,
            warnings: interRes.warnings,
          });
          break;
        }

        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          x: slotPt.x,
          y: slotPt.y,
          residual1: slotPt.residual1,
          residual2: slotPt.residual2,
          isTangential: slotPt.isTangential,
          totalFound: interRes.points.length,
          coincidentSuspected: interRes.coincidentSuspected,
          numericalStatus: interRes.status,
          evaluations: interRes.evaluations,
          warnings: interRes.warnings,
        });
        break;
      }
    }
  }

  // Finalize dynamic {{expr}} text annotations after all numeric variables & user functions are evaluated
  for (const id of doc.constructionOrder) {
    const def = doc.objects[id];
    if (!def || def.kind !== 'text_annotation' || !def.text.includes('{{')) continue;
    const ev = result.get(id);
    if (ev && ev.kind === 'text_annotation') {
      ev.text = resolveDynamicLabelText(
        def.text,
        { variables: numericVars, functions: userFunctions },
        def.precision ?? 2
      );
    }
  }

  return result;
}
