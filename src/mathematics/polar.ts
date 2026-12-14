/**
 * Pure Polar Coordinate Mathematics (Phase A2B & A2C).
 *
 * Conventions:
 * - Internal angles are stored and evaluated in RADIANS.
 * - Polar-to-Cartesian: x = r * cos(theta), y = r * sin(theta).
 *   Negative radii preserve the exact equivalence (r, theta) = (-r, theta + pi).
 * - Cartesian-to-Polar: r = hypot(x, y), theta = atan2(y, x).
 *   At the origin (r <= ORIGIN_EPS), theta is explicitly undefined (`angleDefined: false`).
 * - Canonical angle intervals:
 *   - 'signed': (-pi, pi]
 *   - 'unsigned': [0, 2*pi)
 */

export const TWO_PI = 2 * Math.PI;

export const POLAR_LIMITS = {
  ORIGIN_EPS: 1e-12,
  ZERO_RADIUS_EPS: 1e-11,
  MAX_DOMAIN_SPAN_RAD: 40 * Math.PI, // 20 full revolutions max
  MIN_SAMPLE_BUDGET: 32,
  DEFAULT_SAMPLE_BUDGET: 240,
  MAX_SAMPLES_PER_BRANCH: 1200,
  MAX_SUBDIVISION_DEPTH: 6,
  MAX_TOTAL_EVALS: 8000,
  MAX_RADIUS_MAGNITUDE: 1e6,
} as const;

export type AngleUnit = 'rad' | 'deg';
export type CanonicalAngleRange = 'signed' | 'unsigned';

export interface PolarCoordResult {
  ok: true;
  r: number;
  thetaRad: number | null;
  angleDefined: boolean;
  isExactOrigin: boolean;
  isNearOrigin: boolean;
}

export interface CartesianCoordResult {
  ok: true;
  x: number;
  y: number;
}

export interface CoordErrorResult {
  ok: false;
  message: string;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Normalize an angle in radians into either (-pi, pi] ('signed') or [0, 2*pi) ('unsigned').
 */
export function normalizeAngleRad(
  thetaRad: number,
  range: CanonicalAngleRange = 'unsigned'
): number {
  if (!Number.isFinite(thetaRad)) return NaN;
  let mod = thetaRad % TWO_PI;
  if (mod < 0) mod += TWO_PI;
  if (Math.abs(mod - TWO_PI) < 1e-14 || Math.abs(mod) < 1e-14) {
    mod = 0;
  }
  if (range === 'signed') {
    if (mod > Math.PI + 1e-14) {
      mod -= TWO_PI;
    }
    if (Math.abs(mod + Math.PI) < 1e-14) {
      mod = Math.PI;
    }
  }
  return mod === 0 ? 0 : mod;
}

/**
 * Convert polar coordinates (r, thetaRad) to Cartesian (x, y).
 * Preserves negative radii naturally: (-r, theta) === (r, theta + pi).
 */
export function polarToCartesian(
  r: number,
  thetaRad: number
): CartesianCoordResult | CoordErrorResult {
  if (!Number.isFinite(r) || !Number.isFinite(thetaRad)) {
    return { ok: false, message: 'Polar coordinates (r, theta) must be finite numbers.' };
  }
  const x = r * Math.cos(thetaRad);
  const y = r * Math.sin(thetaRad);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { ok: false, message: 'Cartesian conversion overflowed.' };
  }
  return {
    ok: true,
    x: Math.abs(x) < 1e-15 ? 0 : x,
    y: Math.abs(y) < 1e-15 ? 0 : y,
  };
}

/**
 * Convert Cartesian coordinates (x, y) to polar (r, thetaRad).
 * Distinguishes exact origin (x === 0 && y === 0 -> angleDefined: false) from
 * small representable nonzero points (0 < r <= ORIGIN_EPS -> angleDefined: true, isNearOrigin: true).
 */
export function cartesianToPolar(
  x: number,
  y: number,
  range: CanonicalAngleRange = 'unsigned'
): PolarCoordResult | CoordErrorResult {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { ok: false, message: 'Cartesian coordinates (x, y) must be finite numbers.' };
  }
  const r = Math.hypot(x, y);
  if (x === 0 && y === 0) {
    return {
      ok: true,
      r: 0,
      thetaRad: null,
      angleDefined: false,
      isExactOrigin: true,
      isNearOrigin: true,
    };
  }
  const raw = Math.atan2(y, x);
  return {
    ok: true,
    r,
    thetaRad: normalizeAngleRad(raw, range),
    angleDefined: true,
    isExactOrigin: false,
    isNearOrigin: r <= POLAR_LIMITS.ORIGIN_EPS,
  };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

/**
 * Format an angle in radians as a clean pi-fraction string (plain Unicode) for multiples of pi/12.
 */
export function formatPiFractionPlain(angleRad: number): string {
  const norm = normalizeAngleRad(angleRad, 'unsigned');
  const twelfths = Math.round((norm / Math.PI) * 12);
  if (Math.abs(norm - (twelfths * Math.PI) / 12) < 1e-6) {
    const nMod = ((twelfths % 24) + 24) % 24;
    if (nMod === 0) return '0';
    const g = gcd(nMod, 12);
    const num = nMod / g;
    const den = 12 / g;
    if (den === 1) return num === 1 ? 'π' : `${num}π`;
    return num === 1 ? `π/${den}` : `${num}π/${den}`;
  }
  return `${norm.toFixed(2)}`;
}

/**
 * Format an angle in radians as safe LaTeX pi-fraction for TikZ/KaTeX labels.
 */
export function formatPiFractionLatex(angleRad: number): string {
  const norm = normalizeAngleRad(angleRad, 'unsigned');
  const twelfths = Math.round((norm / Math.PI) * 12);
  if (Math.abs(norm - (twelfths * Math.PI) / 12) < 1e-6) {
    const nMod = ((twelfths % 24) + 24) % 24;
    if (nMod === 0) return '0';
    const g = gcd(nMod, 12);
    const num = nMod / g;
    const den = 12 / g;
    if (den === 1) return num === 1 ? '\\pi' : `${num}\\pi`;
    return num === 1 ? `\\frac{\\pi}{${den}}` : `\\frac{${num}\\pi}{${den}}`;
  }
  return norm.toFixed(2);
}

export function formatAngleLabel(angleRad: number, unit: AngleUnit): string {
  if (unit === 'deg') {
    const deg = Math.round(radToDeg(normalizeAngleRad(angleRad, 'unsigned')));
    return `${deg % 360}°`;
  }
  return formatPiFractionPlain(angleRad);
}
