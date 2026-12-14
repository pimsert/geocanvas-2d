/**
 * Shared types, result states, and hard resource budgets for ThaiGeo Studio's
 * pure TypeScript numerical calculus engine (Phase A5B / A5V).
 *
 * Strictly independent of React, JSXGraph, DOM, and Zustand.
 */

export type NumericalStatus =
  | 'converged'
  | 'approximate'
  | 'budget_exhausted'
  | 'invalid_domain'
  | 'divergent_or_suspected_divergent'
  | 'singular'
  | 'unsupported'
  | 'uncertain';

export type QuadratureMethod = 'midpoint' | 'trapezoid' | 'simpson' | 'adaptive_simpson';

export const NUMERICAL_LIMITS = {
  MIN_TOL: 1e-10,
  MAX_TOL: 1e-1,
  DEFAULT_ABS_TOL: 1e-6,
  DEFAULT_REL_TOL: 1e-6,
  MIN_SUBDIVISIONS: 2,
  MAX_SUBDIVISIONS: 400,
  DEFAULT_SUBDIVISIONS: 24,
  MAX_QUAD_EVALS: 8000,
  MAX_ADAPTIVE_DEPTH: 14,
  MAX_INTERVAL_SPAN: 1e4,
  MAX_ROOT_SCAN_STEPS: 320,
  MAX_BRENT_ITERS: 64,
  MAX_NEWTON_ITERS: 32,
  MAX_ROOTS: 32,
  MAX_INTERSECTIONS: 24,
  MAX_REGION_EVALS: 80000,
  MAX_VIZ_POLYGONS: 120,
} as const;

export function clampTolerance(raw: number | undefined, fallback: number): number {
  if (raw === undefined || !Number.isFinite(raw)) return fallback;
  return Math.max(NUMERICAL_LIMITS.MIN_TOL, Math.min(NUMERICAL_LIMITS.MAX_TOL, raw));
}

export function clampSubdivisions(raw: number | undefined, fallback: number): number {
  if (raw === undefined || !Number.isFinite(raw)) return fallback;
  return Math.max(
    NUMERICAL_LIMITS.MIN_SUBDIVISIONS,
    Math.min(NUMERICAL_LIMITS.MAX_SUBDIVISIONS, Math.round(raw))
  );
}
