/**
 * Pure TypeScript Numerical Tangent & Normal Line Constructions (Phase A5I).
 *
 * - Supports explicit functions, parametric curves, polar curves, general conics, and regular implicit curves.
 * - Uses stable standard line form a*x + b*y + c = 0 (with unit normal (a, b)) so vertical tangents
 *   work natively without infinite slope overflow.
 * - Explicitly rejects singular points (||grad F|| ≈ 0 or zero velocity) and off-curve points.
 */

import type { Vec2 } from '../../geometry/evaluation/evaluator';
import type { NumericalStatus } from './numericalTypes';
import type { ScalarFn } from './numericalIntegration';
import { differentiate1D, gradient2D } from './numericalDifferentiation';

export interface TangentNormalResult {
  status: NumericalStatus;
  point: Vec2 | null;
  /** Standard form [c, a, b] matching JSXGraph/ThaiGeo convention: c + a*x + b*y = 0 */
  stdform: readonly [number, number, number] | null;
  p1: Vec2 | null;
  p2: Vec2 | null;
  isVertical: boolean;
  slope: number | null;
  evaluations: number;
  warnings: string[];
}

function buildLineFromPointAndDirection(
  px: number,
  py: number,
  dx: number,
  dy: number,
  evaluations: number,
  warnings: string[],
  status: NumericalStatus = 'converged'
): TangentNormalResult {
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len <= 1e-11) {
    return {
      status: 'singular',
      point: [px, py],
      stdform: null,
      p1: null,
      p2: null,
      isVertical: false,
      slope: null,
      evaluations,
      warnings: [...warnings, 'Tangent/normal direction vector is numerically zero (singular point).'],
    };
  }
  const ux = dx / len;
  const uy = dy / len;
  // Normal vector to direction (ux, uy) is (-uy, ux): (-uy)*(x - px) + ux*(y - py) = 0
  const a = -uy;
  const b = ux;
  const c = -(a * px + b * py);
  const isVertical = Math.abs(ux) < 1e-9;
  const slope = isVertical ? null : uy / ux;
  return {
    status,
    point: [px, py],
    stdform: [c, a, b],
    p1: [px - ux, py - uy],
    p2: [px + ux, py + uy],
    isVertical,
    slope,
    evaluations,
    warnings,
  };
}

export function computeFunctionTangentOrNormal(
  f: ScalarFn,
  x0: number,
  kind: 'tangent' | 'normal'
): TangentNormalResult {
  const y0 = f(x0);
  if (y0 === null || !Number.isFinite(y0)) {
    return {
      status: 'invalid_domain',
      point: null,
      stdform: null,
      p1: null,
      p2: null,
      isVertical: false,
      slope: null,
      evaluations: 1,
      warnings: [`Function is undefined at x=${x0}.`],
    };
  }
  const d = differentiate1D(f, x0);
  if (d.value === null) {
    // Handle vertical tangent cleanly for cusp/vertical-tangent endpoint (e.g., sqrt(x) at x=0)
    if (d.classification === 'cusp_or_vertical_tangent') {
      const dirX = kind === 'tangent' ? 0 : 1;
      const dirY = kind === 'tangent' ? 1 : 0;
      return buildLineFromPointAndDirection(
        x0,
        y0,
        dirX,
        dirY,
        d.evaluations + 1,
        [...d.warnings, 'Vertical tangent / horizontal normal constructed via standard line form.'],
        'approximate'
      );
    }
    return {
      status: d.status,
      point: [x0, y0],
      stdform: null,
      p1: null,
      p2: null,
      isVertical: false,
      slope: null,
      evaluations: d.evaluations + 1,
      warnings: d.warnings,
    };
  }
  const dx = kind === 'tangent' ? 1 : -d.value;
  const dy = kind === 'tangent' ? d.value : 1;
  return buildLineFromPointAndDirection(x0, y0, dx, dy, d.evaluations + 1, d.warnings, d.status);
}

