import type { ExprEvalResult } from '../../mathematics/ast';
import { distance2D, epsLen, isZeroVector } from '../validation/tolerances';
import type { Vec2 } from './intersections';

export const GRAPH_BUDGET = {
  MAX_FUNCTION_SAMPLES: 420,
  MAX_PARAMETRIC_SAMPLES: 360,
  MAX_CONIC_SAMPLES: 240,
} as const;

export type PolylineSegment = Vec2[];

/**
 * Viewport-aware function sampler with discontinuity & asymptote segmentation.
 * Breaks segments whenever evaluation fails (domain/div0) or when a steep jump
 * exceeds the vertical viewport jump threshold (preventing false lines across 1/x, tan(x), 1/(x-1)).
 */
export function sampleFunctionSegments(
  evalAt: (x: number) => ExprEvalResult,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  sampleCount = 320
): PolylineSegment[] {
  const n = Math.max(20, Math.min(GRAPH_BUDGET.MAX_FUNCTION_SAMPLES, Math.round(sampleCount)));
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax <= xMin) return [];

  const ySpan = Math.max(1, yMax - yMin);
  const yClipMin = yMin - ySpan * 2;
  const yClipMax = yMax + ySpan * 2;
  const jumpThreshold = ySpan * 1.4;
  const dx = (xMax - xMin) / n;

  const segments: PolylineSegment[] = [];
  let current: PolylineSegment = [];
  let prevX: number | null = null;
  let prevY: number | null = null;

  const flush = () => {
    if (current.length >= 2) {
      segments.push(current);
    }
    current = [];
  };

  for (let i = 0; i <= n; i++) {
    const x = xMin + i * dx;
    const res = evalAt(x);

    if (!res.ok || !Number.isFinite(res.value) || res.value < yClipMin || res.value > yClipMax) {
      flush();
      prevX = null;
      prevY = null;
      continue;
    }

    const y = res.value;
    if (prevX !== null && prevY !== null) {
      const dy = Math.abs(y - prevY);
      // Discontinuity / asymptote check: large vertical jump OR midpoint blows up/reverses dramatically
      if (dy > jumpThreshold) {
        const midRes = evalAt((prevX + x) * 0.5);
        const midOutside =
          !midRes.ok ||
          !Number.isFinite(midRes.value) ||
          Math.abs(midRes.value - prevY) > jumpThreshold ||
          Math.abs(y - midRes.value) > jumpThreshold;
        if (midOutside || (prevY * y < 0 && dy > ySpan * 0.8)) {
          flush();
        }
      }
    }

    current.push([x, y]);
    prevX = x;
    prevY = y;
  }

  flush();
  return segments;
}

/**
 * Samples a parametric curve (x(t), y(t)) over [tMin, tMax] within a bounded sample budget.
 */
export function sampleParametricCurve(
  evalX: (t: number) => ExprEvalResult,
  evalY: (t: number) => ExprEvalResult,
  tMin: number,
  tMax: number,
  sampleCount = 240
): PolylineSegment[] {
  if (!Number.isFinite(tMin) || !Number.isFinite(tMax) || tMax <= tMin) return [];
  const n = Math.max(16, Math.min(GRAPH_BUDGET.MAX_PARAMETRIC_SAMPLES, Math.round(sampleCount)));
  const dt = (tMax - tMin) / n;

  const segments: PolylineSegment[] = [];
  let current: PolylineSegment = [];

  for (let i = 0; i <= n; i++) {
    const t = tMin + i * dt;
    const rx = evalX(t);
    const ry = evalY(t);
    if (!rx.ok || !ry.ok || !Number.isFinite(rx.value) || !Number.isFinite(ry.value)) {
      if (current.length >= 2) segments.push(current);
      current = [];
      continue;
    }
    current.push([rx.value, ry.value]);
  }
  if (current.length >= 2) segments.push(current);
  return segments;
}

/**
 * Focus-directrix parabola: every point P satisfies d(P, F) = d(P, directrix).
 * Degenerate when focus lies on the directrix or directrix has zero length.
 */
