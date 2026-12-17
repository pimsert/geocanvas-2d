/**
 * Bounded numerical integration over finite intervals (Phase A5C).
 *
 * Supports:
 * - Composite Midpoint
 * - Composite Trapezoid
 * - Composite Simpson
 * - Adaptive Simpson with Richardson/Lyness empirical error estimate
 *
 * Explicit safeguards:
 * - Handles equal & reversed bounds cleanly.
 * - Pre-scans for poles / undefined sub-intervals / suspected divergence.
 * - Never returns 0 as a fallback for an invalid or divergent integral.
 */

import {
  NUMERICAL_LIMITS,
  clampSubdivisions,
  clampTolerance,
  type NumericalStatus,
  type QuadratureMethod,
} from './numericalTypes';

export interface Integrate1DOptions {
  method?: QuadratureMethod;
  subdivisions?: number;
  absTol?: number;
  relTol?: number;
  maxEvaluations?: number;
  maxDepth?: number;
  buildVizPolygons?: boolean;
}

export interface Integrate1DResult {
  value: number | null;
  status: NumericalStatus;
  method: QuadratureMethod;
  interval: readonly [number, number];
  evaluations: number;
  subdivisionsUsed: number;
  /** Empirical method-dependent error estimate (NOT a rigorous global error bound) */
  estimatedError: number | null;
  warnings: string[];
  /** Optional visualization rectangles/trapezoids in world coordinates (for midpoint/trapezoid/simpson) */
  vizPolygons?: Array<Array<readonly [number, number]>>;
}

export type ScalarFn = (x: number) => number | null;

