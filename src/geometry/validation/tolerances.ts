/**
 * Scale-aware numerical tolerance policy (see docs/GEOMETRY_MODEL.md).
 * IEEE-754 double precision (float64) predicates — does not claim exact arithmetic.
 */

export const EPS_ABS = 1e-12;
export const EPS_REL = 1e-9;
export const EPS_ANG = 1e-8; // radians (~5.7e-7 degrees)
export const HIT_PX_DESKTOP = 10;
export const HIT_PX_TOUCH = 18;

export function epsLen(characteristicLength: number): number {
  return Math.max(EPS_ABS, EPS_REL * Math.max(Math.abs(characteristicLength), 1));
}

export function approxEqual(a: number, b: number, rel = EPS_REL, abs = EPS_ABS): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= Math.max(abs, rel * Math.max(Math.abs(a), Math.abs(b), 1));
}

export function distance2D(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function isZeroVector(vx: number, vy: number, scale = 1): boolean {
  return Math.hypot(vx, vy) <= epsLen(scale);
}

export function normalizedDot(ux: number, uy: number, vx: number, vy: number): number | null {
  const lu = Math.hypot(ux, uy);
  const lv = Math.hypot(vx, vy);
  const scale = Math.max(lu, lv, 1);
  if (lu <= epsLen(scale) || lv <= epsLen(scale)) return null;
  return (ux * vx + uy * vy) / (lu * lv);
}

export function normalizedCross(ux: number, uy: number, vx: number, vy: number): number | null {
  const lu = Math.hypot(ux, uy);
  const lv = Math.hypot(vx, vy);
  const scale = Math.max(lu, lv, 1);
  if (lu <= epsLen(scale) || lv <= epsLen(scale)) return null;
  return (ux * vy - uy * vx) / (lu * lv);
}

export type PredicateResult<T> =
  | ({ status: 'defined' } & T)
  | { status: 'degenerate'; reason: string };

/**
 * Independent analytical circumcenter formula for mathematical verification.
 */
export function computeCircumcenter(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): PredicateResult<{ x: number; y: number; radius: number }> {
  const ab = distance2D(ax, ay, bx, by);
  const ac = distance2D(ax, ay, cx, cy);
  const bc = distance2D(bx, by, cx, cy);
  const scale = Math.max(ab, ac, bc, 1);

  if (ab <= epsLen(scale) || ac <= epsLen(scale) || bc <= epsLen(scale)) {
    return { status: 'degenerate', reason: 'coincident_points' };
  }

  const sinTheta = normalizedCross(bx - ax, by - ay, cx - ax, cy - ay);
  if (sinTheta === null || Math.abs(sinTheta) <= EPS_ANG) {
    return { status: 'degenerate', reason: 'collinear_points' };
  }

  const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d = 2 * cross;
  const a2 = ax * ax + ay * ay;
  const b2 = bx * bx + by * by;
  const c2 = cx * cx + cy * cy;
  const x = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d;
  const y = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { status: 'degenerate', reason: 'non_finite_result' };
  }

  return { status: 'defined', x, y, radius: distance2D(x, y, ax, ay) };
}

/**
 * Independent analytical orthogonal projection of A onto line BC.
 */
export function computeProjectionOnLine(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): PredicateResult<{ x: number; y: number; t: number }> {
  const bcx = cx - bx;
  const bcy = cy - by;
  const scale = Math.max(Math.abs(bx), Math.abs(by), Math.abs(cx), Math.abs(cy), 1);
  if (isZeroVector(bcx, bcy, scale)) {
    return { status: 'degenerate', reason: 'zero_length_vector' };
  }
  const lenSq = bcx * bcx + bcy * bcy;
  const t = ((ax - bx) * bcx + (ay - by) * bcy) / lenSq;
  return { status: 'defined', x: bx + t * bcx, y: by + t * bcy, t };
}

export function pointToLineDistance(
  px: number,
  py: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): number | null {
  const bcx = cx - bx;
  const bcy = cy - by;
  const len = Math.hypot(bcx, bcy);
  const scale = Math.max(Math.abs(bx), Math.abs(by), Math.abs(cx), Math.abs(cy), 1);
  if (len <= epsLen(scale)) return null;
  return Math.abs((px - bx) * bcy - (py - by) * bcx) / len;
}
