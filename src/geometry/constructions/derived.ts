import type { AngleBisectorVariant } from '../model/document';
import { EPS_ANG, epsLen, isZeroVector } from '../validation/tolerances';
import type { Vec2 } from './intersections';

export interface LineResult {
  status: 'defined' | 'degenerate';
  reason?: string;
  p1?: Vec2;
  p2?: Vec2;
  stdform?: readonly [number, number, number]; // c + a*x + b*y = 0
}

function makeLineFromPointAndDir(p: Vec2, dirX: number, dirY: number): LineResult {
  const len = Math.hypot(dirX, dirY);
  if (len <= 1e-15) {
    return { status: 'degenerate', reason: 'zero_length_vector' };
  }
  const ux = dirX / len;
  const uy = dirY / len;
  const p2: Vec2 = [p[0] + ux, p[1] + uy];
  // a*x + b*y + c = 0 where a = -uy, b = ux, c = uy*px - ux*py
  const a = -uy;
  const b = ux;
  const c = uy * p[0] - ux * p[1];
  return { status: 'defined', p1: p, p2, stdform: [c, a, b] };
}

/**
 * Midpoint M = (A + B) / 2.
 * Remains valid even when A and B coincide (M = A).
 */
export function computeMidpoint(a: Vec2, b: Vec2): Vec2 {
  return [a[0] + (b[0] - a[0]) * 0.5, a[1] + (b[1] - a[1]) * 0.5];
}

export function computePerpendicularLine(through: Vec2, ref1: Vec2, ref2: Vec2): LineResult {
  const dx = ref2[0] - ref1[0];
  const dy = ref2[1] - ref1[1];
  const scale = Math.max(Math.abs(ref1[0]), Math.abs(ref1[1]), Math.abs(ref2[0]), Math.abs(ref2[1]), 1);
  if (isZeroVector(dx, dy, scale)) {
    return { status: 'degenerate', reason: 'zero_length_vector' };
  }
  return makeLineFromPointAndDir(through, -dy, dx);
}

export function computeParallelLine(through: Vec2, ref1: Vec2, ref2: Vec2): LineResult {
  const dx = ref2[0] - ref1[0];
  const dy = ref2[1] - ref1[1];
  const scale = Math.max(Math.abs(ref1[0]), Math.abs(ref1[1]), Math.abs(ref2[0]), Math.abs(ref2[1]), 1);
  if (isZeroVector(dx, dy, scale)) {
    return { status: 'degenerate', reason: 'zero_length_vector' };
  }
  return makeLineFromPointAndDir(through, dx, dy);
}

export function computePerpendicularBisector(a: Vec2, b: Vec2): LineResult {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const scale = Math.max(Math.abs(a[0]), Math.abs(a[1]), Math.abs(b[0]), Math.abs(b[1]), 1);
  if (isZeroVector(dx, dy, scale)) {
    return { status: 'degenerate', reason: 'coincident_points' };
  }
  const mid = computeMidpoint(a, b);
  return makeLineFromPointAndDir(mid, -dy, dx);
}

/**
 * Angle bisector for 3-point angle A-B-C (rays BA and BC, B = vertex).
 * - Internal bisector: direction of u + v (for straight angle u = -v, unique perpendicular (-uy, ux)).
 * - External bisector: perpendicular to the internal bisector.
 * - Rejects zero-length arms (A=B or C=B) as degenerate without returning arbitrary directions.
 */
export function computeAngleBisector(
  a: Vec2,
  vertex: Vec2,
  c: Vec2,
  variant: AngleBisectorVariant
): LineResult {
  const ax = a[0] - vertex[0];
  const ay = a[1] - vertex[1];
  const cx = c[0] - vertex[0];
  const cy = c[1] - vertex[1];

  const la = Math.hypot(ax, ay);
  const lc = Math.hypot(cx, cy);
  const scale = Math.max(
    la,
    lc,
    Math.abs(vertex[0]),
    Math.abs(vertex[1]),
    1
  );

  if (la <= epsLen(scale) || lc <= epsLen(scale)) {
    return { status: 'degenerate', reason: 'zero_length_arm' };
  }

  const ux = ax / la;
  const uy = ay / la;
  const vx = cx / lc;
  const vy = cy / lc;

  const sx = ux + vx;
  const sy = uy + vy;
  const sNorm = Math.hypot(sx, sy);

  let intX: number;
  let intY: number;

  if (sNorm <= EPS_ANG) {
    // 180-degree straight angle: u = -v, unique internal bisector is perpendicular to u
    intX = -uy;
    intY = ux;
  } else {
    intX = sx / sNorm;
    intY = sy / sNorm;
  }

  if (variant === 'internal') {
    return makeLineFromPointAndDir(vertex, intX, intY);
  }
  // External bisector is strictly perpendicular to the internal bisector
  return makeLineFromPointAndDir(vertex, -intY, intX);
}

/**
 * Orthogonal projection of point P onto infinite supporting line ref1-ref2.
 */
export function computeOrthogonalProjection(
  p: Vec2,
  ref1: Vec2,
  ref2: Vec2
): { status: 'defined'; point: Vec2; t: number } | { status: 'degenerate'; reason: string } {
  const dx = ref2[0] - ref1[0];
  const dy = ref2[1] - ref1[1];
  const scale = Math.max(Math.abs(ref1[0]), Math.abs(ref1[1]), Math.abs(ref2[0]), Math.abs(ref2[1]), 1);
  if (isZeroVector(dx, dy, scale)) {
    return { status: 'degenerate', reason: 'zero_length_vector' };
  }
  const lenSq = dx * dx + dy * dy;
  const t = ((p[0] - ref1[0]) * dx + (p[1] - ref1[1]) * dy) / lenSq;
  return {
    status: 'defined',
    point: [ref1[0] + t * dx, ref1[1] + t * dy],
    t,
  };
}
