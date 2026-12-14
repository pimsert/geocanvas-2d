/**
 * Pure TypeScript Numerical Measurements (Phase A5D, A5E, A5F, A5G):
 * - Cartesian Signed Integral, Geometric Area, and Area Between Curves
 * - Polar Swept Area with Repeated-Traversal Disclosure
 * - Measurement-Quality Inequality Region Area via Adaptive Boundary-Cell Subdivision
 * - Arc Length for Cartesian, Parametric, Polar, and Implicit Curves
 */

import type { BoundingBox, RegionCombineMode } from '../../geometry/model/document';
import type { Vec2 } from '../../geometry/evaluation/evaluator';
import type { PolylineSegment } from '../../geometry/constructions/functionsAndConics';
import type { EvalEnvironment } from '../expressionEngine';
import {
  evaluateConstraintField,
  parseInequalityString,
  type NormalizedInequality,
} from '../inequalityExpression';
import {
  NUMERICAL_LIMITS,
  clampSubdivisions,
  clampTolerance,
  type NumericalStatus,
  type QuadratureMethod,
} from './numericalTypes';
import { integrate1D, type ScalarFn } from './numericalIntegration';
import { differentiate1D } from './numericalDifferentiation';
import { findRoots1D } from './rootFinding';

export interface CartesianAreaResult {
  value: number | null;
  mode: 'signed_integral' | 'geometric_area' | 'area_between';
  method: QuadratureMethod;
  status: NumericalStatus;
  interval: readonly [number, number];
  evaluations: number;
  subdivisionsUsed: number;
  estimatedError: number | null;
  crossingRoots: number[];
  shadedPolygons: Array<Array<Vec2>>;
  vizPolygons?: Array<Array<Vec2>>;
  warnings: string[];
}

export interface PolarAreaResult {
  value: number | null;
  status: NumericalStatus;
  method: QuadratureMethod;
  intervalRad: readonly [number, number];
  evaluations: number;
  estimatedError: number | null;
  repeatedTraversalSuspected: boolean;
  shadedPolygons: Array<Array<Vec2>>;
  warnings: string[];
}

export interface RegionAreaMeasurementResult {
  value: number | null;
  status: NumericalStatus;
  method: 'adaptive_boundary_subdivision';
  domain: BoundingBox;
  baseGrid: number;
  maxSubdivisionDepth: number;
  evaluations: number;
  coarseArea: number | null;
  empiricalConvergenceDiff: number | null;
  touchesDomainBoundary: boolean;
  warnings: string[];
}

export interface ArcLengthResult {
  value: number | null;
  curveKind: 'cartesian' | 'parametric' | 'polar' | 'implicit_polyline';
  status: NumericalStatus;
  interval: readonly [number, number] | null;
  evaluations: number;
  estimatedError: number | null;
  warnings: string[];
}

/**
 * Measure Cartesian signed integral, geometric area against x-axis, or area between f(x) and g(x).
 * For geometric/between modes, automatically splits at detected crossings so |f - g| is smooth on each subinterval.
 */