function isFiniteNum(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Compute bounded 1D numerical integral of `fn` over `[a, b]`.
 */
export function integrate1D(
  fn: ScalarFn,
  a: number,
  b: number,
  options: Integrate1DOptions = {}
): Integrate1DResult {
  const method: QuadratureMethod = options.method ?? 'adaptive_simpson';
  const warnings: string[] = [];

  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return {
      value: null,
      status: 'invalid_domain',
      method,
      interval: [a, b],
      evaluations: 0,
      subdivisionsUsed: 0,
      estimatedError: null,
      warnings: ['Integration bounds must be finite numbers (improper infinite intervals are unsupported).'],
    };
  }

  const span = Math.abs(b - a);
  if (span > NUMERICAL_LIMITS.MAX_INTERVAL_SPAN) {
    return {
      value: null,
      status: 'unsupported',
      method,
      interval: [a, b],
      evaluations: 0,
      subdivisionsUsed: 0,
      estimatedError: null,
      warnings: [`Integration interval span exceeds resource limit (${NUMERICAL_LIMITS.MAX_INTERVAL_SPAN}).`],
    };
  }

  if (span === 0) {
    return {
      value: 0,
      status: 'converged',
      method,
      interval: [a, b],
      evaluations: 0,
      subdivisionsUsed: 0,
      estimatedError: 0,
      warnings: [],
    };
  }

  const sign = b < a ? -1 : 1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const absTol = clampTolerance(options.absTol, NUMERICAL_LIMITS.DEFAULT_ABS_TOL);
  const relTol = clampTolerance(options.relTol, NUMERICAL_LIMITS.DEFAULT_REL_TOL);
  const maxEvals = Math.min(
    NUMERICAL_LIMITS.MAX_QUAD_EVALS,
    Math.max(32, Math.round(options.maxEvaluations ?? NUMERICAL_LIMITS.MAX_QUAD_EVALS))
  );
  const maxDepth = Math.min(
    NUMERICAL_LIMITS.MAX_ADAPTIVE_DEPTH,
    Math.max(2, Math.round(options.maxDepth ?? NUMERICAL_LIMITS.MAX_ADAPTIVE_DEPTH))
  );

  let evaluations = 0;
  const evalAt = (x: number): number | null => {
    evaluations++;
    const v = fn(x);
    return isFiniteNum(v) ? v : null;
  };

  // Pre-scan interior points for undefined domains or strong poles/blow-ups
  const scanN = 24;
  let invalidInterior = 0;
  let maxAbsVal = 0;
  let prevV: number | null = null;
  let suspectedPole = false;
  for (let i = 1; i < scanN; i++) {
    const x = lo + ((hi - lo) * i) / scanN;
    const v = evalAt(x);
    if (v === null) {
      invalidInterior++;
    } else {
      const av = Math.abs(v);
      if (av > maxAbsVal) maxAbsVal = av;
      if (av > 1e8) suspectedPole = true;
      if (prevV !== null && prevV * v < 0 && Math.abs(v - prevV) > 1e5) {
        suspectedPole = true;
      }
      prevV = v;
    }
  }

  if (invalidInterior > 0) {
    return {
      value: null,
      status: 'invalid_domain',
      method,
      interval: [a, b],
      evaluations,
      subdivisionsUsed: 0,
      estimatedError: null,
      warnings: [`Integrand is undefined at ${invalidInterior} interior sample(s) on [${lo}, ${hi}].`],
    };
  }
  if (suspectedPole) {
    return {
      value: null,
      status: 'divergent_or_suspected_divergent',
      method,
      interval: [a, b],
      evaluations,
      subdivisionsUsed: 0,
      estimatedError: null,
      warnings: ['Suspected pole or singularity detected inside the integration interval; refusing to integrate across discontinuity.'],
    };
  }

  // Composite fixed-rule methods (Midpoint, Trapezoid, Simpson)
  if (method === 'midpoint' || method === 'trapezoid' || method === 'simpson') {
    let n = clampSubdivisions(options.subdivisions, NUMERICAL_LIMITS.DEFAULT_SUBDIVISIONS);
    if (method === 'simpson' && n % 2 !== 0) n += 1;
    const h = (hi - lo) / n;
    const vizPolygons: Array<Array<readonly [number, number]>> = [];
    const wantViz = Boolean(options.buildVizPolygons) && n <= NUMERICAL_LIMITS.MAX_VIZ_POLYGONS;

    if (method === 'midpoint') {
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const x0 = lo + i * h;
        const x1 = x0 + h;
        const xm = 0.5 * (x0 + x1);
        const ym = evalAt(xm);
        if (ym === null) {
          return {
            value: null,
            status: 'invalid_domain',
            method,
            interval: [a, b],
            evaluations,
            subdivisionsUsed: n,
            estimatedError: null,
            warnings: [`Integrand undefined at midpoint x=${xm.toPrecision(6)}.`],
          };
        }
        sum += ym;
        if (wantViz) {
          vizPolygons.push([
            [x0, 0],
            [x1, 0],
            [x1, ym],
            [x0, ym],
          ]);
        }
      }
      const val = sign * sum * h;
      // Empirical half-step comparison for error estimate
      let halfSum = 0;
      const n2 = Math.max(1, Math.floor(n / 2));
      const h2 = (hi - lo) / n2;
      for (let i = 0; i < n2; i++) {
        const ym = evalAt(lo + (i + 0.5) * h2);
        if (ym !== null) halfSum += ym;
      }
      const coarse = sign * halfSum * h2;
      const estErr = Math.abs(val - coarse) / 3;
      return {
        value: val,
        status: estErr <= Math.max(absTol, relTol * Math.abs(val)) ? 'converged' : 'approximate',
        method,
        interval: [a, b],
        evaluations,
        subdivisionsUsed: n,
        estimatedError: estErr,
        warnings,
        vizPolygons: wantViz ? vizPolygons : undefined,
      };
    }

    if (method === 'trapezoid') {
      const ys: number[] = [];
      for (let i = 0; i <= n; i++) {
        const x = lo + i * h;
        const y = evalAt(x);
        if (y === null) {
          return {
            value: null,
            status: 'invalid_domain',
            method,
            interval: [a, b],
            evaluations,
            subdivisionsUsed: n,
            estimatedError: null,
            warnings: [`Integrand undefined at endpoint/node x=${x.toPrecision(6)}.`],
          };
        }
        ys.push(y);
      }
      let sum = 0.5 * (ys[0]! + ys[n]!);
      for (let i = 1; i < n; i++) sum += ys[i]!;
      if (wantViz) {
        for (let i = 0; i < n; i++) {
          const x0 = lo + i * h;
          const x1 = x0 + h;
          vizPolygons.push([
            [x0, 0],
            [x1, 0],
            [x1, ys[i + 1]!],
            [x0, ys[i]!],
          ]);
        }
      }
      const val = sign * sum * h;
      // Reuse even nodes for coarse estimate
      let coarseSum = 0.5 * (ys[0]! + ys[n]!);
      for (let i = 2; i < n; i += 2) coarseSum += ys[i]!;
      const coarse = sign * coarseSum * (2 * h);
      const estErr = n >= 2 && n % 2 === 0 ? Math.abs(val - coarse) / 3 : null;
      return {
        value: val,
        status:
          estErr !== null && estErr <= Math.max(absTol, relTol * Math.abs(val))
            ? 'converged'
            : 'approximate',
        method,
        interval: [a, b],
        evaluations,
        subdivisionsUsed: n,
        estimatedError: estErr,
        warnings,
        vizPolygons: wantViz ? vizPolygons : undefined,
      };
    }

    // Composite Simpson
    const ys: number[] = [];
    for (let i = 0; i <= n; i++) {
      const x = lo + i * h;
      const y = evalAt(x);
      if (y === null) {
        return {
          value: null,
          status: 'invalid_domain',
          method,
          interval: [a, b],
          evaluations,
          subdivisionsUsed: n,
          estimatedError: null,
          warnings: [`Integrand undefined at node x=${x.toPrecision(6)}.`],
        };
      }
      ys.push(y);
    }
    let sum = ys[0]! + ys[n]!;
    for (let i = 1; i < n; i++) {
      sum += (i % 2 === 0 ? 2 : 4) * ys[i]!;
    }
    const val = sign * (h / 3) * sum;
    if (wantViz) {
      for (let i = 0; i < n; i++) {
        const x0 = lo + i * h;
        const x1 = x0 + h;
        vizPolygons.push([
          [x0, 0],
          [x1, 0],
          [x1, ys[i + 1]!],
          [x0, ys[i]!],
        ]);
      }
    }
    let estErr: number | null = null;
    if (n >= 4 && n % 4 === 0) {
      let cSum = ys[0]! + ys[n]!;
      for (let i = 2; i < n; i += 2) {
        cSum += (i % 4 === 0 ? 2 : 4) * ys[i]!;
      }
      const coarse = sign * ((2 * h) / 3) * cSum;
      estErr = Math.abs(val - coarse) / 15;
    }
    return {
      value: val,
      status:
        estErr !== null && estErr <= Math.max(absTol, relTol * Math.abs(val))
          ? 'converged'
          : 'approximate',
      method,
      interval: [a, b],
      evaluations,
      subdivisionsUsed: n,
      estimatedError: estErr,
      warnings,
      vizPolygons: wantViz ? vizPolygons : undefined,
    };
  }

  // Adaptive Simpson with iterative explicit stack (zero recursion overflow risk)
  const fa0 = evalAt(lo);
  const fb0 = evalAt(hi);
  const fm0 = evalAt(0.5 * (lo + hi));
  if (fa0 === null || fb0 === null || fm0 === null) {
    // Check for removable/integrable endpoint singularity via open-interval warning
    return {
      value: null,
      status: 'invalid_domain',
      method,
      interval: [a, b],
      evaluations,
      subdivisionsUsed: 0,
      estimatedError: null,
      warnings: ['Integrand is undefined at an integration endpoint or midpoint.'],
    };
  }

  interface Frame {
    x0: number;
    x1: number;
    f0: number;
    fm: number;
    f1: number;
    S: number;
    tol: number;
    depth: number;
  }

  const simpsonVal = (x0: number, x1: number, f0: number, fm: number, f1: number) =>
    ((x1 - x0) / 6) * (f0 + 4 * fm + f1);

  // Split into 4 initial panels to prevent symmetric alias cancellation (e.g. sin(2*pi*x))
  const initPanels = 4;
  const stack: Frame[] = [];
  const pH = (hi - lo) / initPanels;
  for (let i = 0; i < initPanels; i++) {
    const x0 = lo + i * pH;
    const x1 = x0 + pH;
    const f0 = i === 0 ? fa0 : evalAt(x0);
    const f1 = i === initPanels - 1 ? fb0 : evalAt(x1);
    const fm = evalAt(0.5 * (x0 + x1));
    if (f0 === null || f1 === null || fm === null) {
      return {
        value: null,
        status: 'invalid_domain',
        method,
        interval: [a, b],
        evaluations,
        subdivisionsUsed: i,
        estimatedError: null,
        warnings: ['Integrand undefined during initial adaptive partitioning.'],
      };
    }
    const S = simpsonVal(x0, x1, f0, fm, f1);
    stack.push({
      x0,
      x1,
      f0,
      fm,
      f1,
      S,
      tol: Math.max(absTol, relTol * Math.abs(S)) / initPanels,
      depth: 0,
    });
  }

  let total = 0;
  let totalEstErr = 0;
  let panelsAccepted = 0;
  let budgetExhausted = false;
  let encounteredDomainError = false;
  let encounteredSingularity = false;

  while (stack.length > 0) {
    const cur = stack.pop()!;
    const mid = 0.5 * (cur.x0 + cur.x1);
    if (evaluations + 2 > maxEvals) {
      budgetExhausted = true;
      total += cur.S;
      panelsAccepted++;
      continue;
    }

    const flm = evalAt(0.5 * (cur.x0 + mid));
    const frm = evalAt(0.5 * (mid + cur.x1));
    if (flm === null || frm === null) {
      encounteredDomainError = true;
      break;
    }
    if (Math.abs(flm) > 1e9 || Math.abs(frm) > 1e9) {
      encounteredSingularity = true;
      break;
    }

    const sLeft = simpsonVal(cur.x0, mid, cur.f0, flm, cur.fm);
    const sRight = simpsonVal(mid, cur.x1, cur.fm, frm, cur.f1);
    const delta = sLeft + sRight - cur.S;
    const errEst = Math.abs(delta) / 15;
    const localTol = Math.max(cur.tol, relTol * Math.abs(sLeft + sRight));

    if (errEst <= localTol || cur.depth >= maxDepth) {
      if (cur.depth >= maxDepth && errEst > localTol) {
        budgetExhausted = true;
      }
      total += sLeft + sRight + delta / 15;
      totalEstErr += errEst;
      panelsAccepted++;
    } else {
      stack.push({
        x0: mid,
        x1: cur.x1,
        f0: cur.fm,
        fm: frm,
        f1: cur.f1,
        S: sRight,
        tol: cur.tol / 2,
        depth: cur.depth + 1,
      });
      stack.push({
        x0: cur.x0,
        x1: mid,
        f0: cur.f0,
        fm: flm,
        f1: cur.fm,
        S: sLeft,
        tol: cur.tol / 2,
        depth: cur.depth + 1,
      });
    }
  }

  if (encounteredDomainError) {
    return {
      value: null,
      status: 'invalid_domain',
      method,
      interval: [a, b],
      evaluations,
      subdivisionsUsed: panelsAccepted,
      estimatedError: null,
      warnings: ['Integrand became undefined during adaptive subdivision.'],
    };
  }
  if (encounteredSingularity) {
    return {
      value: null,
      status: 'divergent_or_suspected_divergent',
      method,
      interval: [a, b],
      evaluations,
      subdivisionsUsed: panelsAccepted,
      estimatedError: null,
      warnings: ['Suspected singularity or unbounded integrand encountered during adaptive subdivision.'],
    };
  }

  if (budgetExhausted) {
    warnings.push(
      'Adaptive Simpson reached evaluation or subdivision depth budget; value is an approximation.'
    );
  }

  return {
    value: sign * total,
    status: budgetExhausted ? 'budget_exhausted' : 'converged',
    method,
    interval: [a, b],
    evaluations,
    subdivisionsUsed: panelsAccepted,
    estimatedError: totalEstErr,
    warnings,
  };
}
