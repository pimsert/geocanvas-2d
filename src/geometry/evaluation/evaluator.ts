import {
  computeAngleBisector,
  computeMidpoint,
  computeOrthogonalProjection,
  computeParallelLine,
  computePerpendicularBisector,
  computePerpendicularLine,
} from '../constructions/derived';
import {
  intersectCircleCircle,
  intersectLinearCircle,
  intersectLinearLinear,
  type CircleGeometry,
  type LinearDomain,
  type LinearGeometry,
} from '../constructions/intersections';
import {
  computeCircleTangents,
  computeTriangleCenter,
} from '../constructions/tangentsAndCenters';
import { getDependencyGraph } from '../dependencies/dependencyGraph';
import {
  isCircleKind,
  isInfiniteLineKind,
  isLinearKind,
  isPointKind,
  isPolygonKind,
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
} from '../validation/tolerances';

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
    | 'polygon_vertex'
    | 'intersection_point'
    | 'midpoint_two_points'
    | 'midpoint_segment'
    | 'orthogonal_projection'
    | 'tangent_point'
    | 'triangle_center';
  x?: number;
  y?: number;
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
  stdform?: readonly [number, number, number]; // c + a*x + b*y = 0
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

export interface EvaluatedText extends EvaluatedBase {
  kind: 'text_annotation';
  x?: number;
  y?: number;
  text: string;
}

export type EvaluatedObject =
  | EvaluatedPoint
  | EvaluatedLinear
  | EvaluatedCircle
  | EvaluatedPolygon
  | EvaluatedText;

export type EvaluationMap = Map<ObjectId, EvaluatedObject>;

export interface TransientOverride {
  x?: number;
  y?: number;
  parameter?: number;
  edgeIndex?: number;
}

function getDefinedPoint(evalMap: EvaluationMap, id: ObjectId): Vec2 | null {
  const ev = evalMap.get(id);
  if (!ev || ev.status !== 'defined') return null;
  if (isPointKind(ev.kind) && 'x' in ev && ev.x !== undefined && ev.y !== undefined) {
    return [ev.x, ev.y];
  }
  return null;
}

function getDefinedLinear(evalMap: EvaluationMap, id: ObjectId): LinearGeometry | null {
  const ev = evalMap.get(id);
  if (!ev || ev.status !== 'defined' || !isLinearKind(ev.kind)) return null;
  if (!('p1' in ev) || !ev.p1 || !ev.p2) return null;
  let domain: LinearDomain = 'line';
  if (ev.kind === 'segment_two_points') domain = 'segment';
  else if (ev.kind === 'ray_two_points') domain = 'ray';
  else if (ev.kind === 'vector_two_points') domain = 'vector';
  else if (isInfiniteLineKind(ev.kind)) domain = 'line';
  return { p1: ev.p1, p2: ev.p2, domain };
}

function getDefinedCircle(evalMap: EvaluationMap, id: ObjectId): CircleGeometry | null {
  const ev = evalMap.get(id);
  if (!ev || ev.status !== 'defined' || !isCircleKind(ev.kind)) return null;
  if (!('center' in ev) || !ev.center || ev.radius === undefined) return null;
  return { center: ev.center, radius: ev.radius };
}