export function measureCartesianArea(params: {
  f: ScalarFn;
  g?: ScalarFn;
  a: number;
  b: number;
  mode: 'signed_integral' | 'geometric_area' | 'area_between';
  method?: QuadratureMethod;
  subdivisions?: number;
  absTol?: number;
  relTol?: number;
  buildVizPolygons?: boolean;
}): CartesianAreaResult {
  const { f, g, a, b, mode } = params;
  const method: QuadratureMethod = params.method ?? 'adaptive_simpson';
  const diffFn: ScalarFn = g
    ? (x) => {
        const y1 = f(x);
        const y2 = g(x);
        return y1 !== null && y2 !== null && Number.isFinite(y1) && Number.isFinite(y2)
          ? y1 - y2
          : null;
      }
    : f;

  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return {
      value: null,
      mode,
      method,
      status: 'invalid_domain',
      interval: [a, b],
      evaluations: 0,
      subdivisionsUsed: 0,
      estimatedError: null,
      crossingRoots: [],
      shadedPolygons: [],
      warnings: ['Integration bounds must be finite numbers.'],
    };
  }

  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const warnings: string[] = [];
  let crossingRoots: number[] = [];
  let totalEvals = 0;

  if (mode === 'signed_integral') {
    const res = integrate1D(diffFn, a, b, {
      method,
      subdivisions: params.subdivisions,
      absTol: params.absTol,
      relTol: params.relTol,
      buildVizPolygons: params.buildVizPolygons,
    });
    const shadedPolygons = buildCartesianShading(f, g, lo, hi, 64);
    return {
      value: res.value,
      mode,
      method,
      status: res.status,
      interval: [a, b],
      evaluations: res.evaluations,
      subdivisionsUsed: res.subdivisionsUsed,
      estimatedError: res.estimatedError,
      crossingRoots: [],
      shadedPolygons,
      vizPolygons: res.vizPolygons?.map((p) => p.map(([x, y]) => [x, y] as Vec2)),
      warnings: res.warnings,
    };
  }

  // Geometric area / Area between curves: split at interior crossings so |f - g| has no kinks inside subintervals
  if (hi > lo) {
    const rootRes = findRoots1D(diffFn, lo, hi, { scanSteps: 120, tol: 1e-8 });
    totalEvals += rootRes.evaluations;
    crossingRoots = rootRes.roots
      .map((r) => r.x)
      .filter((r) => r > lo + 1e-7 && r < hi - 1e-7);
    if (crossingRoots.length > 0) {
      warnings.push(
        `Detected ${crossingRoots.length} crossing point(s) in [${lo.toFixed(3)}, ${hi.toFixed(3)}]; split integral to compute unsigned geometric area.`
      );
    }
  }

  const knots = [lo, ...crossingRoots, hi];
  let totalVal = 0;
  let totalErr = 0;
  let totalSubs = 0;
  let worstStatus: NumericalStatus = 'converged';
  const absFn: ScalarFn = (x) => {
    const d = diffFn(x);
    return d === null ? null : Math.abs(d);
  };

  for (let i = 0; i < knots.length - 1; i++) {
    const k0 = knots[i]!;
    const k1 = knots[i + 1]!;
    if (k1 - k0 <= 1e-12) continue;
    const subRes = integrate1D(absFn, k0, k1, {
      method,
      subdivisions: params.subdivisions
        ? Math.max(4, Math.round((params.subdivisions * (k1 - k0)) / Math.max(1e-9, hi - lo)))
        : undefined,
      absTol: params.absTol ? params.absTol / Math.max(1, knots.length - 1) : undefined,
      relTol: params.relTol,
    });
    totalEvals += subRes.evaluations;
    totalSubs += subRes.subdivisionsUsed;
    if (subRes.value === null) {
      return {
        value: null,
        mode,
        method,
        status: subRes.status,
        interval: [a, b],
        evaluations: totalEvals,
        subdivisionsUsed: totalSubs,
        estimatedError: null,
        crossingRoots,
        shadedPolygons: [],
        warnings: [...warnings, ...subRes.warnings],
      };
    }
    totalVal += subRes.value;
    if (subRes.estimatedError !== null) totalErr += subRes.estimatedError;
    if (subRes.status !== 'converged') worstStatus = subRes.status;
    warnings.push(...subRes.warnings);
  }

  const shadedPolygons = buildCartesianShading(f, g, lo, hi, 72);
  let vizPolygons: Array<Array<Vec2>> | undefined;
  if (params.buildVizPolygons && method !== 'adaptive_simpson') {
    const vizRes = integrate1D(absFn, lo, hi, {
      method,
      subdivisions: params.subdivisions,
      buildVizPolygons: true,
    });
    vizPolygons = vizRes.vizPolygons?.map((p) => p.map(([x, y]) => [x, y] as Vec2));
  }

  return {
    value: totalVal,
    mode,
    method,
    status: worstStatus,
    interval: [a, b],
    evaluations: totalEvals,
    subdivisionsUsed: totalSubs,
    estimatedError: totalErr,
    crossingRoots,
    shadedPolygons,
    vizPolygons,
    warnings,
  };
}

