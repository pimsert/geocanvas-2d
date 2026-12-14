/**
 * Bounded numerical root finding on a finite interval [a, b] (Phase A5J).
 *
 * - Uniform bounded scan for sign-change brackets and tangential local-minimum candidates.
 * - Brent's method (safeguarded bisection + secant/inverse-quadratic) for bracketed roots.
 * - Golden-section refinement for tangential / even-multiplicity roots.
 * - Pole rejection + independent residual validation + deduplication.
 * - Never claims completeness for arbitrary functions on a continuous interval.
 */

import {
  NUMERICAL_LIMITS,
  clampTolerance,
  type NumericalStatus,
} from './numericalTypes';
import type { ScalarFn } from './numericalIntegration';

export interface FoundRoot {
  x: number;
  residual: number;
  kind: 'crossing' | 'tangential';
}

export interface FindRoots1DOptions {
  scanSteps?: number;
  tol?: number;
  residualTol?: number;
  dedupTol?: number;
  maxRoots?: number;
}

export interface FindRoots1DResult {
  roots: FoundRoot[];
  status: NumericalStatus;
  evaluations: number;
  warnings: string[];
}

function isFin(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Find isolated roots of `fn(x) = 0` inside finite `[a, b]`.
 */
export function findRoots1D(
  fn: ScalarFn,
  a: number,
  b: number,
  options: FindRoots1DOptions = {}
): FindRoots1DResult {
  const warnings: string[] = [];
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) {
    return {
      roots: [],
      status: 'invalid_domain',
      evaluations: 0,
      warnings: ['Root-finding search interval must be finite and non-empty.'],
    };
  }

  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const tol = clampTolerance(options.tol, 1e-9);
  const residualTol = clampTolerance(options.residualTol, 1e-6);
  const dedupTol = Math.max(1e-6, options.dedupTol ?? 1e-5);
  const maxRoots = Math.min(NUMERICAL_LIMITS.MAX_ROOTS, Math.max(1, options.maxRoots ?? NUMERICAL_LIMITS.MAX_ROOTS));
  const scanSteps = Math.min(
    NUMERICAL_LIMITS.MAX_ROOT_SCAN_STEPS,
    Math.max(16, Math.round(options.scanSteps ?? 160))
  );

  let evaluations = 0;
  const evalAt = (x: number): number | null => {
    evaluations++;
    const v = fn(x);
    return isFin(v) ? v : null;
  };

  // Scan samples
  const xs: number[] = [];
  const ys: Array<number | null> = [];
  const h = (hi - lo) / scanSteps;
  let validCount = 0;
  for (let i = 0; i <= scanSteps; i++) {
    const x = i === scanSteps ? hi : lo + i * h;
    const y = evalAt(x);
    xs.push(x);
    ys.push(y);
    if (y !== null) validCount++;
  }

  if (validCount === 0) {
    return {
      roots: [],
      status: 'invalid_domain',
      evaluations,
      warnings: ['Function is undefined across the entire root-search domain.'],
    };
  }

  const candidates: FoundRoot[] = [];
  let budgetHit = false;

  // Safeguarded Brent's method on [x0, x1] with opposite-sign endpoints
  const solveBrent = (x0: number, f0: number, x1: number, f1: number): FoundRoot | null => {
    let a0 = x0;
    let b0 = x1;
    let fa = f0;
    let fb = f1;
    let c = a0;
    let fc = fa;
    let d = b0 - a0;
    let e = d;
    const endMax = Math.max(Math.abs(f0), Math.abs(f1));

    for (let iter = 0; iter < NUMERICAL_LIMITS.MAX_BRENT_ITERS; iter++) {
      if (fb * fc > 0) {
        c = a0;
        fc = fa;
        d = b0 - a0;
        e = d;
      }
      if (Math.abs(fc) < Math.abs(fb)) {
        a0 = b0;
        b0 = c;
        c = a0;
        fa = fb;
        fb = fc;
        fc = fa;
      }
      const tol1 = 2 * Number.EPSILON * Math.abs(b0) + 0.5 * tol;
      const xm = 0.5 * (c - b0);
      if (Math.abs(xm) <= tol1 || fb === 0) break;

      if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)) {
        const s = fb / fa;
        let p: number;
        let q: number;
        if (a0 === c) {
          p = 2 * xm * s;
          q = 1 - s;
        } else {
          const q1 = fa / fc;
          const r = fb / fc;
          p = s * (2 * xm * q1 * (q1 - r) - (b0 - a0) * (r - 1));
          q = (q1 - 1) * (r - 1) * (s - 1);
        }
        if (p > 0) q = -q;
        p = Math.abs(p);
        if (2 * p < Math.min(3 * xm * q - Math.abs(tol1 * q), Math.abs(e * q))) {
          e = d;
          d = p / q;
        } else {
          d = xm;
          e = d;
        }
      } else {
        d = xm;
        e = d;
      }
      a0 = b0;
      fa = fb;
      if (Math.abs(d) > tol1) b0 += d;
      else b0 += xm >= 0 ? tol1 : -tol1;

      const nb = evalAt(b0);
      if (nb === null) return null; // pole/undefined hit inside bracket
      fb = nb;
    }

    // Pole rejection: residual must be genuinely small (never accept a sign flip across a pole like 1/x)
    const res = Math.abs(fb);
    if (res <= residualTol && res <= Math.max(residualTol, 0.05 * endMax)) {
      return { x: b0, residual: res, kind: 'crossing' };
    }
    return null;
  };

  // Golden-section search for tangential root (minimum of |f(x)|) on [xL, xR]
  const solveTangential = (xL: number, xR: number): FoundRoot | null => {
    const phi = (Math.sqrt(5) - 1) / 2;
    let a0 = xL;
    let b0 = xR;
    let c = b0 - phi * (b0 - a0);
    let d = a0 + phi * (b0 - a0);
    let fc = evalAt(c);
    let fd = evalAt(d);
    if (fc === null || fd === null) return null;

    for (let iter = 0; iter < 42 && Math.abs(b0 - a0) > tol; iter++) {
      if (Math.abs(fc) < Math.abs(fd)) {
        b0 = d;
        d = c;
        fd = fc;
        c = b0 - phi * (b0 - a0);
        fc = evalAt(c);
        if (fc === null) return null;
      } else {
        a0 = c;
        c = d;
        fc = fd;
        d = a0 + phi * (b0 - a0);
        fd = evalAt(d);
        if (fd === null) return null;
      }
    }
    const xm = 0.5 * (a0 + b0);
    const fm = evalAt(xm);
    if (fm !== null && Math.abs(fm) <= residualTol) {
      return { x: xm, residual: Math.abs(fm), kind: 'tangential' };
    }
    return null;
  };

  for (let i = 0; i <= scanSteps; i++) {
    const y = ys[i]!;
    if (y !== null && Math.abs(y) <= residualTol * 0.1) {
      candidates.push({ x: xs[i]!, residual: Math.abs(y), kind: 'crossing' });
    }
    if (i < scanSteps) {
      const y0 = ys[i]!;
      const y1 = ys[i + 1]!;
      if (y0 !== null && y1 !== null && y0 * y1 < 0) {
        if (candidates.length >= maxRoots * 2) {
          budgetHit = true;
          break;
        }
        const root = solveBrent(xs[i]!, y0, xs[i + 1]!, y1);
        if (root) candidates.push(root);
      }
    }
    // Local minimum of |f| for tangential / even-multiplicity roots (e.g., (x - 1)^2 = 0)
    if (i > 0 && i < scanSteps) {
      const yPrev = ys[i - 1]!;
      const yCur = ys[i]!;
      const yNext = ys[i + 1]!;
      if (
        yPrev !== null &&
        yCur !== null &&
        yNext !== null &&
        yPrev * yCur > 0 &&
        yCur * yNext > 0 &&
        Math.abs(yCur) <= Math.abs(yPrev) &&
        Math.abs(yCur) <= Math.abs(yNext)
      ) {
        const tang = solveTangential(xs[i - 1]!, xs[i + 1]!);
        if (tang) candidates.push(tang);
      }
    }
  }

  // Sort & deduplicate
  candidates.sort((u, v) => u.x - v.x);
  const roots: FoundRoot[] = [];
  for (const cand of candidates) {
    const last = roots[roots.length - 1];
    if (last && Math.abs(cand.x - last.x) <= dedupTol) {
      if (cand.residual < last.residual) {
        roots[roots.length - 1] = cand;
      }
    } else if (roots.length < maxRoots) {
      roots.push(cand);
    } else {
      budgetHit = true;
    }
  }

  if (budgetHit) {
    warnings.push(`Root search reached maximum root cap (${maxRoots}); additional roots may exist.`);
  }

  return {
    roots,
    status: budgetHit ? 'budget_exhausted' : 'converged',
    evaluations,
    warnings,
  };
}
