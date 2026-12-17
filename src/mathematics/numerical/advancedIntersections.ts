/**
 * Pure TypeScript Advanced Numerical Curve Intersections (Phase A5K & A5L).
 *
 * - Supports explicit functions, parametric curves, polar curves, general conics,
 *   implicit curves, lines, segments, rays, and circles.
 * - Uses 1D Brent for explicit-vs-explicit / explicit-vs-line, and segment-candidate +
 *   2D safeguarded damped Newton / Gauss-Newton for general implicit / conic / mixed systems.
 * - Independently verifies every accepted intersection against BOTH original equations.
 * - Detects coincident/overlapping curves and never fabricates isolated points for them.
 * - Returns deterministically sorted points (x then y) for stable branch-slot indexing.
 */

import type { BoundingBox } from '../../geometry/model/document';
import type { Vec2 } from '../../geometry/evaluation/evaluator';
import type { PolylineSegment } from '../../geometry/constructions/functionsAndConics';
import { NUMERICAL_LIMITS, type NumericalStatus } from './numericalTypes';
import type { ScalarFn } from './numericalIntegration';
import { gradient2D } from './numericalDifferentiation';
import { findRoots1D } from './rootFinding';

export interface NumericalIntersectionPoint {
  x: number;
  y: number;
  residual1: number;
  residual2: number;
  isTangential: boolean;
}

export interface AdvancedIntersectionResult {
  points: NumericalIntersectionPoint[];
  status: NumericalStatus;
  coincidentSuspected: boolean;
  evaluations: number;
  warnings: string[];
}

export interface ImplicitCurveHandle {
  /** Signed implicit residual F(x, y) = 0 */
  F: (x: number, y: number) => number | null;
  /** Sampled contour/curve polylines inside the search domain for candidate generation */
  segments: readonly PolylineSegment[];
}

function segmentIntersection2D(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): Vec2 | null {
  const dx1 = a2[0] - a1[0];
  const dy1 = a2[1] - a1[1];
  const dx2 = b2[0] - b1[0];
  const dy2 = b2[1] - b1[1];
  const denom = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denom) < 1e-12) return null;
  const rx = b1[0] - a1[0];
  const ry = b1[1] - a1[1];
  const t = (rx * dy2 - ry * dx2) / denom;
  const u = (rx * dy1 - ry * dx1) / denom;
  if (t >= -0.05 && t <= 1.05 && u >= -0.05 && u <= 1.05) {
    return [a1[0] + t * dx1, a1[1] + t * dy1];
  }
  return null;
}

/**
 * Intersect two explicit Cartesian functions y = f(x) and y = g(x) on [xMin, xMax].
 */
export function intersectExplicitFunctions(
  f: ScalarFn,
  g: ScalarFn,
  xMin: number,
  xMax: number
): AdvancedIntersectionResult {
  const warnings: string[] = [];
  const diff: ScalarFn = (x) => {
    const y1 = f(x);
    const y2 = g(x);
    if (y1 === null || y2 === null || !Number.isFinite(y1) || !Number.isFinite(y2)) return null;
    return y1 - y2;
  };

  // Coincident check: probe 20 interior points
  let probeValid = 0;
  let probeZero = 0;
  for (let i = 1; i <= 20; i++) {
    const x = xMin + ((xMax - xMin) * i) / 21;
    const d = diff(x);
    if (d !== null) {
      probeValid++;
      if (Math.abs(d) <= 1e-7) probeZero++;
    }
  }
  if (probeValid >= 12 && probeZero === probeValid) {
    return {
      points: [],
      status: 'uncertain',
      coincidentSuspected: true,
      evaluations: 20,
      warnings: ['Curves appear coincident across the search interval; isolated intersection points are not well-defined.'],
    };
  }

  const rootRes = findRoots1D(diff, xMin, xMax, {
    scanSteps: 200,
    tol: 1e-9,
    residualTol: 1e-6,
    maxRoots: NUMERICAL_LIMITS.MAX_INTERSECTIONS,
  });

  const points: NumericalIntersectionPoint[] = [];
  for (const r of rootRes.roots) {
    const y1 = f(r.x);
    const y2 = g(r.x);
    if (y1 === null || y2 === null || !Number.isFinite(y1) || !Number.isFinite(y2)) continue;
    const y = 0.5 * (y1 + y2);
    points.push({
      x: r.x,
      y,
      residual1: Math.abs(y - y1),
      residual2: Math.abs(y - y2),
      isTangential: r.kind === 'tangential',
    });
  }

  if (points.length === 0 && rootRes.status === 'converged') {
    warnings.push('No intersection detected within the finite search domain (does not symbolically prove global disjointness).');
  }

  return {
    points,
    status: rootRes.status,
    coincidentSuspected: false,
    evaluations: rootRes.evaluations + 20,
    warnings: [...warnings, ...rootRes.warnings],
  };
}