function buildCartesianShading(
  f: ScalarFn,
  g: ScalarFn | undefined,
  lo: number,
  hi: number,
  steps: number
): Array<Array<Vec2>> {
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) return [];
  const polys: Array<Array<Vec2>> = [];
  const h = (hi - lo) / steps;
  for (let i = 0; i < steps; i++) {
    const x0 = lo + i * h;
    const x1 = x0 + h;
    const f0 = f(x0);
    const f1 = f(x1);
    const g0 = g ? g(x0) : 0;
    const g1 = g ? g(x1) : 0;
    if (f0 === null || f1 === null || g0 === null || g1 === null) continue;
    if (!Number.isFinite(f0) || !Number.isFinite(f1) || !Number.isFinite(g0) || !Number.isFinite(g1)) continue;
    polys.push([
      [x0, g0],
      [x1, g1],
      [x1, f1],
      [x0, f0],
    ]);
  }
  return polys;
}

/**
 * Measure polar swept area A = 1/2 * integral_{alpha}^{beta} r(theta)^2 dtheta (in radians).
 * Explicitly detects and warns on repeated traversal (|beta - alpha| > 2*pi or retracing curves).
 */
export function measurePolarArea(params: {
  rFn: ScalarFn;
  variant: 'explicit' | 'r_squared';
  alphaRad: number;
  betaRad: number;
  method?: QuadratureMethod;
  subdivisions?: number;
  absTol?: number;
  relTol?: number;
}): PolarAreaResult {
  const { rFn, variant, alphaRad, betaRad } = params;
  const method: QuadratureMethod = params.method ?? 'adaptive_simpson';
  const warnings: string[] = [];

  if (!Number.isFinite(alphaRad) || !Number.isFinite(betaRad)) {
    return {
      value: null,
      status: 'invalid_domain',
      method,
      intervalRad: [alphaRad, betaRad],
      evaluations: 0,
      estimatedError: null,
      repeatedTraversalSuspected: false,
      shadedPolygons: [],
      warnings: ['Polar integration bounds must be finite radians.'],
    };
  }

  const span = Math.abs(betaRad - alphaRad);
  let repeatedTraversalSuspected = false;
  if (span > 2 * Math.PI + 1e-6) {
    repeatedTraversalSuspected = true;
    warnings.push(
      `Angular interval span (${(span / Math.PI).toFixed(2)}π rad) exceeds 2π; swept integral includes traversal multiplicity rather than simple geometric union area.`
    );
  }

  // Detect retracing via half-period check: r(theta + pi) ≈ -r(theta) (e.g., odd-frequency rose on [0, 2pi])
  if (!repeatedTraversalSuspected && variant === 'explicit' && span > Math.PI + 1e-4) {
    const lo = Math.min(alphaRad, betaRad);
    let matchCount = 0;
    const probeN = 6;
    for (let i = 1; i <= probeN; i++) {
      const th = lo + ((span - Math.PI) * i) / (probeN + 1);
      const r1 = rFn(th);
      const r2 = rFn(th + Math.PI);
      if (r1 !== null && r2 !== null && Math.abs(r1 + r2) <= 1e-4 * Math.max(1, Math.abs(r1))) {
        matchCount++;
      }
    }
    if (matchCount === probeN) {
      repeatedTraversalSuspected = true;
      warnings.push(
        'Detected polar symmetry r(θ+π) ≈ −r(θ) over span > π (e.g., odd-frequency rose); curve retraces itself, so swept integral counts overlapping petals with multiplicity.'
      );
    }
  }

  const integrand: ScalarFn =
    variant === 'r_squared'
      ? (th) => {
          const v = rFn(th);
          if (v === null || !Number.isFinite(v)) return null;
          // For r^2 = g(theta), only real branches where g(theta) >= 0 contribute
          return v > 0 ? 0.5 * v : 0;
        }
      : (th) => {
          const r = rFn(th);
          if (r === null || !Number.isFinite(r)) return null;
          return 0.5 * r * r;
        };

  const res = integrate1D(integrand, Math.min(alphaRad, betaRad), Math.max(alphaRad, betaRad), {
    method,
    subdivisions: params.subdivisions,
    absTol: params.absTol,
    relTol: params.relTol,
  });

  // Build fan triangles for polar sector visualization
  const shadedPolygons: Array<Array<Vec2>> = [];
  if (res.value !== null && span > 0) {
    const lo = Math.min(alphaRad, betaRad);
    const steps = 96;
    const dTh = span / steps;
    for (let i = 0; i < steps; i++) {
      const t0 = lo + i * dTh;
      const t1 = t0 + dTh;
      const raw0 = rFn(t0);
      const raw1 = rFn(t1);
      if (raw0 === null || raw1 === null) continue;
      const r0 = variant === 'r_squared' ? (raw0 > 0 ? Math.sqrt(raw0) : 0) : raw0;
      const r1 = variant === 'r_squared' ? (raw1 > 0 ? Math.sqrt(raw1) : 0) : raw1;
      if (!Number.isFinite(r0) || !Number.isFinite(r1)) continue;
      shadedPolygons.push([
        [0, 0],
        [r0 * Math.cos(t0), r0 * Math.sin(t0)],
        [r1 * Math.cos(t1), r1 * Math.sin(t1)],
      ]);
    }
  }

  return {
    value: res.value,
    status: res.status,
    method,
    intervalRad: [alphaRad, betaRad],
    evaluations: res.evaluations,
    estimatedError: res.estimatedError,
    repeatedTraversalSuspected,
    shadedPolygons,
    warnings: [...warnings, ...res.warnings],
  };
}