export function sampleParabola(
  focus: Vec2,
  dirP1: Vec2,
  dirP2: Vec2,
  extent = 16,
  samples = 160
): { status: 'defined'; vertex: Vec2; p: number; segments: PolylineSegment[] } | { status: 'degenerate'; reason: string } {
  const dx = dirP2[0] - dirP1[0];
  const dy = dirP2[1] - dirP1[1];
  const len = Math.hypot(dx, dy);
  const scale = Math.max(len, Math.abs(focus[0]), Math.abs(focus[1]), 1);
  if (isZeroVector(dx, dy, scale)) {
    return { status: 'degenerate', reason: 'zero_length_directrix' };
  }

  // Unit tangent along directrix (tx, ty) and unit normal toward focus (nx, ny)
  const tx = dx / len;
  const ty = dy / len;
  let nx = -ty;
  let ny = tx;

  // Signed distance from directrix to focus
  let p = (focus[0] - dirP1[0]) * nx + (focus[1] - dirP1[1]) * ny;
  if (Math.abs(p) <= epsLen(scale)) {
    return { status: 'degenerate', reason: 'focus_on_directrix' };
  }
  if (p < 0) {
    p = -p;
    nx = -nx;
    ny = -ny;
  }

  // Vertex is halfway between focus and its projection on directrix
  const vx = focus[0] - 0.5 * p * nx;
  const vy = focus[1] - 0.5 * p * ny;
  const vertex: Vec2 = [vx, vy];

  // In local frame centered at vertex with u along directrix, v along axis toward focus:
  // v = u^2 / (2p)
  const uMax = Math.max(extent, 4 * p);
  const n = Math.min(GRAPH_BUDGET.MAX_CONIC_SAMPLES, Math.max(40, samples));
  const pts: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const u = -uMax + (2 * uMax * i) / n;
    const v = (u * u) / (2 * p);
    pts.push([vx + u * tx + v * nx, vy + u * ty + v * ny]);
  }

  return { status: 'defined', vertex, p, segments: [pts] };
}

/**
 * Two-focus ellipse: every point P satisfies PF1 + PF2 = 2a.
 * Valid iff a > c + tol where c = |F1F2|/2.
 */
export function sampleEllipse(
  f1: Vec2,
  f2: Vec2,
  semiMajorA: number,
  samples = 180
): { status: 'defined'; center: Vec2; a: number; b: number; c: number; segments: PolylineSegment[] } | { status: 'degenerate'; reason: string } {
  const c = distance2D(f1[0], f1[1], f2[0], f2[1]) * 0.5;
  const scale = Math.max(semiMajorA, c, Math.abs(f1[0]), Math.abs(f1[1]), 1);
  if (!Number.isFinite(semiMajorA) || semiMajorA <= c + epsLen(scale) * 10) {
    return { status: 'degenerate', reason: 'invalid_ellipse_parameter' };
  }

  const b = Math.sqrt(Math.max(0, semiMajorA * semiMajorA - c * c));
  const cx = (f1[0] + f2[0]) * 0.5;
  const cy = (f1[1] + f2[1]) * 0.5;

  // Unit major axis (ux, uy); if foci coincide (circle), use (1, 0)
  const ux = c > epsLen(scale) ? (f2[0] - f1[0]) / (2 * c) : 1;
  const uy = c > epsLen(scale) ? (f2[1] - f1[1]) / (2 * c) : 0;
  const vx = -uy;
  const vy = ux;

  const n = Math.min(GRAPH_BUDGET.MAX_CONIC_SAMPLES, Math.max(48, samples));
  const pts: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const theta = (2 * Math.PI * i) / n;
    const ca = semiMajorA * Math.cos(theta);
    const sb = b * Math.sin(theta);
    pts.push([cx + ca * ux + sb * vx, cy + ca * uy + sb * vy]);
  }

  return { status: 'defined', center: [cx, cy], a: semiMajorA, b, c, segments: [pts] };
}

/**
 * Two-focus hyperbola: every point P satisfies |PF1 - PF2| = 2a.
 * Valid iff 0 < a < c - tol where c = |F1F2|/2.
 */
export function sampleHyperbola(
  f1: Vec2,
  f2: Vec2,
  semiMajorA: number,
  tMax = 2.4,
  samplesPerBranch = 100
): { status: 'defined'; center: Vec2; a: number; b: number; c: number; segments: PolylineSegment[] } | { status: 'degenerate'; reason: string } {
  const c = distance2D(f1[0], f1[1], f2[0], f2[1]) * 0.5;
  const scale = Math.max(semiMajorA, c, Math.abs(f1[0]), Math.abs(f1[1]), 1);
  const tol = epsLen(scale) * 10;

  if (!Number.isFinite(semiMajorA) || c <= tol || semiMajorA <= tol || semiMajorA >= c - tol) {
    return { status: 'degenerate', reason: 'invalid_hyperbola_parameter' };
  }

  const b = Math.sqrt(Math.max(0, c * c - semiMajorA * semiMajorA));
  const cx = (f1[0] + f2[0]) * 0.5;
  const cy = (f1[1] + f2[1]) * 0.5;
  const ux = (f2[0] - f1[0]) / (2 * c);
  const uy = (f2[1] - f1[1]) / (2 * c);
  const vx = -uy;
  const vy = ux;

  const n = Math.min(120, Math.max(32, samplesPerBranch));
  const branchPos: Vec2[] = [];
  const branchNeg: Vec2[] = [];

  for (let i = 0; i <= n; i++) {
    const t = -tMax + (2 * tMax * i) / n;
    const ch = semiMajorA * Math.cosh(t);
    const sh = b * Math.sinh(t);
    branchPos.push([cx + ch * ux + sh * vx, cy + ch * uy + sh * vy]);
    branchNeg.push([cx - ch * ux + sh * vx, cy - ch * uy + sh * vy]);
  }

  return {
    status: 'defined',
    center: [cx, cy],
    a: semiMajorA,
    b,
    c,
    segments: [branchPos, branchNeg],
  };
}
