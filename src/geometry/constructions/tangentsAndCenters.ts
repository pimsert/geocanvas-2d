import type { TriangleCenterType } from '../model/document';
import { EPS_ANG, distance2D, epsLen } from '../validation/tolerances';
import type { CircleGeometry, Vec2 } from './intersections';

export interface TangentBranch {
  tangentPoint: Vec2;
  lineP1: Vec2;
  lineP2: Vec2;
  stdform: readonly [number, number, number];
}

export interface CircleTangentsResult {
  classification: 'none' | 'one' | 'two' | 'degenerate';
  reason?: string;
  branches: TangentBranch[];
}

function lineStdForm(p1: Vec2, p2: Vec2): readonly [number, number, number] {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const len = Math.hypot(dx, dy) || 1;
  const a = -dy / len;
  const b = dx / len;
  const c = -(a * p1[0] + b * p1[1]);
  return [c, a, b];
}

/**
 * Tangents from point P to circle (O, r).
 * - External point (d > r + tol): two tangent branches (0 = left of O->P, 1 = right of O->P).
 * - On-circle point (|d - r| <= tol): one tangent line using radius normal (never normalizing P-T).
 * - Interior point (d < r - tol): no real tangent line.
 */
export function computeCircleTangents(p: Vec2, cir: CircleGeometry): CircleTangentsResult {
  const scale = Math.max(
    cir.radius,
    Math.abs(cir.center[0]),
    Math.abs(cir.center[1]),
    Math.abs(p[0]),
    Math.abs(p[1]),
    1
  );
  const tol = epsLen(scale) * 10;

  if (!Number.isFinite(cir.radius) || cir.radius <= tol) {
    return { classification: 'degenerate', reason: 'zero_radius', branches: [] };
  }

  const vx = p[0] - cir.center[0];
  const vy = p[1] - cir.center[1];
  const d = Math.hypot(vx, vy);

  if (d < cir.radius - tol) {
    return { classification: 'none', reason: 'point_inside_circle', branches: [] };
  }

  if (d <= tol) {
    return { classification: 'none', reason: 'point_at_center', branches: [] };
  }

  const ux = vx / d;
  const uy = vy / d;
  // Left-hand normal n = (-uy, ux)
  const nx = -uy;
  const ny = ux;

  // On-circle tangency: use radius normal directly (avoiding zero vector P - T)
  if (Math.abs(d - cir.radius) <= tol) {
    const tPt: Vec2 = [cir.center[0] + cir.radius * ux, cir.center[1] + cir.radius * uy];
    const p2: Vec2 = [tPt[0] + nx, tPt[1] + ny];
    return {
      classification: 'one',
      reason: 'point_on_circle',
      branches: [
        {
          tangentPoint: tPt,
          lineP1: tPt,
          lineP2: p2,
          stdform: lineStdForm(tPt, p2),
        },
      ],
    };
  }

  // External point: cos(alpha) = r / d, sin(alpha) = sqrt(1 - (r/d)^2)
  const cosA = cir.radius / d;
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  const t0: Vec2 = [
    cir.center[0] + cir.radius * (cosA * ux + sinA * nx),
    cir.center[1] + cir.radius * (cosA * uy + sinA * ny),
  ];
  const t1: Vec2 = [
    cir.center[0] + cir.radius * (cosA * ux - sinA * nx),
    cir.center[1] + cir.radius * (cosA * uy - sinA * ny),
  ];

  return {
    classification: 'two',
    branches: [
      { tangentPoint: t0, lineP1: p, lineP2: t0, stdform: lineStdForm(p, t0) },
      { tangentPoint: t1, lineP1: p, lineP2: t1, stdform: lineStdForm(p, t1) },
    ],
  };
}

export interface TriangleCenterResult {
  status: 'defined' | 'degenerate';
  reason?: string;
  point?: Vec2;
  radius?: number; // circumradius for circumcenter, inradius for incenter
}

/**
 * Computes classical triangle centers using numerically stable translated local coordinates.
 * - Centroid G = (A + B + C)/3 (remains defined even for collinear vertices)
 * - Circumcenter O: translated local coordinates relative to A (eliminates large-offset cancellation)
 * - Incenter I: positive side-length weights (aA + bB + cC)/(a+b+c)
 * - Orthocenter H: direct intersection of altitudes from A and B (independent of Euler identity 3G-2O!)
 */
export function computeTriangleCenter(
  a: Vec2,
  b: Vec2,
  c: Vec2,
  centerType: TriangleCenterType
): TriangleCenterResult {
  if (centerType === 'centroid') {
    return {
      status: 'defined',
      point: [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3],
    };
  }

  // Translate to A = (0, 0) for numerical stability under large coordinate offsets
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const cx = c[0] - a[0];
  const cy = c[1] - a[1];

  const ab = Math.hypot(bx, by);
  const ac = Math.hypot(cx, cy);
  const bc = distance2D(b[0], b[1], c[0], c[1]);
  const scale = Math.max(ab, ac, bc, 1);

  if (ab <= epsLen(scale) || ac <= epsLen(scale) || bc <= epsLen(scale)) {
    return { status: 'degenerate', reason: 'coincident_points' };
  }

  const cross = bx * cy - by * cx;
  const sinTheta = Math.abs(cross) / (ab * ac);
  if (sinTheta <= EPS_ANG) {
    return { status: 'degenerate', reason: 'collinear_points' };
  }

  if (centerType === 'circumcenter') {
    const d = 2 * cross;
    const b2 = bx * bx + by * by;
    const c2 = cx * cx + cy * cy;
    const ux = (cy * b2 - by * c2) / d;
    const uy = (bx * c2 - cx * b2) / d;
    const ox = a[0] + ux;
    const oy = a[1] + uy;
    return {
      status: 'defined',
      point: [ox, oy],
      radius: Math.hypot(ux, uy),
    };
  }

  if (centerType === 'incenter') {
    // Opposite side lengths: la = |BC|, lb = |CA|, lc = |AB|
    const perim = bc + ac + ab;
    const ix = (bc * a[0] + ac * b[0] + ab * c[0]) / perim;
    const iy = (bc * a[1] + ac * b[1] + ab * c[1]) / perim;
    const area = Math.abs(cross) / 2;
    const inradius = (2 * area) / perim;
    return {
      status: 'defined',
      point: [ix, iy],
      radius: inradius,
    };
  }

  // Orthocenter H: direct intersection of altitude from A (perp to BC) and altitude from B (perp to AC)
  // In local coords where A' = (0,0), B' = (bx,by), C' = (cx,cy):
  // Altitude from A': H' · (C' - B') = 0  => (cx - bx) hx + (cy - by) hy = 0
  // Altitude from B': (H' - B') · C' = 0  => cx * hx + cy * hy = bx*cx + by*cy
  const m11 = cx - bx;
  const m12 = cy - by;
  const m21 = cx;
  const m22 = cy;
  const det = m11 * m22 - m12 * m21; // equals -(bx*cy - by*cx) = -cross
  const rhs2 = bx * cx + by * cy;

  const hx = (-m12 * rhs2) / det;
  const hy = (m11 * rhs2) / det;
  return {
    status: 'defined',
    point: [a[0] + hx, a[1] + hy],
  };
}