/**
 * Measurement-quality area estimator for general Boolean inequality regions (Phase A5F).
 *
 * Uses adaptive quadtree subdivision ONLY on mixed boundary cells:
 * - Uniform base grid (default 48x48) classifies each cell as strictly inside, strictly outside,
 *   or mixed (straddling a boundary or domain edge).
 * - Strictly interior cells contribute exact area dx*dy without further work.
 * - Mixed cells recursively subdivide up to `maxDepth` (default 3 => 384x384 effective boundary resolution),
 *   evaluating linear Marching Squares area at the leaf level.
 * - Natively subtracts holes and sums disconnected components with zero double-counting.
 * - Explicitly detects domain-boundary contact to prevent reporting clipped/unbounded areas as total area.
 */
export function measureInequalityRegionArea(params: {
  constraints: readonly string[];
  combineMode: RegionCombineMode;
  domain: BoundingBox;
  env: EvalEnvironment;
  baseGrid?: number;
  maxSubdivisionDepth?: number;
}): RegionAreaMeasurementResult {
  const warnings: string[] = [];
  const baseGrid = clampSubdivisions(params.baseGrid ?? 48, 48);
  const maxDepth = Math.max(0, Math.min(4, Math.round(params.maxSubdivisionDepth ?? 3)));
  const [xMinRaw, yMaxRaw, xMaxRaw, yMinRaw] = params.domain;
  const xMin = Math.min(xMinRaw, xMaxRaw);
  const xMax = Math.max(xMinRaw, xMaxRaw);
  const yMin = Math.min(yMinRaw, yMaxRaw);
  const yMax = Math.max(yMinRaw, yMaxRaw);

  if (
    !Number.isFinite(xMin) ||
    !Number.isFinite(xMax) ||
    !Number.isFinite(yMin) ||
    !Number.isFinite(yMax) ||
    xMax <= xMin ||
    yMax <= yMin
  ) {
    return {
      value: null,
      status: 'invalid_domain',
      method: 'adaptive_boundary_subdivision',
      domain: params.domain,
      baseGrid,
      maxSubdivisionDepth: maxDepth,
      evaluations: 0,
      coarseArea: null,
      empiricalConvergenceDiff: null,
      touchesDomainBoundary: false,
      warnings: ['Measurement domain must be finite and non-empty.'],
    };
  }

  const normalized: NormalizedInequality[] = [];
  for (const raw of params.constraints) {
    const parsed = parseInequalityString(raw);
    if (!parsed.ok) {
      return {
        value: null,
        status: 'invalid_domain',
        method: 'adaptive_boundary_subdivision',
        domain: params.domain,
        baseGrid,
        maxSubdivisionDepth: maxDepth,
        evaluations: 0,
        coarseArea: null,
        empiricalConvergenceDiff: null,
        touchesDomainBoundary: false,
        warnings: [`Invalid inequality constraint: ${parsed.message}`],
      };
    }
    normalized.push(...parsed.constraints);
  }

  let evaluations = 0;
  let budgetHit = false;

  const evalCombined = (x: number, y: number): number | null => {
    evaluations++;
    if (params.combineMode === 'intersection') {
      let maxV = -Infinity;
      for (const c of normalized) {
        const v = evaluateConstraintField(c, x, y, params.env);
        if (v === null) return null;
        if (v > maxV) maxV = v;
      }
      return maxV;
    }
    let minV = Infinity;
    let anyDef = false;
    for (const c of normalized) {
      const v = evaluateConstraintField(c, x, y, params.env);
      if (v === null) continue;
      anyDef = true;
      if (v < minV) minV = v;
    }
    return anyDef ? minV : null;
  };

  // Compute approximate cell fill fraction via linear edge interpolation (exact for linear boundaries!)
  const cellFillFraction = (
    f00: number | null,
    f10: number | null,
    f11: number | null,
    f01: number | null
  ): number => {
    if (f00 === null || f10 === null || f11 === null || f01 === null) {
      const validInside = [f00, f10, f11, f01].filter((v) => v !== null && v <= 0).length;
      return validInside / 4;
    }
    const i00 = f00 <= 0 ? 1 : 0;
    const i10 = f10 <= 0 ? 1 : 0;
    const i11 = f11 <= 0 ? 1 : 0;
    const i01 = f01 <= 0 ? 1 : 0;
    const mask = i00 | (i10 << 1) | (i11 << 2) | (i01 << 3);
    if (mask === 0) return 0;
    if (mask === 15) return 1;

    const frac = (a: number, b: number) => {
      const d = b - a;
      if (Math.abs(d) < 1e-15) return 0.5;
      return Math.max(0, Math.min(1, -a / d));
    };

    // Polygon area in unit square [0,1]^2 for each Marching Squares case
    const tB = frac(f00, f10); // bottom (t, 0)
    const tR = frac(f10, f11); // right (1, t)
    const tT = frac(f01, f11); // top (t, 1)
    const tL = frac(f00, f01); // left (0, t)

    switch (mask) {
      case 1:
        return 0.5 * tB * tL;
      case 2:
        return 0.5 * (1 - tB) * tR;
      case 3:
        return 0.5 * (tL + tR);
      case 4:
        return 0.5 * (1 - tT) * (1 - tR);
      case 6:
        return 0.5 * ((1 - tB) + (1 - tT));
      case 7:
        return 1 - 0.5 * tT * (1 - tL);
      case 8:
        return 0.5 * tT * (1 - tL);
      case 9:
        return 0.5 * (tB + tT);
      case 11:
        return 1 - 0.5 * (1 - tT) * (1 - tR);
      case 12:
        return 0.5 * ((1 - tL) + (1 - tR));
      case 13:
        return 1 - 0.5 * (1 - tB) * tR;
      case 14:
        return 1 - 0.5 * tB * tL;
      case 5:
      case 10:
      default:
        return 0.5;
    }
  };

  const runGrid = (n: number, depthLimit: number): { area: number; touchesEdge: boolean; validNodes: number } => {
    const dx = (xMax - xMin) / n;
    const dy = (yMax - yMin) / n;
    const cols = n + 1;
    const vals: Array<number | null> = new Array(cols * cols);
    let validNodes = 0;

    for (let iy = 0; iy <= n; iy++) {
      const y = iy === n ? yMax : yMin + iy * dy;
      for (let ix = 0; ix <= n; ix++) {
        const x = ix === n ? xMax : xMin + ix * dx;
        const v = evalCombined(x, y);
        vals[iy * cols + ix] = v;
        if (v !== null) validNodes++;
      }
    }

    let touchesEdge = false;
    for (let i = 0; i <= n; i++) {
      const bV = vals[i] ?? null;
      const tV = vals[n * cols + i] ?? null;
      const lV = vals[i * cols] ?? null;
      const rV = vals[i * cols + n] ?? null;
      if ((bV !== null && bV < -1e-9) || (tV !== null && tV < -1e-9) || (lV !== null && lV < -1e-9) || (rV !== null && rV < -1e-9)) {
        touchesEdge = true;
        break;
      }
    }

    const subdivideCell = (
      cx0: number,
      cy0: number,
      cx1: number,
      cy1: number,
      f00: number | null,
      f10: number | null,
      f11: number | null,
      f01: number | null,
      depth: number
    ): number => {
      const allIn = f00 !== null && f10 !== null && f11 !== null && f01 !== null && f00 < 0 && f10 < 0 && f11 < 0 && f01 < 0;
      const allOut = f00 !== null && f10 !== null && f11 !== null && f01 !== null && f00 > 0 && f10 > 0 && f11 > 0 && f01 > 0;
      const allNull = f00 === null && f10 === null && f11 === null && f01 === null;
      const cellArea = (cx1 - cx0) * (cy1 - cy0);

      if (allIn) return cellArea;
      if (allOut || allNull) return 0;

      if (depth >= depthLimit || evaluations >= NUMERICAL_LIMITS.MAX_REGION_EVALS) {
        if (depth < depthLimit && evaluations >= NUMERICAL_LIMITS.MAX_REGION_EVALS) {
          budgetHit = true;
        }
        return cellArea * cellFillFraction(f00, f10, f11, f01);
      }

      const xm = 0.5 * (cx0 + cx1);
      const ym = 0.5 * (cy0 + cy1);
      const fm0 = evalCombined(xm, cy0);
      const fm1 = evalCombined(xm, cy1);
      const f0m = evalCombined(cx0, ym);
      const f1m = evalCombined(cx1, ym);
      const fmm = evalCombined(xm, ym);

      return (
        subdivideCell(cx0, cy0, xm, ym, f00, fm0, fmm, f0m, depth + 1) +
        subdivideCell(xm, cy0, cx1, ym, fm0, f10, f1m, fmm, depth + 1) +
        subdivideCell(cx0, ym, xm, cy1, f0m, fmm, fm1, f01, depth + 1) +
        subdivideCell(xm, ym, cx1, cy1, fmm, f1m, f11, fm1, depth + 1)
      );
    };

    let totalArea = 0;
    for (let iy = 0; iy < n; iy++) {
      const cy0 = yMin + iy * dy;
      const cy1 = iy === n - 1 ? yMax : cy0 + dy;
      for (let ix = 0; ix < n; ix++) {
        const cx0 = xMin + ix * dx;
        const cx1 = ix === n - 1 ? xMax : cx0 + dx;
        const idx = iy * cols + ix;
        const f00 = vals[idx]!;
        const f10 = vals[idx + 1]!;
        const f01 = vals[idx + cols]!;
        const f11 = vals[idx + cols + 1]!;
        totalArea += subdivideCell(cx0, cy0, cx1, cy1, f00, f10, f11, f01, 0);
      }
    }

    return { area: totalArea, touchesEdge, validNodes };
  };

  // Coarse grid (no subdivision) for empirical convergence check, then fine grid with adaptive boundary subdivision
  const coarseRes = runGrid(Math.max(16, Math.floor(baseGrid / 2)), 0);
  const fineRes = runGrid(baseGrid, maxDepth);

  if (fineRes.validNodes === 0) {
    return {
      value: null,
      status: 'invalid_domain',
      method: 'adaptive_boundary_subdivision',
      domain: params.domain,
      baseGrid,
      maxSubdivisionDepth: maxDepth,
      evaluations,
      coarseArea: null,
      empiricalConvergenceDiff: null,
      touchesDomainBoundary: false,
      warnings: ['Inequality constraints are undefined across the entire measurement domain.'],
    };
  }

  const diff = Math.abs(fineRes.area - coarseRes.area);
  if (fineRes.touchesEdge) {
    warnings.push(
      'Region touches the finite measurement domain boundary; reported value is the clipped area inside this domain, NOT the total area of an unbounded set.'
    );
  } else {
    warnings.push(
      'Area is computed numerically over the finite measurement domain (absence of boundary contact does not symbolically prove global boundedness).'
    );
  }
  if (budgetHit) {
    warnings.push('Adaptive boundary subdivision reached evaluation budget; result is approximate.');
  }

  const relDiff = fineRes.area > 1e-9 ? diff / fineRes.area : diff;
  const status: NumericalStatus = budgetHit
    ? 'budget_exhausted'
    : fineRes.touchesEdge
      ? 'approximate'
      : relDiff < 0.02
        ? 'converged'
        : 'approximate';

  return {
    value: fineRes.area,
    status,
    method: 'adaptive_boundary_subdivision',
    domain: params.domain,
    baseGrid,
    maxSubdivisionDepth: maxDepth,
    evaluations,
    coarseArea: coarseRes.area,
    empiricalConvergenceDiff: diff,
    touchesDomainBoundary: fineRes.touchesEdge,
    warnings,
  };
}

