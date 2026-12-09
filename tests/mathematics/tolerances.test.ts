import { describe, expect, it } from 'vitest';
import {
  EPS_ANG,
  approxEqual,
  computeCircumcenter,
  computeProjectionOnLine,
  distance2D,
  epsLen,
  isZeroVector,
  normalizedCross,
  normalizedDot,
  pointToLineDistance,
} from '../../src/geometry/validation/tolerances';

describe('Scale-aware numerical tolerances & Phase 0 PoC mathematical invariants', () => {
  it('computes circumcenter with equal distances to all vertices for reference triangle', () => {
    const res = computeCircumcenter(-3, -1, 4, -2, 1, 3);
    expect(res.status).toBe('defined');
    if (res.status !== 'defined') return;

    expect(res.x).toBeCloseTo(0.625, 12);
    expect(res.y).toBeCloseTo(-0.625, 12);

    const oa = distance2D(res.x, res.y, -3, -1);
    const ob = distance2D(res.x, res.y, 4, -2);
    const oc = distance2D(res.x, res.y, 1, 3);
    expect(Math.abs(oa - ob)).toBeLessThan(1e-12);
    expect(Math.abs(ob - oc)).toBeLessThan(1e-12);
  });

  it('maintains scale-aware accuracy at both 1e-5 micro and 1e6 macro scales', () => {
    for (const scale of [1e-5, 1, 1e6]) {
      const ax = -3 * scale;
      const ay = -1 * scale;
      const bx = 4 * scale;
      const by = -2 * scale;
      const cx = 1 * scale;
      const cy = 3 * scale;

      const res = computeCircumcenter(ax, ay, bx, by, cx, cy);
      expect(res.status).toBe('defined');
      if (res.status !== 'defined') continue;

      const oa = distance2D(res.x, res.y, ax, ay);
      const ob = distance2D(res.x, res.y, bx, by);
      const oc = distance2D(res.x, res.y, cx, cy);
      const tol = epsLen(oa) * 10;
      expect(Math.abs(oa - ob)).toBeLessThan(tol);
      expect(Math.abs(ob - oc)).toBeLessThan(tol);
    }
  });

  it('classifies exact collinear, near-collinear, and coincident vertices as degenerate', () => {
    // Exact collinear: midpoint of B(4,-2) and C(1,3) is (2.5, 0.5)
    const exact = computeCircumcenter(2.5, 0.5, 4, -2, 1, 3);
    expect(exact.status).toBe('degenerate');

    // Near-collinear perturbation of 1e-10
    const near = computeCircumcenter(2.5, 0.5 + 1e-10, 4, -2, 1, 3);
    expect(near.status).toBe('degenerate');

    // Coincident vertices
    const coincident = computeCircumcenter(4, -2, 4, -2, 1, 3);
    expect(coincident.status).toBe('degenerate');
  });

  it('verifies orthogonal projection foot lies on BC and altitude is perpendicular to BC', () => {
    const ax = -3;
    const ay = -1;
    const bx = 4;
    const by = -2;
    const cx = 1;
    const cy = 3;

    const foot = computeProjectionOnLine(ax, ay, bx, by, cx, cy);
    expect(foot.status).toBe('defined');
    if (foot.status !== 'defined') return;

    const distToBC = pointToLineDistance(foot.x, foot.y, bx, by, cx, cy);
    expect(distToBC).not.toBeNull();
    expect(distToBC!).toBeLessThan(1e-12);

    const cosTheta = normalizedDot(ax - foot.x, ay - foot.y, cx - bx, cy - by);
    expect(cosTheta).not.toBeNull();
    expect(Math.abs(cosTheta!)).toBeLessThan(EPS_ANG);
  });

  it('explicitly guards zero-length vectors without NaN or division by zero', () => {
    expect(isZeroVector(0, 0)).toBe(true);
    expect(normalizedDot(0, 0, 1, 0)).toBeNull();
    expect(normalizedCross(1, 0, 0, 0)).toBeNull();
    expect(computeProjectionOnLine(1, 2, 3, 3, 3, 3).status).toBe('degenerate');
    expect(pointToLineDistance(1, 2, 3, 3, 3, 3)).toBeNull();
    expect(approxEqual(NaN, 1)).toBe(false);
  });
});