function getTriangleVertices(
  evalMap: EvaluationMap,
  vertices?: readonly [ObjectId, ObjectId, ObjectId],
  triangleId?: ObjectId
): [Vec2, Vec2, Vec2] | null {
  if (triangleId) {
    const tri = evalMap.get(triangleId);
    if (
      tri &&
      tri.kind === 'triangle' &&
      tri.vertices &&
      tri.vertices.length === 3
    ) {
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

export function computePolygonMetrics(vertices: readonly Vec2[]): {
  area: number;
  perimeter: number;
  isSelfIntersecting: boolean;
} {
  const n = vertices.length;
  let signed2 = 0;
  let perimeter = 0;
  for (let i = 0; i < n; i++) {
    const p = vertices[i]!;
    const q = vertices[(i + 1) % n]!;
    signed2 += p[0] * q[1] - q[0] * p[1];
    perimeter += distance2D(p[0], p[1], q[0], q[1]);
  }
  return {
    area: Math.abs(signed2) / 2,
    perimeter,
    isSelfIntersecting: isPolygonSelfIntersecting(vertices),
  };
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
    isLinearKind(targetEval.kind) &&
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
    isCircleKind(targetEval.kind) &&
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
    isPolygonKind(targetEval.kind) &&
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

  return { status: 'undefined', reason: 'incompatible_parent' };
}

export function projectPointOntoObject(
  x: number,
  y: number,
  targetEval: EvaluatedObject
): { paramType: ConstrainedParamType; parameter: number; edgeIndex?: number; x: number; y: number } | null {
  if (targetEval.status !== 'defined') return null;

  if (isLinearKind(targetEval.kind) && 'p1' in targetEval && targetEval.p1 && targetEval.p2) {
    const [x1, y1] = targetEval.p1;
    const [x2, y2] = targetEval.p2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq <= EPS_ABS * EPS_ABS) return null;

    let t = ((x - x1) * dx + (y - y1) * dy) / lenSq;
    let paramType: ConstrainedParamType = 'line';
    if (targetEval.kind === 'segment_two_points' || targetEval.kind === 'vector_two_points') {
      paramType = 'segment';
      t = Math.max(0, Math.min(1, t));
    } else if (targetEval.kind === 'ray_two_points') {
      paramType = 'ray';
      t = Math.max(0, t);
    }

    return { paramType, parameter: t, x: x1 + t * dx, y: y1 + t * dy };
  }

  if (isCircleKind(targetEval.kind) && 'center' in targetEval && targetEval.center && targetEval.radius !== undefined) {
    const [cx, cy] = targetEval.center;
    const theta = normalizeAngle(Math.atan2(y - cy, x - cx));
    return {
      paramType: 'circle',
      parameter: theta,
      x: cx + targetEval.radius * Math.cos(theta),
      y: cy + targetEval.radius * Math.sin(theta),
    };
  }

  if (isPolygonKind(targetEval.kind) && 'vertices' in targetEval && targetEval.vertices && targetEval.vertices.length >= 3) {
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
 * Authoritative pure topological evaluator for GeometryDocument (v3 — all 27 object kinds).
 */
export function evaluateDocument(
  doc: GeometryDocument,
  transientOverrides?: Record<ObjectId, TransientOverride>
): EvaluationMap {
  const result: EvaluationMap = new Map();
  const graph = getDependencyGraph(doc);
  let order: ObjectId[];
  try {
    order = graph.getTopologicalOrder();
  } catch {
    order = [...doc.constructionOrder];
  }

  for (const id of order) {
    const def = doc.objects[id];
    if (!def) continue;
    const override = transientOverrides?.[id];

    switch (def.kind) {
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
        const poly = result.get(def.polygonId);
        if (
          !poly ||
          poly.status !== 'defined' ||
          !isPolygonKind(poly.kind) ||
          !('vertices' in poly) ||
          !poly.vertices ||
          !poly.vertices[def.vertexIndex]
        ) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
        } else {
          const [vx, vy] = poly.vertices[def.vertexIndex]!;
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
        const a = p1[1] - p2[1];
        const b = p2[0] - p1[0];
        const c = p1[0] * p2[1] - p2[0] * p1[1];
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          p1,
          p2,
          dx,
          dy,
          length: Math.hypot(dx, dy),
          stdform: [c, a, b],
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
        const scale = Math.max(Math.abs(c[0]), Math.abs(c[1]), def.radius, 1);
        if (!Number.isFinite(def.radius) || def.radius <= epsLen(scale)) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: 'zero_radius' });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          center: c,
          radius: def.radius,
          area: Math.PI * def.radius * def.radius,
          circumference: 2 * Math.PI * def.radius,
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

      // --- Phase 3 Constructions ---

      case 'intersection_point': {
        const l1 = getDefinedLinear(result, def.obj1);
        const l2 = getDefinedLinear(result, def.obj2);
        const c1 = getDefinedCircle(result, def.obj1);
        const c2 = getDefinedCircle(result, def.obj2);

        let res;
        if (l1 && l2) {
          res = intersectLinearLinear(l1, l2);
        } else if (l1 && c2) {
          res = intersectLinearCircle(l1, c2);
        } else if (c1 && l2) {
          res = intersectLinearCircle(l2, c1);
        } else if (c1 && c2) {
          res = intersectCircleCircle(c1, c2);
        } else {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }

        if (res.branches) {
          const branchPt = res.branches[def.branchIndex];
          if (branchPt) {
            result.set(id, { id, kind: def.kind, status: 'defined', x: branchPt[0], y: branchPt[1] });
          } else {
            result.set(id, {
              id,
              kind: def.kind,
              status: res.classification === 'degenerate' ? 'degenerate' : 'undefined',
              reason: res.reason ?? 'outside_finite_domain',
            });
          }
        } else if (res.classification === 'one' && res.points[0]) {
          // At tangency (one intersection), both branch 0 and branch 1 share the tangency point
          // while preserving distinct persistent IDs!
          const [ix, iy] = res.points[0];
          result.set(id, { id, kind: def.kind, status: 'defined', x: ix, y: iy });
        } else if (res.classification === 'two' && res.points[def.branchIndex]) {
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
        // Mathematically valid even when p1 = p2
        const [mx, my] = computeMidpoint(p1, p2);
        result.set(id, { id, kind: def.kind, status: 'defined', x: mx, y: my });
        break;
      }

      case 'midpoint_segment': {
        const segDef = doc.objects[def.segmentId];
        if (!segDef || segDef.kind !== 'segment_two_points') {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'invalid_parent' });
          break;
        }
        const p1 = getDefinedPoint(result, segDef.p1);
        const p2 = getDefinedPoint(result, segDef.p2);
        if (!p1 || !p2) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const [mx, my] = computeMidpoint(p1, p2);
        result.set(id, { id, kind: def.kind, status: 'defined', x: mx, y: my });
        break;
      }

      case 'perpendicular_line': {
        const pt = getDefinedPoint(result, def.pointId);
        const lin = getDefinedLinear(result, def.lineId);
        if (!pt || !lin) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const res = computePerpendicularLine(pt, lin.p1, lin.p2);
        if (res.status !== 'defined' || !res.p1 || !res.p2 || !res.stdform) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: res.reason });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          p1: res.p1,
          p2: res.p2,
          stdform: res.stdform,
        });
        break;
      }

      case 'parallel_line': {
        const pt = getDefinedPoint(result, def.pointId);
        const lin = getDefinedLinear(result, def.lineId);
        if (!pt || !lin) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
        const res = computeParallelLine(pt, lin.p1, lin.p2);
        if (res.status !== 'defined' || !res.p1 || !res.p2 || !res.stdform) {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: res.reason });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          p1: res.p1,
          p2: res.p2,
          stdform: res.stdform,
        });
        break;
      }

      case 'perpendicular_bisector': {
        let p1: Vec2 | null = null;
        let p2: Vec2 | null = null;
        if (def.segmentId) {
          const segDef = doc.objects[def.segmentId];
          if (segDef && segDef.kind === 'segment_two_points') {
            p1 = getDefinedPoint(result, segDef.p1);
            p2 = getDefinedPoint(result, segDef.p2);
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
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          p1: res.p1,
          p2: res.p2,
          stdform: res.stdform,
        });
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
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          p1: res.p1,
          p2: res.p2,
          stdform: res.stdform,
        });
        break;
      }

      case 'orthogonal_projection': {
        const pt = getDefinedPoint(result, def.pointId);
        const lin = getDefinedLinear(result, def.lineId);
        if (!pt || !lin) {
          result.set(id, { id, kind: def.kind, status: 'undefined', reason: 'parent_undefined' });
          break;
        }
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

      case 'text_annotation': {
        if (def.anchorId) {
          const anchor = result.get(def.anchorId);
          if (!anchor || anchor.status !== 'defined') {
            result.set(id, {
              id,
              kind: def.kind,
              status: 'undefined',
              reason: 'parent_undefined',
              text: def.text,
            });
            break;
          }
          let ax = def.x;
          let ay = def.y;
          if (isPointKind(anchor.kind) && 'x' in anchor && anchor.x !== undefined && anchor.y !== undefined) {
            ax = anchor.x;
            ay = anchor.y;
          } else if (isCircleKind(anchor.kind) && 'center' in anchor && anchor.center) {
            ax = anchor.center[0];
            ay = anchor.center[1];
          } else if (isLinearKind(anchor.kind) && 'p1' in anchor && anchor.p1 && anchor.p2) {
            ax = (anchor.p1[0] + anchor.p2[0]) / 2;
            ay = (anchor.p1[1] + anchor.p2[1]) / 2;
          } else if (isPolygonKind(anchor.kind) && 'vertices' in anchor && anchor.vertices && anchor.vertices.length > 0) {
            ax = anchor.vertices.reduce((s, v) => s + v[0], 0) / anchor.vertices.length;
            ay = anchor.vertices.reduce((s, v) => s + v[1], 0) / anchor.vertices.length;
          }
          result.set(id, {
            id,
            kind: def.kind,
            status: 'defined',
            x: ax + def.offsetX,
            y: ay + def.offsetY,
            text: def.text,
          });
        } else {
          result.set(id, {
            id,
            kind: def.kind,
            status: 'defined',
            x: override?.x ?? def.x,
            y: override?.y ?? def.y,
            text: def.text,
          });
        }
        break;
      }
    }
  }

  return result;
}
