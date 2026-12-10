import { EPS_ABS, EPS_ANG, distance2D, epsLen, isZeroVector } from '../validation/tolerances';

export type Vec2 = readonly [number, number];

export type LinearDomain = 'line' | 'segment' | 'ray' | 'vector';

export interface LinearGeometry {
  p1: Vec2;
  p2: Vec2;
  domain: LinearDomain;
}

export interface CircleGeometry {
  center: Vec2;
  radius: number;
}

export type IntersectionClassification =
  | 'none'
  | 'one'
  | 'two'
  | 'infinite'
  | 'degenerate'
  | 'invalid_parent';

export interface IntersectionResult {
  classification: IntersectionClassification;
  reason?: string;
  points: Vec2[];
  /**
   * Fixed-slot branch assignments computed BEFORE finite-domain filtering.
   * Ensures a root leaving a segment/ray domain never causes the remaining root
   * to change branch identity (Subphase 4A A2 hardening).
   */
  branches?: readonly [Vec2 | null, Vec2 | null];
}

function isInLinearDomain(t: number, domain: LinearDomain, len: number): boolean {
  const tolT = epsLen(len) / Math.max(len, EPS_ABS);
  if (domain === 'line') return true;
  if (domain === 'ray') return t >= -tolT;
  return t >= -tolT && t <= 1 + tolT;
}

/**
 * Domain-aware intersection of two linear objects (line, segment, ray, vector).
 * Never silently extends finite segments or rays.
 */
export function intersectLinearLinear(
  l1: LinearGeometry,
  l2: LinearGeometry
): IntersectionResult {
  const d1x = l1.p2[0] - l1.p1[0];
  const d1y = l1.p2[1] - l1.p1[1];
  const d2x = l2.p2[0] - l2.p1[0];
  const d2y = l2.p2[1] - l2.p1[1];

  const len1 = Math.hypot(d1x, d1y);
  const len2 = Math.hypot(d2x, d2y);
  const scale = Math.max(
    len1,
    len2,
    Math.abs(l1.p1[0]),
    Math.abs(l1.p1[1]),
    Math.abs(l2.p1[0]),
    Math.abs(l2.p1[1]),
    1
  );

  if (isZeroVector(d1x, d1y, scale) || isZeroVector(d2x, d2y, scale)) {
    return { classification: 'degenerate', reason: 'zero_length_vector', points: [] };
  }

  const cross = d1x * d2y - d1y * d2x;
  const sinTheta = Math.abs(cross) / (len1 * len2);
  const rx = l2.p1[0] - l1.p1[0];
  const ry = l2.p1[1] - l1.p1[1];

  if (sinTheta <= EPS_ANG) {
    // Check if collinear (coincident supporting lines)
    const distPerp = Math.abs(rx * d1y - ry * d1x) / len1;
    if (distPerp <= epsLen(scale)) {
      return { classification: 'infinite', reason: 'coincident_lines', points: [] };
    }
    return { classification: 'none', reason: 'parallel_lines', points: [] };
  }

  const t1 = (rx * d2y - ry * d2x) / cross;
  const t2 = (rx * d1y - ry * d1x) / cross;

  if (!isInLinearDomain(t1, l1.domain, len1) || !isInLinearDomain(t2, l2.domain, len2)) {
    return { classification: 'none', reason: 'outside_finite_domain', points: [] };
  }

  const ix = l1.p1[0] + t1 * d1x;
  const iy = l1.p1[1] + t1 * d1y;
  if (!Number.isFinite(ix) || !Number.isFinite(iy)) {
    return { classification: 'degenerate', reason: 'non_finite', points: [] };
  }

  return { classification: 'one', points: [[ix, iy]] };
}

/**
 * Domain-aware intersection of a linear object and a circle.
 * Deterministic branch ordering: sorted by increasing scalar parameter t along oriented P1 -> P2.
 */
