/**
 * Bounded numerical differentiation with scale-aware step selection, Richardson extrapolation,
 * and explicit corner / cusp / vertical-tangent / discontinuity detection (Phase A5H).
 */

import type { NumericalStatus } from './numericalTypes';
import type { ScalarFn } from './numericalIntegration';

export type DerivativeClassification =
  | 'differentiable'
  | 'one_sided'
  | 'corner'
  | 'cusp_or_vertical_tangent'
  | 'undefined'
  | 'suspected_discontinuity'
  | 'uncertain';

export interface Derivative1DResult {
  value: number | null;
  leftDerivative: number | null;
  rightDerivative: number | null;
  status: NumericalStatus;
  classification: DerivativeClassification;
  method: 'central_richardson' | 'one_sided' | 'none';
  stepUsed: number;
  estimatedError: number | null;
  evaluations: number;
  warnings: string[];
}

export interface Gradient2DResult {
  fx: number | null;
  fy: number | null;
  norm: number | null;
  status: NumericalStatus;
  evaluations: number;
  warnings: string[];
}

function isFin(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Evaluate numerical derivative f'(x) with explicit singularity & corner diagnostics.
 * Never claims a finite-difference value at a corner (e.g., |x| at 0) is differentiable.
 */
export function differentiate1D(fn: ScalarFn, x: number): Derivative1DResult {
  const warnings: string[] = [];
  if (!Number.isFinite(x)) {
    return {
      value: null,
      leftDerivative: null,
      rightDerivative: null,
      status: 'invalid_domain',
      classification: 'undefined',
      method: 'none',
      stepUsed: 0,
      estimatedError: null,
      evaluations: 0,
      warnings: ['Evaluation point x must be finite.'],
    };
  }

  let evals = 0;
  const f = (t: number): number | null => {
    evals++;
    const v = fn(t);
    return isFin(v) ? v : null;
  };

  const fx = f(x);
  if (fx === null) {
    return {
      value: null,
      leftDerivative: null,
      rightDerivative: null,
      status: 'invalid_domain',
      classification: 'undefined',
      method: 'none',
      stepUsed: 0,
      estimatedError: null,
      evaluations: evals,
      warnings: [`Function is undefined at x=${x.toPrecision(6)}.`],
    };
  }

  const scale = Math.max(1, Math.abs(x));
  const h = scale * 1e-5;
  const h2 = h * 0.5;

  const fp = f(x + h);
  const fm = f(x - h);
  const fp2 = f(x + h2);
  const fm2 = f(x - h2);

  // Check one-sided domain endpoints (e.g. sqrt(x) at x = 0)
  if (fp === null && fm === null) {
    return {
      value: null,
      leftDerivative: null,
      rightDerivative: null,
      status: 'invalid_domain',
      classification: 'undefined',
      method: 'none',
      stepUsed: h,
      estimatedError: null,
      evaluations: evals,
      warnings: ['Function is undefined on both sides of x.'],
    };
  }

  if (fm === null && fp !== null && fp2 !== null) {
    const d1 = (fp - fx) / h;
    const d2 = (fp2 - fx) / h2;
    const rich = 2 * d2 - d1;
    if (Math.abs(d2) > 200 && Math.abs(d2) > 1.3 * Math.abs(d1)) {
      warnings.push('One-sided slope diverges (suspected vertical tangent at domain endpoint).');
      return {
        value: null,
        leftDerivative: null,
        rightDerivative: d2,
        status: 'singular',
        classification: 'cusp_or_vertical_tangent',
        method: 'one_sided',
        stepUsed: h2,
        estimatedError: null,
        evaluations: evals,
        warnings,
      };
    }
    warnings.push('Only right-hand derivative exists at domain boundary.');
    return {
      value: rich,
      leftDerivative: null,
      rightDerivative: rich,
      status: 'approximate',
      classification: 'one_sided',
      method: 'one_sided',
      stepUsed: h2,
      estimatedError: Math.abs(rich - d2),
      evaluations: evals,
      warnings,
    };
  }

  if (fp === null && fm !== null && fm2 !== null) {
    const d1 = (fx - fm) / h;
    const d2 = (fx - fm2) / h2;
    const rich = 2 * d2 - d1;
    if (Math.abs(d2) > 200 && Math.abs(d2) > 1.3 * Math.abs(d1)) {
      warnings.push('One-sided slope diverges (suspected vertical tangent at domain endpoint).');
      return {
        value: null,
        leftDerivative: d2,
        rightDerivative: null,
        status: 'singular',
        classification: 'cusp_or_vertical_tangent',
        method: 'one_sided',
        stepUsed: h2,
        estimatedError: null,
        evaluations: evals,
        warnings,
      };
    }
    warnings.push('Only left-hand derivative exists at domain boundary.');
    return {
      value: rich,
      leftDerivative: rich,
      rightDerivative: null,
      status: 'approximate',
      classification: 'one_sided',
      method: 'one_sided',
      stepUsed: h2,
      estimatedError: Math.abs(rich - d2),
      evaluations: evals,
      warnings,
    };
  }

  if (fp === null || fm === null || fp2 === null || fm2 === null) {
    return {
      value: null,
      leftDerivative: null,
      rightDerivative: null,
      status: 'invalid_domain',
      classification: 'undefined',
      method: 'none',
      stepUsed: h,
      estimatedError: null,
      evaluations: evals,
      warnings: ['Function became undefined in neighborhood of x.'],
    };
  }

  // Left and right one-sided derivatives at h and h/2
  const dRight1 = (fp - fx) / h;
  const dRight2 = (fp2 - fx) / h2;
  const dLeft1 = (fx - fm) / h;
  const dLeft2 = (fx - fm2) / h2;

  // Detect jump discontinuity or vertical asymptote
  const jumpScale = Math.max(1, Math.abs(fx));
  if (
    (Math.abs(fp2 - fx) > 0.25 * jumpScale && Math.abs(fp2 - fx) > 0.7 * Math.abs(fp - fx)) ||
    (Math.abs(fx - fm2) > 0.25 * jumpScale && Math.abs(fx - fm2) > 0.7 * Math.abs(fx - fm))
  ) {
    warnings.push('Suspected discontinuity or pole at evaluation point.');
    return {
      value: null,
      leftDerivative: dLeft2,
      rightDerivative: dRight2,
      status: 'singular',
      classification: 'suspected_discontinuity',
      method: 'central_richardson',
      stepUsed: h2,
      estimatedError: null,
      evaluations: evals,
      warnings,
    };
  }

  // Detect cusp or vertical tangent (slope blows up as h -> h/2)
  if (
    (Math.abs(dRight2) > 1e3 && Math.abs(dRight2) > 1.25 * Math.abs(dRight1)) ||
    (Math.abs(dLeft2) > 1e3 && Math.abs(dLeft2) > 1.25 * Math.abs(dLeft1))
  ) {
    warnings.push('Derivative magnitude grows rapidly under step halving (cusp or vertical tangent).');
    return {
      value: null,
      leftDerivative: dLeft2,
      rightDerivative: dRight2,
      status: 'singular',
      classification: 'cusp_or_vertical_tangent',
      method: 'central_richardson',
      stepUsed: h2,
      estimatedError: null,
      evaluations: evals,
      warnings,
    };
  }

  // Detect corner (distinct finite left and right derivatives, e.g. |x| at x = 0)
  const sideDiff = Math.abs(dRight2 - dLeft2);
  const sideScale = Math.max(1, Math.abs(dRight2), Math.abs(dLeft2));
  const curDiff = Math.abs(dRight1 - dLeft1);
  if (sideDiff > 1e-2 * sideScale && sideDiff > 0.75 * curDiff) {
    warnings.push(
      `Left derivative (${dLeft2.toFixed(4)}) and right derivative (${dRight2.toFixed(4)}) disagree (corner/non-differentiable point).`
    );
    return {
      value: null,
      leftDerivative: dLeft2,
      rightDerivative: dRight2,
      status: 'singular',
      classification: 'corner',
      method: 'central_richardson',
      stepUsed: h2,
      estimatedError: sideDiff,
      evaluations: evals,
      warnings,
    };
  }

  // Smooth central difference + Richardson extrapolation
  const c1 = (fp - fm) / (2 * h);
  const c2 = (fp2 - fm2) / (2 * h2);
  const rich = (4 * c2 - c1) / 3;
  const estErr = Math.abs(rich - c2);

  return {
    value: rich,
    leftDerivative: dLeft2,
    rightDerivative: dRight2,
    status: estErr <= 1e-4 * Math.max(1, Math.abs(rich)) ? 'converged' : 'approximate',
    classification: 'differentiable',
    method: 'central_richardson',
    stepUsed: h2,
    estimatedError: estErr,
    evaluations: evals,
    warnings,
  };
}

/**
 * Evaluate 2D numerical gradient (Fx, Fy) for an implicit curve F(x, y) = 0.
 */
export function gradient2D(
  fn: (x: number, y: number) => number | null,
  x: number,
  y: number
): Gradient2DResult {
  const warnings: string[] = [];
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { fx: null, fy: null, norm: null, status: 'invalid_domain', evaluations: 0, warnings: ['Non-finite point.'] };
  }

  const dxRes = differentiate1D((t) => fn(t, y), x);
  const dyRes = differentiate1D((t) => fn(x, t), y);
  const evaluations = dxRes.evaluations + dyRes.evaluations;

  if (dxRes.value === null || dyRes.value === null) {
    return {
      fx: dxRes.value,
      fy: dyRes.value,
      norm: null,
      status: dxRes.status === 'invalid_domain' || dyRes.status === 'invalid_domain' ? 'invalid_domain' : 'singular',
      evaluations,
      warnings: [...dxRes.warnings, ...dyRes.warnings],
    };
  }

  const norm = Math.hypot(dxRes.value, dyRes.value);
  if (!Number.isFinite(norm) || norm <= 1e-9) {
    warnings.push('Gradient magnitude is numerically zero (singular point on implicit curve).');
    return {
      fx: dxRes.value,
      fy: dyRes.value,
      norm,
      status: 'singular',
      evaluations,
      warnings,
    };
  }

  return {
    fx: dxRes.value,
    fy: dyRes.value,
    norm,
    status: dxRes.status === 'converged' && dyRes.status === 'converged' ? 'converged' : 'approximate',
    evaluations,
    warnings,
  };
}