/**
 * Intersect any two curves represented by residual equations F1(x,y)=0 and F2(x,y)=0
 * together with their sampled polylines inside `bbox`.
 */
export function intersectImplicitSystems(
  c1: ImplicitCurveHandle,
  c2: ImplicitCurveHandle,
  bbox: BoundingBox,
  options: { residualTol?: number; dedupTol?: number } = {}
): AdvancedIntersectionResult {
  const warnings: string[] = [];
  const residualTol = options.residualTol ?? 1e-5;
  const dedupTol = options.dedupTol ?? 1e-3;
  const [xMinRaw, yMaxRaw, xMaxRaw, yMinRaw] = bbox;
  const xMin = Math.min(xMinRaw, xMaxRaw);
  const xMax = Math.max(xMinRaw, xMaxRaw);
  const yMin = Math.min(yMinRaw, yMaxRaw);
  const yMax = Math.max(yMinRaw, yMaxRaw);

  let evaluations = 0;

  // Flatten edges with bounding boxes for fast spatial culling
  interface EdgeBox {
    p1: Vec2;
    p2: Vec2;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  }
  const toEdges = (segs: readonly PolylineSegment[], cap: number): EdgeBox[] => {
    const out: EdgeBox[] = [];
    for (const seg of segs) {
      for (let i = 0; i < seg.length - 1 && out.length < cap; i++) {
        const p1 = seg[i]!;
        const p2 = seg[i + 1]!;
        out.push({
          p1,
          p2,
          minX: Math.min(p1[0], p2[0]),
          maxX: Math.max(p1[0], p2[0]),
          minY: Math.min(p1[1], p2[1]),
          maxY: Math.max(p1[1], p2[1]),
        });
      }
    }
    return out;
  };

  const edges1 = toEdges(c1.segments, 1200);
  const edges2 = toEdges(c2.segments, 1200);

  // Coincident curve check: sample up to 24 vertices from c1 and test residual on c2
  if (edges1.length >= 8) {
    const stride = Math.max(1, Math.floor(edges1.length / 20));
    let tested = 0;
    let onBoth = 0;
    for (let i = 0; i < edges1.length && tested < 20; i += stride) {
      const [px, py] = edges1[i]!.p1;
      const r2 = c2.F(px, py);
      evaluations++;
      if (r2 !== null && Number.isFinite(r2)) {
        tested++;
        if (Math.abs(r2) <= 1e-4) onBoth++;
      }
    }
    if (tested >= 12 && onBoth >= tested - 1) {
      return {
        points: [],
        status: 'uncertain',
        coincidentSuspected: true,
        evaluations,
        warnings: ['Curves appear coincident or overlapping; refusing to fabricate isolated intersection points.'],
      };
    }
  }

  // Stage 1: Collect candidate seeds from polyline crossings AND near-tangency vertices
  const seeds: Vec2[] = [];
  const nearTol = Math.max(xMax - xMin, yMax - yMin) * 0.025;
  for (const e1 of edges1) {
    for (const e2 of edges2) {
      if (
        e1.maxX + nearTol < e2.minX ||
        e2.maxX + nearTol < e1.minX ||
        e1.maxY + nearTol < e2.minY ||
        e2.maxY + nearTol < e1.minY
      ) {
        continue;
      }
      const hit = segmentIntersection2D(e1.p1, e1.p2, e2.p1, e2.p2);
      if (hit) {
        seeds.push(hit);
      } else {
        // Near-tangency seed: midpoint when two segments pass very close
        const mx1 = 0.5 * (e1.p1[0] + e1.p2[0]);
        const my1 = 0.5 * (e1.p1[1] + e1.p2[1]);
        const mx2 = 0.5 * (e2.p1[0] + e2.p2[0]);
        const my2 = 0.5 * (e2.p1[1] + e2.p2[1]);
        if (Math.hypot(mx1 - mx2, my1 - my2) < nearTol) {
          seeds.push([0.5 * (mx1 + mx2), 0.5 * (my1 + my2)]);
        }
      }
      if (seeds.length >= 160) break;
    }
    if (seeds.length >= 160) break;
  }

  // Stage 2: 2D Safeguarded Damped Newton / Levenberg-Marquardt refinement on each seed
  const refined: NumericalIntersectionPoint[] = [];
  const seenSeed = (pt: Vec2) =>
    refined.some((p) => Math.hypot(p.x - pt[0], p.y - pt[1]) < dedupTol * 0.5);

  for (const seed of seeds) {
    if (seenSeed(seed)) continue;
    let x = seed[0];
    let y = seed[1];
    let isTangential = false;

    for (let iter = 0; iter < NUMERICAL_LIMITS.MAX_NEWTON_ITERS; iter++) {
      const f1 = c1.F(x, y);
      const f2 = c2.F(x, y);
      evaluations += 2;
      if (f1 === null || f2 === null || !Number.isFinite(f1) || !Number.isFinite(f2)) break;
      const errSq = f1 * f1 + f2 * f2;
      if (Math.max(Math.abs(f1), Math.abs(f2)) <= 1e-10) break;

      const g1 = gradient2D(c1.F, x, y);
      const g2 = gradient2D(c2.F, x, y);
      evaluations += g1.evaluations + g2.evaluations;
      if (g1.fx === null || g1.fy === null || g2.fx === null || g2.fy === null) break;

      const j11 = g1.fx;
      const j12 = g1.fy;
      const j21 = g2.fx;
      const j22 = g2.fy;
      const det = j11 * j22 - j12 * j21;
      const jScale = Math.hypot(j11, j12, j21, j22);
      if (jScale < 1e-12) break;

      let stepX: number;
      let stepY: number;
      if (Math.abs(det) > 1e-8 * jScale * jScale) {
        // Exact 2x2 Newton step
        stepX = -(j22 * f1 - j12 * f2) / det;
        stepY = -(-j21 * f1 + j11 * f2) / det;
      } else {
        // Tangency / near-rank-deficient Jacobian -> damped Gauss-Newton (Levenberg-Marquardt)
        isTangential = true;
        const lambda = 1e-4 * jScale * jScale;
        const a11 = j11 * j11 + j21 * j21 + lambda;
        const a12 = j11 * j12 + j21 * j22;
        const a22 = j12 * j12 + j22 * j22 + lambda;
        const b1 = -(j11 * f1 + j21 * f2);
        const b2 = -(j12 * f1 + j22 * f2);
        const adet = a11 * a22 - a12 * a12;
        if (Math.abs(adet) < 1e-18) break;
        stepX = (a22 * b1 - a12 * b2) / adet;
        stepY = (-a12 * b1 + a11 * b2) / adet;
      }

      // Clamp maximum step size and backtrack if residual grows
      const stepLen = Math.hypot(stepX, stepY);
      const maxStep = Math.max(0.5, 0.1 * Math.max(xMax - xMin, yMax - yMin));
      if (stepLen > maxStep) {
        stepX = (stepX / stepLen) * maxStep;
        stepY = (stepY / stepLen) * maxStep;
      }

      let alpha = 1;
      let accepted = false;
      for (let bt = 0; bt < 6; bt++) {
        const nx = x + alpha * stepX;
        const ny = y + alpha * stepY;
        const nf1 = c1.F(nx, ny);
        const nf2 = c2.F(nx, ny);
        evaluations += 2;
        if (nf1 !== null && nf2 !== null && nf1 * nf1 + nf2 * nf2 < errSq) {
          x = nx;
          y = ny;
          accepted = true;
          break;
        }
        alpha *= 0.5;
      }
      if (!accepted || alpha * stepLen < 1e-11) break;
    }

    // Stage 3: Independent residual validation against BOTH original equations + domain check
    const r1 = c1.F(x, y);
    const r2 = c2.F(x, y);
    evaluations += 2;
    if (
      r1 !== null &&
      r2 !== null &&
      Number.isFinite(r1) &&
      Number.isFinite(r2) &&
      Math.abs(r1) <= residualTol &&
      Math.abs(r2) <= residualTol &&
      x >= xMin - 1e-4 &&
      x <= xMax + 1e-4 &&
      y >= yMin - 1e-4 &&
      y <= yMax + 1e-4
    ) {
      refined.push({
        x,
        y,
        residual1: Math.abs(r1),
        residual2: Math.abs(r2),
        isTangential,
      });
    }
  }

  // Stage 4: Deterministic sort & deduplication
  refined.sort((a, b) => (Math.abs(a.x - b.x) > dedupTol ? a.x - b.x : a.y - b.y));
  const unique: NumericalIntersectionPoint[] = [];
  for (const pt of refined) {
    const dupIdx = unique.findIndex((u) => Math.hypot(u.x - pt.x, u.y - pt.y) <= dedupTol);
    if (dupIdx >= 0) {
      const existing = unique[dupIdx]!;
      if (pt.residual1 + pt.residual2 < existing.residual1 + existing.residual2) {
        unique[dupIdx] = pt;
      }
    } else if (unique.length < NUMERICAL_LIMITS.MAX_INTERSECTIONS) {
      unique.push(pt);
    }
  }

  if (unique.length === 0) {
    warnings.push('No intersection detected within the finite search domain (does not symbolically prove global disjointness).');
  }

  return {
    points: unique,
    status: 'converged',
    coincidentSuspected: false,
    evaluations,
    warnings,
  };
}
