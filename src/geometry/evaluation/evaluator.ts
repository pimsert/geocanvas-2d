import { getDependencyGraph } from '../dependencies/dependencyGraph';
import type {
  ConstrainedParamType,
  GeoObjectDefinition,
  GeometryDocument,
  ObjectId,
  RegularPolygonOrientation,
} from '../model/document';
import {
  EPS_ABS,
  EPS_ANG,
  computeCircumcenter,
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
  kind: 'free_point' | 'point_on_object';
  x?: number;
  y?: number;
}

export interface EvaluatedLinear extends EvaluatedBase {
  kind: 'line_two_points' | 'segment_two_points' | 'ray_two_points' | 'vector_two_points';
  p1?: Vec2;
  p2?: Vec2;
  length?: number;
  dx?: number;
  dy?: number;
  stdform?: readonly [number, number, number]; // c + a*x + b*y = 0
}

export interface EvaluatedCircle extends EvaluatedBase {
  kind: 'circle_center_point' | 'circle_center_radius' | 'circle_three_points';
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
  if (
    (ev.kind === 'free_point' || ev.kind === 'point_on_object') &&
    ev.x !== undefined &&
    ev.y !== undefined
  ) {
    return [ev.x, ev.y];
  }
  return null;
}

export function normalizeAngle(theta: number): number {
  const twoPi = 2 * Math.PI;
  const mod = theta % twoPi;
  return mod < 0 ? mod + twoPi : mod;
}

/**
 * Computes regular n-gon vertices deterministically from two adjacent vertices P1, P2.
 * For orientation = 'ccw', each subsequent edge turns +2π/n counter-clockwise.
 * For orientation = 'cw', each subsequent edge turns -2π/n clockwise.
 */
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
      if (i === 0 && j === n - 1) continue; // Adjacent closing edge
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

/**
 * Evaluates a point_on_object from its construction parameter and its evaluated parent.
 */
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
    (targetEval.kind === 'line_two_points' ||
      targetEval.kind === 'segment_two_points' ||
      targetEval.kind === 'ray_two_points' ||
      targetEval.kind === 'vector_two_points') &&
    targetEval.p1 &&
    targetEval.p2
  ) {
    let t = parameter;
    if (paramType === 'segment') t = Math.max(0, Math.min(1, t));
    else if (paramType === 'ray') t = Math.max(0, t);
    const [x1, y1] = targetEval.p1;
    const [x2, y2] = targetEval.p2;
    return {
      status: 'defined',
      x: x1 + t * (x2 - x1),
      y: y1 + t * (y2 - y1),
    };
  }

  if (
    paramType === 'circle' &&
    (targetEval.kind === 'circle_center_point' ||
      targetEval.kind === 'circle_center_radius' ||
      targetEval.kind === 'circle_three_points') &&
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
    (targetEval.kind === 'triangle' ||
      targetEval.kind === 'polygon' ||
      targetEval.kind === 'regular_polygon') &&
    targetEval.vertices &&
    targetEval.vertices.length >= 3
  ) {
    const verts = targetEval.vertices;
    const idx = Math.max(0, Math.min(verts.length - 1, edgeIndex ?? 0));
    const v1 = verts[idx]!;
    const v2 = verts[(idx + 1) % verts.length]!;
    const t = Math.max(0, Math.min(1, parameter));
    return {
      status: 'defined',
      x: v1[0] + t * (v2[0] - v1[0]),
      y: v1[1] + t * (v2[1] - v1[1]),
    };
  }

  return { status: 'undefined', reason: 'incompatible_parent' };
}

/**
 * Projects a Cartesian point (x, y) onto an evaluated parent object to obtain
 * the constrained construction parameter (scalar t, angle theta, or edgeIndex + t).
 */
export function projectPointOntoObject(
  x: number,
  y: number,
  targetEval: EvaluatedObject
): { paramType: ConstrainedParamType; parameter: number; edgeIndex?: number; x: number; y: number } | null {
  if (targetEval.status !== 'defined') return null;

  if (
    (targetEval.kind === 'line_two_points' ||
      targetEval.kind === 'segment_two_points' ||
      targetEval.kind === 'ray_two_points' ||
      targetEval.kind === 'vector_two_points') &&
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
    if (targetEval.kind === 'segment_two_points' || targetEval.kind === 'vector_two_points') {
      paramType = 'segment';
      t = Math.max(0, Math.min(1, t));
    } else if (targetEval.kind === 'ray_two_points') {
      paramType = 'ray';
      t = Math.max(0, t);
    }

    return {
      paramType,
      parameter: t,
      x: x1 + t * dx,
      y: y1 + t * dy,
    };
  }

  if (
    (targetEval.kind === 'circle_center_point' ||
      targetEval.kind === 'circle_center_radius' ||
      targetEval.kind === 'circle_three_points') &&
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
    (targetEval.kind === 'triangle' ||
      targetEval.kind === 'polygon' ||
      targetEval.kind === 'regular_polygon') &&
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
      const t = lenSq <= EPS_ABS * EPS_ABS ? 0 : Math.max(0, Math.min(1, ((x - v1[0]) * dx + (y - v1[1]) * dy) / lenSq));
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

    return {
      paramType: 'polygon_boundary',
      parameter: bestT,
      edgeIndex: bestEdge,
      x: bestX,
      y: bestY,
    };
  }

  return null;
}

/**
 * Pure topological evaluator for the entire GeometryDocument.
 * Independently validates degeneracies and propagates undefined states to descendants.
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
        // Line equation: a*x + b*y + c = 0 where a = y1 - y2, b = x2 - x1, c = x1*y2 - x2*y1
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
        const circum = computeCircumcenter(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
        if (circum.status !== 'defined') {
          result.set(id, { id, kind: def.kind, status: 'degenerate', reason: circum.reason });
          break;
        }
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          center: [circum.x, circum.y],
          radius: circum.radius,
          area: Math.PI * circum.radius * circum.radius,
          circumference: 2 * Math.PI * circum.radius,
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
        // Check zero-length edge or collinearity for triangles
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
          const sinT = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (ab * ac);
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
        result.set(id, {
          id,
          kind: def.kind,
          status: 'defined',
          vertices: coords,
          ...metrics,
        });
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
          if ((anchor.kind === 'free_point' || anchor.kind === 'point_on_object') && anchor.x !== undefined && anchor.y !== undefined) {
            ax = anchor.x;
            ay = anchor.y;
          } else if (anchor.kind === 'circle_center_point' || anchor.kind === 'circle_center_radius' || anchor.kind === 'circle_three_points') {
            if (anchor.center) {
              ax = anchor.center[0];
              ay = anchor.center[1];
            }
          } else if (
            (anchor.kind === 'line_two_points' ||
              anchor.kind === 'segment_two_points' ||
              anchor.kind === 'ray_two_points' ||
              anchor.kind === 'vector_two_points') &&
            anchor.p1 &&
            anchor.p2
          ) {
            ax = (anchor.p1[0] + anchor.p2[0]) / 2;
            ay = (anchor.p1[1] + anchor.p2[1]) / 2;
          } else if (
            (anchor.kind === 'triangle' || anchor.kind === 'polygon' || anchor.kind === 'regular_polygon') &&
            anchor.vertices &&
            anchor.vertices.length > 0
          ) {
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