/**
 * Measure arc length for Cartesian, Parametric, Polar, or Implicit curves (Phase A5G).
 */
export function measureCartesianArcLength(
  f: ScalarFn,
  a: number,
  b: number,
  options: { absTol?: number; relTol?: number } = {}
): ArcLengthResult {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const integrand: ScalarFn = (x) => {
    const d = differentiate1D(f, x);
    if (d.value === null) return null;
    return Math.hypot(1, d.value);
  };
  const res = integrate1D(integrand, lo, hi, {
    method: 'adaptive_simpson',
    absTol: clampTolerance(options.absTol, 1e-5),
    relTol: clampTolerance(options.relTol, 1e-5),
  });
  return {
    value: res.value,
    curveKind: 'cartesian',
    status: res.status,
    interval: [lo, hi],
    evaluations: res.evaluations,
    estimatedError: res.estimatedError,
    warnings: res.warnings,
  };
}

export function measureParametricArcLength(
  xFn: ScalarFn,
  yFn: ScalarFn,
  tMin: number,
  tMax: number,
  options: { absTol?: number; relTol?: number } = {}
): ArcLengthResult {
  const lo = Math.min(tMin, tMax);
  const hi = Math.max(tMin, tMax);
  const integrand: ScalarFn = (t) => {
    const dx = differentiate1D(xFn, t);
    const dy = differentiate1D(yFn, t);
    if (dx.value === null || dy.value === null) return null;
    return Math.hypot(dx.value, dy.value);
  };
  const res = integrate1D(integrand, lo, hi, {
    method: 'adaptive_simpson',
    absTol: clampTolerance(options.absTol, 1e-5),
    relTol: clampTolerance(options.relTol, 1e-5),
  });
  return {
    value: res.value,
    curveKind: 'parametric',
    status: res.status,
    interval: [lo, hi],
    evaluations: res.evaluations,
    estimatedError: res.estimatedError,
    warnings: res.warnings,
  };
}