export function intersectLinearCircle(
  lin: LinearGeometry,
  cir: CircleGeometry
): IntersectionResult {
  const dx = lin.p2[0] - lin.p1[0];
  const dy = lin.p2[1] - lin.p1[1];
  const len = Math.hypot(dx, dy);
  const scale = Math.max(len, cir.radius, Math.abs(cir.center[0]), Math.abs(cir.center[1]), 1);

  if (isZeroVector(dx, dy, scale) || !Number.isFinite(cir.radius) || cir.radius <= epsLen(scale)) {
    return { classification: 'degenerate', reason: 'degenerate_input', points: [] };
  }

  // Translate to circle center for numerical stability under large coordinate offsets
  const fx = lin.p1[0] - cir.center[0];
  const fy = lin.p1[1] - cir.center[1];

  // Normalize direction u = (dx, dy) / len so parameter s is signed Euclidean distance from P1
  const ux = dx / len;
  const uy = dy / len;

  const bHalf = fx * ux + fy * uy;
  const c = fx * fx + fy * fy - cir.radius * cir.radius;
  const disc = bHalf * bHalf - c;

  // Scale-aware tangency tolerance for discriminant (units: length^2)
  const epsDisc = epsLen(cir.radius) * Math.max(cir.radius, 1) * 10;

  if (disc < -epsDisc) {
    return { classification: 'none', reason: 'no_intersection', points: [] };
  }

  if (Math.abs(disc) <= epsDisc) {
    const s = -bHalf;
    const t = s / len;
    if (!isInLinearDomain(t, lin.domain, len)) {
      return {
        classification: 'none',
        reason: 'outside_finite_domain',
        points: [],
        branches: [null, null],
      };
    }
    const tp: Vec2 = [lin.p1[0] + s * ux, lin.p1[1] + s * uy];
    return {
      classification: 'one',
      reason: 'tangency',
      points: [tp],
      branches: [tp, tp],
    };
  }

  const sqrtDisc = Math.sqrt(Math.max(0, disc));
  // Deterministic ordering BEFORE domain filtering: s1 < s2 along oriented P1 -> P2
  const s1 = -bHalf - sqrtDisc;
  const s2 = -bHalf + sqrtDisc;
  const t1 = s1 / len;
  const t2 = s2 / len;

  const b0: Vec2 | null = isInLinearDomain(t1, lin.domain, len)
    ? [lin.p1[0] + s1 * ux, lin.p1[1] + s1 * uy]
    : null;
  const b1: Vec2 | null = isInLinearDomain(t2, lin.domain, len)
    ? [lin.p1[0] + s2 * ux, lin.p1[1] + s2 * uy]
    : null;

  const valid: Vec2[] = [];
  if (b0) valid.push(b0);
  if (b1) valid.push(b1);

  if (valid.length === 0) {
    return {
      classification: 'none',
      reason: 'outside_finite_domain',
      points: [],
      branches: [null, null],
    };
  }
  if (valid.length === 1) {
    return { classification: 'one', points: valid, branches: [b0, b1] };
  }
  return { classification: 'two', points: valid, branches: [b0, b1] };
}

/**
 * Intersection of two circles with deterministic branch ordering:
 * Relative to oriented center vector u = (C2 - C1)/d and left normal n = (-u_y, u_x):
 *   branch 0 = M + h * n (left side of C1 -> C2)
 *   branch 1 = M - h * n (right side of C1 -> C2)
 */
export function intersectCircleCircle(
  c1: CircleGeometry,
  c2: CircleGeometry
): IntersectionResult {
  const maxR = Math.max(c1.radius, c2.radius, 1);
  const scale = Math.max(
    maxR,
    Math.abs(c1.center[0]),
    Math.abs(c1.center[1]),
    Math.abs(c2.center[0]),
    Math.abs(c2.center[1])
  );
  const tol = epsLen(scale);

  if (
    !Number.isFinite(c1.radius) ||
    !Number.isFinite(c2.radius) ||
    c1.radius <= tol ||
    c2.radius <= tol
  ) {
    return { classification: 'degenerate', reason: 'zero_radius', points: [] };
  }

  const dx = c2.center[0] - c1.center[0];
  const dy = c2.center[1] - c1.center[1];
  const d = Math.hypot(dx, dy);
  const rSum = c1.radius + c2.radius;
  const rDiff = Math.abs(c1.radius - c2.radius);
  const rTol = epsLen(rSum) * 10;

  if (d <= rTol) {
    if (rDiff <= rTol) {
      return { classification: 'infinite', reason: 'coincident_circles', points: [] };
    }
    return { classification: 'none', reason: 'concentric_circles', points: [] };
  }

  if (d > rSum + rTol) {
    return { classification: 'none', reason: 'disjoint_circles', points: [] };
  }

  if (d < rDiff - rTol) {
    return { classification: 'none', reason: 'nested_circles', points: [] };
  }

  const ux = dx / d;
  const uy = dy / d;
  const a = (c1.radius * c1.radius - c2.radius * c2.radius + d * d) / (2 * d);
  const hSq = c1.radius * c1.radius - a * a;
  const mx = c1.center[0] + a * ux;
  const my = c1.center[1] + a * uy;

  const epsHSq = rTol * Math.max(rSum, 1);
  if (Math.abs(d - rSum) <= rTol || Math.abs(d - rDiff) <= rTol || hSq <= epsHSq) {
    if (hSq < -epsHSq) {
      return { classification: 'none', reason: 'no_intersection', points: [] };
    }
    const reason = Math.abs(d - rSum) <= rTol ? 'external_tangency' : 'internal_tangency';
    return { classification: 'one', reason, points: [[mx, my]] };
  }

  const h = Math.sqrt(Math.max(0, hSq));
  // Left-hand normal n = (-uy, ux)
  const p0: Vec2 = [mx - h * uy, my + h * ux];
  const p1: Vec2 = [mx + h * uy, my - h * ux];

  if (distance2D(p0[0], p0[1], p1[0], p1[1]) <= rTol) {
    return { classification: 'one', reason: 'tangency', points: [[mx, my]] };
  }
  return { classification: 'two', points: [p0, p1] };
}