export function computeParametricTangentOrNormal(
  xFn: ScalarFn,
  yFn: ScalarFn,
  t0: number,
  kind: 'tangent' | 'normal'
): TangentNormalResult {
  const px = xFn(t0);
  const py = yFn(t0);
  if (px === null || py === null || !Number.isFinite(px) || !Number.isFinite(py)) {
    return {
      status: 'invalid_domain',
      point: null,
      stdform: null,
      p1: null,
      p2: null,
      isVertical: false,
      slope: null,
      evaluations: 2,
      warnings: [`Parametric curve is undefined at t=${t0}.`],
    };
  }
  const dx = differentiate1D(xFn, t0);
  const dy = differentiate1D(yFn, t0);
  const evals = dx.evaluations + dy.evaluations + 2;
  if (dx.value === null || dy.value === null) {
    return {
      status: 'singular',
      point: [px, py],
      stdform: null,
      p1: null,
      p2: null,
      isVertical: false,
      slope: null,
      evaluations: evals,
      warnings: [...dx.warnings, ...dy.warnings],
    };
  }
  const dirX = kind === 'tangent' ? dx.value : -dy.value;
  const dirY = kind === 'tangent' ? dy.value : dx.value;
  return buildLineFromPointAndDirection(px, py, dirX, dirY, evals, [...dx.warnings, ...dy.warnings]);
}

export function computePolarTangentOrNormal(
  rFn: ScalarFn,
  thetaRad: number,
  kind: 'tangent' | 'normal'
): TangentNormalResult {
  return computeParametricTangentOrNormal(
    (t) => {
      const r = rFn(t);
      return r !== null ? r * Math.cos(t) : null;
    },
    (t) => {
      const r = rFn(t);
      return r !== null ? r * Math.sin(t) : null;
    },
    thetaRad,
    kind
  );
}

/**
 * Compute regular tangent or normal line to an implicit curve F(x, y) = 0 at point (x0, y0).
 * Verifies point membership |F(x0, y0)| <= membershipTol and non-zero gradient ||grad F|| > 1e-9.
 */
export function computeImplicitTangentOrNormal(
  F: (x: number, y: number) => number | null,
  x0: number,
  y0: number,
  kind: 'tangent' | 'normal',
  membershipTol = 1e-3
): TangentNormalResult {
  const fVal = F(x0, y0);
  if (fVal === null || !Number.isFinite(fVal)) {
    return {
      status: 'invalid_domain',
      point: null,
      stdform: null,
      p1: null,
      p2: null,
      isVertical: false,
      slope: null,
      evaluations: 1,
      warnings: ['Implicit function is undefined at the specified point.'],
    };
  }

  const grad = gradient2D(F, x0, y0);
  const evals = grad.evaluations + 1;
  if (grad.fx === null || grad.fy === null || grad.norm === null || grad.status === 'singular') {
    return {
      status: 'singular',
      point: [x0, y0],
      stdform: null,
      p1: null,
      p2: null,
      isVertical: false,
      slope: null,
      evaluations: evals,
      warnings: grad.warnings.length > 0 ? grad.warnings : ['Singular point: gradient is zero or undefined.'],
    };
  }

  // Scale-aware on-curve check: |F(x0,y0)| / max(1, ||grad F||) <= membershipTol
  const distApprox = Math.abs(fVal) / Math.max(1, grad.norm);
  if (distApprox > membershipTol) {
    return {
      status: 'invalid_domain',
      point: [x0, y0],
      stdform: null,
      p1: null,
      p2: null,
      isVertical: false,
      slope: null,
      evaluations: evals,
      warnings: [
        `Point (${x0.toFixed(3)}, ${y0.toFixed(3)}) does not lie on the implicit curve (|F|/||∇F|| ≈ ${distApprox.toExponential(2)}).`,
      ],
    };
  }

  // Tangent direction is perpendicular to grad F = (Fx, Fy): (-Fy, Fx); normal direction is (Fx, Fy)
  const dirX = kind === 'tangent' ? -grad.fy : grad.fx;
  const dirY = kind === 'tangent' ? grad.fx : grad.fy;
  return buildLineFromPointAndDirection(x0, y0, dirX, dirY, evals, grad.warnings, grad.status);
}