export function measurePolarArcLength(
  rFn: ScalarFn,
  alphaRad: number,
  betaRad: number,
  options: { absTol?: number; relTol?: number } = {}
): ArcLengthResult {
  const lo = Math.min(alphaRad, betaRad);
  const hi = Math.max(alphaRad, betaRad);
  const warnings: string[] = [];
  if (hi - lo > 2 * Math.PI + 1e-6) {
    warnings.push('Angular span exceeds 2π; arc length reflects parameterized traversal length including repeated laps.');
  }
  const integrand: ScalarFn = (th) => {
    const r = rFn(th);
    if (r === null || !Number.isFinite(r)) return null;
    const dr = differentiate1D(rFn, th);
    if (dr.value === null) return null;
    return Math.hypot(r, dr.value);
  };
  const res = integrate1D(integrand, lo, hi, {
    method: 'adaptive_simpson',
    absTol: clampTolerance(options.absTol, 1e-5),
    relTol: clampTolerance(options.relTol, 1e-5),
  });
  return {
    value: res.value,
    curveKind: 'polar',
    status: res.status,
    interval: [lo, hi],
    evaluations: res.evaluations,
    estimatedError: res.estimatedError,
    warnings: [...warnings, ...res.warnings],
  };
}

/**
 * Approximate arc length of sampled implicit contour polylines (explicitly disclosed as approximate).
 */
export function measureImplicitPolylineLength(segments: readonly PolylineSegment[]): ArcLengthResult {
  if (segments.length === 0) {
    return {
      value: null,
      curveKind: 'implicit_polyline',
      status: 'uncertain',
      interval: null,
      evaluations: 0,
      estimatedError: null,
      warnings: ['No contour segments available in the sampled domain to estimate implicit arc length.'],
    };
  }
  let total = 0;
  let count = 0;
  for (const seg of segments) {
    for (let i = 0; i < seg.length - 1; i++) {
      const p0 = seg[i]!;
      const p1 = seg[i + 1]!;
      total += Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      count++;
    }
  }
  return {
    value: total,
    curveKind: 'implicit_polyline',
    status: 'approximate',
    interval: null,
    evaluations: count,
    estimatedError: null,
    warnings: [
      'Implicit curve arc length is estimated from finite Marching Squares contour polylines inside the current viewport (approximate clipped length).',
    ],
  };
}
