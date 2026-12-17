import { describe, expect, it } from 'vitest';
import {
  analyzeGeneralConic,
  eigenSymmetric2x2,
  evaluateQuadraticResidual,
  sampleGeneralConic,
  type ConicLineFeature,
} from '../../src/geometry/constructions/generalConic';
import {
  collectConicEquationSymbols,
  extractQuadraticFromEquation,
  type QuadraticCoefficients,
} from '../../src/mathematics/quadraticPolynomial';

function dist(a: readonly [number, number], b: readonly [number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function distPointToLine(p: readonly [number, number], line: ConicLineFeature): number {
  const [a, b, c] = line.stdform;
  return Math.abs(a * p[0] + b * p[1] + c) / Math.hypot(a, b);
}

/** Deterministic PRNG (Mulberry32) */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Independently transform canonical conic coefficients (A0, B0, C0, D0, E0, F0) in (u, v)
 * via rigid motion: u = c*(x-h) + s*(y-k), v = -s*(x-h) + c*(y-k), then scale by `scale`.
 * (Optionally reflects v -> -v if `reflect` is true.)
 */
function rigidTransformQuadratic(
  base: QuadraticCoefficients,
  theta: number,
  h: number,
  k: number,
  scale: number,
  reflect = false
): QuadraticCoefficients {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const r = reflect ? -1 : 1;
  // u = ux*x + uy*y + u0, v = vx*x + vy*y + v0
  const ux = c;
  const uy = s;
  const u0 = -(c * h + s * k);
  const vx = -r * s;
  const vy = r * c;
  const v0 = -r * (-s * h + c * k);

  const { A: a0, B: b0, C: c0, D: d0, E: e0, F: f0 } = base;
  const A = a0 * ux * ux + b0 * ux * vx + c0 * vx * vx;
  const B = 2 * a0 * ux * uy + b0 * (ux * vy + uy * vx) + 2 * c0 * vx * vy;
  const C = a0 * uy * uy + b0 * uy * vy + c0 * vy * vy;
  const D = 2 * a0 * ux * u0 + b0 * (ux * v0 + u0 * vx) + 2 * c0 * vx * v0 + d0 * ux + e0 * vx;
  const E = 2 * a0 * uy * u0 + b0 * (uy * v0 + u0 * vy) + 2 * c0 * vy * v0 + d0 * uy + e0 * vy;
  const F = a0 * u0 * u0 + b0 * u0 * v0 + c0 * v0 * v0 + d0 * u0 + e0 * v0 + f0;

  return {
    A: A * scale,
    B: B * scale,
    C: C * scale,
    D: D * scale,
    E: E * scale,
    F: F * scale,
  };
}

describe('Phase A1C: Structural AST Quadratic Polynomial Extraction', () => {
  it('extracts exact coefficients from expanded, factorized, translated, and parametric equations', () => {
    const r1 = extractQuadraticFromEquation('5*x^2 + 6*x*y + 5*y^2 = 8');
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.coeffs).toEqual({ A: 5, B: 6, C: 5, D: 0, E: 0, F: -8 });
      expect(r1.degree).toBe(2);
    }

    const r2 = extractQuadraticFromEquation('(x - y)^2 - 4*(x + y) = 0');
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.coeffs).toEqual({ A: 1, B: -2, C: 1, D: -4, E: -4, F: 0 });
    }

    const r3 = extractQuadraticFromEquation('(x - 2)^2 / 4 + (y + 1)^2 / 9 = 1');
    expect(r3.ok).toBe(true);
    if (r3.ok) {
      expect(r3.coeffs.A).toBeCloseTo(0.25, 12);
      expect(r3.coeffs.B).toBeCloseTo(0, 12);
      expect(r3.coeffs.C).toBeCloseTo(1 / 9, 12);
      expect(r3.coeffs.D).toBeCloseTo(-1, 12);
      expect(r3.coeffs.E).toBeCloseTo(2 / 9, 12);
      expect(r3.coeffs.F).toBeCloseTo(1 + 1 / 9 - 1, 12);
    }

    // Parametric slider variables + trig constants
    const r4 = extractQuadraticFromEquation('x^2 + k*x*y + cos(theta)*y^2 = r^2', {
      variables: { k: 3, theta: 0, r: 2 },
    });
    expect(r4.ok).toBe(true);
    if (r4.ok) {
      expect(r4.coeffs).toEqual({ A: 1, B: 3, C: 1, D: 0, E: 0, F: -4 });
      expect(r4.referencedSymbols.sort()).toEqual(['k', 'r', 'theta']);
    }

    expect(collectConicEquationSymbols('x^2 + k*x*y + y^2 = r^2').sort()).toEqual(['k', 'r']);
  });

  it('conservatively rejects higher-degree terms, non-polynomials, variable denominators, and inequalities', () => {
    const cubic = extractQuadraticFromEquation('x^3 + y^2 = 1');
    expect(cubic.ok).toBe(false);
    if (!cubic.ok) expect(cubic.code).toBe('degree_exceeds_two');

    const mixedCubic = extractQuadraticFromEquation('x^2 * y = 1');
    expect(mixedCubic.ok).toBe(false);
    if (!mixedCubic.ok) expect(mixedCubic.code).toBe('degree_exceeds_two');

    const trigVar = extractQuadraticFromEquation('sin(x) + y = 0');
    expect(trigVar.ok).toBe(false);
    if (!trigVar.ok) expect(trigVar.code).toBe('non_polynomial');

    const varDiv = extractQuadraticFromEquation('1 / x + y = 1');
    expect(varDiv.ok).toBe(false);
    if (!varDiv.ok) expect(varDiv.code).toBe('non_polynomial');

    const zeroDiv = extractQuadraticFromEquation('x^2 / 0 = 1');
    expect(zeroDiv.ok).toBe(false);
    if (!zeroDiv.ok) expect(zeroDiv.code).toBe('division_by_zero');

    const ineq = extractQuadraticFromEquation('x^2 + y^2 <= 4');
    expect(ineq.ok).toBe(false);

    const multiEq = extractQuadraticFromEquation('x = y = 1');
    expect(multiEq.ok).toBe(false);
  });
});

describe('Phase A1D–A1F: 2x2 Eigensolver, 11+1 Conic Classification & Geometric Definitions', () => {
  it('computes orthonormal right-handed eigenvectors with near-machine-precision residuals', () => {
    const eig = eigenSymmetric2x2(5, 3, 5); // 5x^2 + 6xy + 5y^2
    expect(eig.values[0]).toBeCloseTo(8, 12);
    expect(eig.values[1]).toBeCloseTo(2, 12);
    expect(eig.hasRepeated).toBe(false);
    const [v1, v2] = eig.vectors;
    expect(Math.hypot(v1[0], v1[1])).toBeCloseTo(1, 12);
    expect(Math.hypot(v2[0], v2[1])).toBeCloseTo(1, 12);
    expect(v1[0] * v2[0] + v1[1] * v2[1]).toBeCloseTo(0, 12);
    expect(v1[0] * v2[1] - v1[1] * v2[0]).toBeCloseTo(1, 12);
    // Q*v1 = lambda1*v1
    expect(5 * v1[0] + 3 * v1[1] - eig.values[0] * v1[0]).toBeCloseTo(0, 12);
    expect(3 * v1[0] + 5 * v1[1] - eig.values[0] * v1[1]).toBeCloseTo(0, 12);
  });

  it('classifies all 11 conic types accurately and discloses repeated eigenvalues / near-degeneracy', () => {
    // 1. Circle: (x - 2)^2 + (y + 3)^2 = 16
    const cir = analyzeGeneralConic({ A: 1, B: 0, C: 1, D: -4, E: 6, F: -3 });
    expect(cir.classification).toBe('circle');
    expect(cir.hasRepeatedEigenvalues).toBe(true);
    expect(cir.center?.[0]).toBeCloseTo(2, 10);
    expect(cir.center?.[1]).toBeCloseTo(-3, 10);
    expect(cir.radius).toBeCloseTo(4, 10);
    expect(cir.eccentricity).toBe(0);
    expect(cir.directrices).toHaveLength(0);
    expect(cir.area).toBeCloseTo(16 * Math.PI, 8);

    // 2. Rotated Ellipse: 5x^2 + 6xy + 5y^2 = 8 -> u^2/4 + v^2 = 1
    const ell = analyzeGeneralConic({ A: 5, B: 6, C: 5, D: 0, E: 0, F: -8 });
    expect(ell.classification).toBe('ellipse');
    expect(ell.center?.[0]).toBeCloseTo(0, 10);
    expect(ell.center?.[1]).toBeCloseTo(0, 10);
    expect(ell.semiMajor).toBeCloseTo(2, 10);
    expect(ell.semiMinor).toBeCloseTo(1, 10);
    expect(ell.eccentricity).toBeCloseTo(Math.sqrt(3) / 2, 10);
    expect(ell.area).toBeCloseTo(2 * Math.PI, 8);
    expect(ell.foci).toHaveLength(2);
    expect(ell.directrices).toHaveLength(2);

    // 3. Rotated Hyperbola: xy = 1
    const hyp = analyzeGeneralConic({ A: 0, B: 1, C: 0, D: 0, E: 0, F: -1 });
    expect(hyp.classification).toBe('hyperbola');
    expect(hyp.semiMajor).toBeCloseTo(Math.SQRT2, 10);
    expect(hyp.semiMinor).toBeCloseTo(Math.SQRT2, 10);
    expect(hyp.eccentricity).toBeCloseTo(Math.SQRT2, 10);
    expect(hyp.asymptotes).toHaveLength(2);
    expect(hyp.foci).toHaveLength(2);

    // 4. Rotated Parabola: (x - y)^2 - 4(x + y) = 0
    const par = analyzeGeneralConic({ A: 1, B: -2, C: 1, D: -4, E: -4, F: 0 });
    expect(par.classification).toBe('parabola');
    expect(par.vertex?.[0]).toBeCloseTo(0, 10);
    expect(par.vertex?.[1]).toBeCloseTo(0, 10);
    expect(par.focalParameter).toBeCloseTo(Math.SQRT2 / 2, 10); // u^2 = 4pv: (x-y)^2/2 = 2sqrt(2)*(x+y)/sqrt(2) => 4p = 2sqrt(2) => p = sqrt(2)/2
    expect(par.eccentricity).toBe(1);
    expect(par.foci).toHaveLength(1);
    expect(par.directrices).toHaveLength(1);

    // 5. Intersecting lines: x^2 - y^2 = 0
    const il = analyzeGeneralConic({ A: 1, B: 0, C: -1, D: 0, E: 0, F: 0 });
    expect(il.classification).toBe('intersecting_lines');
    expect(il.degenerateLines).toHaveLength(2);

    // 6. Parallel lines: (x + y)^2 = 4
    const pl = analyzeGeneralConic({ A: 1, B: 2, C: 1, D: 0, E: 0, F: -4 });
    expect(pl.classification).toBe('parallel_lines');
    expect(pl.degenerateLines).toHaveLength(2);

    // 7. Repeated line: (2x - y + 1)^2 = 0
    const rl = analyzeGeneralConic({ A: 4, B: -4, C: 1, D: 4, E: -2, F: 1 });
    expect(rl.classification).toBe('repeated_line');
    expect(rl.degenerateLines).toHaveLength(1);

    // 8. Single line: 3x - 4y + 5 = 0
    const sl = analyzeGeneralConic({ A: 0, B: 0, C: 0, D: 3, E: -4, F: 5 });
    expect(sl.classification).toBe('single_line');
    expect(sl.rankQ).toBe(0);
    expect(sl.degenerateLines).toHaveLength(1);

    // 9. Single point: (x - 1)^2 + 4(y + 2)^2 = 0
    const sp = analyzeGeneralConic({ A: 1, B: 0, C: 4, D: -2, E: 16, F: 17 });
    expect(sp.classification).toBe('single_point');
    expect(sp.center?.[0]).toBeCloseTo(1, 10);
    expect(sp.center?.[1]).toBeCloseTo(-2, 10);

    // 10. Empty set: x^2 + y^2 + 1 = 0, and 5 = 0
    expect(analyzeGeneralConic({ A: 1, B: 0, C: 1, D: 0, E: 0, F: 1 }).classification).toBe('empty_set');
    expect(analyzeGeneralConic({ A: 0, B: 0, C: 0, D: 0, E: 0, F: 5 }).classification).toBe('empty_set');

    // 11. Entire plane: 0 = 0
    expect(analyzeGeneralConic({ A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 }).classification).toBe('entire_plane');

    // 12. Near-degenerate confidence disclosure
    const nearDeg = analyzeGeneralConic({ A: 1, B: 0, C: -1, D: 0, E: 0, F: 1e-7 });
    expect(nearDeg.confidence).toBe('uncertain_near_degenerate');
    expect(nearDeg.warnings.length).toBeGreaterThan(0);
  });

  it('verifies sampled rotated ellipse, hyperbola, and parabola against independent geometric definitions', () => {
    const bbox: [number, number, number, number] = [-10, 10, 10, -10];

    // Rotated ellipse: d(P, F1) + d(P, F2) = 2a
    const ell = analyzeGeneralConic({ A: 5, B: 6, C: 5, D: 0, E: 0, F: -8 });
    const ellSamples = sampleGeneralConic(ell, bbox, 120);
    expect(ellSamples).toHaveLength(1);
    expect(ellSamples[0]!.length).toBeGreaterThan(60);
    for (const p of ellSamples[0]!) {
      expect(Math.abs(evaluateQuadraticResidual(ell.originalCoefficients, p[0], p[1]))).toBeLessThan(1e-10);
      const sumDist = dist(p, ell.foci[0]!) + dist(p, ell.foci[1]!);
      expect(Math.abs(sumDist - 2 * ell.semiMajor!)).toBeLessThan(1e-10);
    }

    // Rotated hyperbola: |d(P, F1) - d(P, F2)| = 2a, two disjoint branches
    const hyp = analyzeGeneralConic({ A: 0, B: 1, C: 0, D: 0, E: 0, F: -1 });
    const hypSamples = sampleGeneralConic(hyp, bbox, 120);
    expect(hypSamples).toHaveLength(2);
    for (const branch of hypSamples) {
      expect(branch.length).toBeGreaterThan(20);
      for (const p of branch) {
        expect(Math.abs(evaluateQuadraticResidual(hyp.originalCoefficients, p[0], p[1]))).toBeLessThan(1e-10);
        const diffDist = Math.abs(dist(p, hyp.foci[0]!) - dist(p, hyp.foci[1]!));
        expect(Math.abs(diffDist - 2 * hyp.semiMajor!)).toBeLessThan(1e-10);
      }
    }

    // Rotated parabola: d(P, F) = d(P, directrix)
    const par = analyzeGeneralConic({ A: 1, B: -2, C: 1, D: -4, E: -4, F: 0 });
    const parSamples = sampleGeneralConic(par, bbox, 180);
    expect(parSamples).toHaveLength(1);
    expect(parSamples[0]!.length).toBeGreaterThanOrEqual(15);
    for (const p of parSamples[0]!) {
      expect(Math.abs(evaluateQuadraticResidual(par.originalCoefficients, p[0], p[1]))).toBeLessThan(1e-10);
      const dFocus = dist(p, par.foci[0]!);
      const dDir = distPointToLine(p, par.directrices[0]!);
      expect(Math.abs(dFocus - dDir)).toBeLessThan(1e-10);
    }
  });

  it('passes 240 seeded metamorphic invariance scenarios across rigid motions, reflections, and scale changes', () => {
    const rng = mulberry32(20261101);
    const bbox: [number, number, number, number] = [-20, 20, 20, -20];

    let maxResidual = 0;
    let maxMetricErr = 0;
    let totalCases = 0;

    // 60 ellipses, 60 hyperbolas, 60 parabolas, 60 circles/degenerates = 240 cases
    for (let i = 0; i < 60; i++) {
      const theta = (rng() - 0.5) * 2 * Math.PI;
      const h = (rng() - 0.5) * 8;
      const k = (rng() - 0.5) * 8;
      const sign = rng() < 0.5 ? -1 : 1;
      const scale = sign * Math.pow(10, (rng() - 0.5) * 6); // 1e-3 .. 1e3
      const reflect = rng() < 0.5;

      // 1. Ellipse
      const a = 1.5 + rng() * 3.5;
      const b = 0.5 + rng() * (a - 0.7);
      const ellCoeffs = rigidTransformQuadratic(
        { A: 1 / (a * a), B: 0, C: 1 / (b * b), D: 0, E: 0, F: -1 },
        theta,
        h,
        k,
        scale,
        reflect
      );
      const ell = analyzeGeneralConic(ellCoeffs);
      expect(ell.classification).toBe('ellipse');
      maxMetricErr = Math.max(
        maxMetricErr,
        Math.abs(ell.semiMajor! - a),
        Math.abs(ell.semiMinor! - b),
        Math.hypot(ell.center![0] - h, ell.center![1] - k)
      );
      const ellPts = sampleGeneralConic(ell, bbox, 40);
      for (const br of ellPts) {
        for (const p of br) {
          maxResidual = Math.max(maxResidual, Math.abs(evaluateQuadraticResidual(ell.normalizedCoefficients, p[0], p[1])));
        }
      }
      totalCases++;

      // 2. Hyperbola
      const ha = 0.8 + rng() * 2.5;
      const hb = 0.8 + rng() * 2.5;
      const hypCoeffs = rigidTransformQuadratic(
        { A: 1 / (ha * ha), B: 0, C: -1 / (hb * hb), D: 0, E: 0, F: -1 },
        theta,
        h,
        k,
        scale,
        reflect
      );
      const hyp = analyzeGeneralConic(hypCoeffs);
      expect(hyp.classification).toBe('hyperbola');
      maxMetricErr = Math.max(
        maxMetricErr,
        Math.abs(hyp.semiMajor! - ha),
        Math.abs(hyp.semiMinor! - hb),
        Math.hypot(hyp.center![0] - h, hyp.center![1] - k)
      );
      totalCases++;

      // 3. Parabola: u^2 = 4*p*v
      const pVal = 0.4 + rng() * 2.5;
      const parCoeffs = rigidTransformQuadratic(
        { A: 1, B: 0, C: 0, D: 0, E: -4 * pVal, F: 0 },
        theta,
        h,
        k,
        scale,
        reflect
      );
      const par = analyzeGeneralConic(parCoeffs);
      expect(par.classification).toBe('parabola');
      maxMetricErr = Math.max(
        maxMetricErr,
        Math.abs(par.focalParameter! - pVal),
        Math.hypot(par.vertex![0] - h, par.vertex![1] - k)
      );
      totalCases++;

      // 4. Circle (even) / Intersecting lines (odd)
      if (i % 2 === 0) {
        const rad = 0.6 + rng() * 4;
        const cirCoeffs = rigidTransformQuadratic(
          { A: 1, B: 0, C: 1, D: 0, E: 0, F: -rad * rad },
          theta,
          h,
          k,
          scale,
          reflect
        );
        const cir = analyzeGeneralConic(cirCoeffs);
        expect(cir.classification).toBe('circle');
        maxMetricErr = Math.max(
          maxMetricErr,
          Math.abs(cir.radius! - rad),
          Math.hypot(cir.center![0] - h, cir.center![1] - k)
        );
      } else {
        const ilCoeffs = rigidTransformQuadratic(
          { A: 1, B: 0, C: -2, D: 0, E: 0, F: 0 },
          theta,
          h,
          k,
          scale,
          reflect
        );
        const il = analyzeGeneralConic(ilCoeffs);
        expect(il.classification).toBe('intersecting_lines');
        expect(il.degenerateLines).toHaveLength(2);
      }
      totalCases++;
    }

    expect(totalCases).toBe(240);
    expect(maxMetricErr).toBeLessThan(1e-7);
    expect(maxResidual).toBeLessThan(1e-9);
    console.log(
      `[Phase A1 Metamorphic Suite] seed=20261101 cases=${totalCases} maxMetricErr=${maxMetricErr.toExponential(3)} maxNormalizedResidual=${maxResidual.toExponential(3)}`
    );
  });

  it('A2A hardening: handles extreme representable scales (1e-100, 1e100), mixed magnitudes, and continuous rotation stability', () => {
    // 1. Extreme uniform scales: 1e-100 and 1e100 must not underflow/overflow after normalization
    for (const s of [1e-100, 1e100]) {
      const ell = analyzeGeneralConic({ A: 5 * s, B: 6 * s, C: 5 * s, D: 0, E: 0, F: -8 * s });
      expect(ell.classification).toBe('ellipse');
      expect(ell.semiMajor).toBeCloseTo(2, 10);
      expect(ell.semiMinor).toBeCloseTo(1, 10);
      expect(ell.foci).toHaveLength(2);
    }

    // 2. Mixed-magnitude well-conditioned ellipse (ratio 1e4) vs near-rank-deficient (ratio 1e8)
    const anisotropic = analyzeGeneralConic({ A: 1, B: 0, C: 1e-4, D: 0, E: 0, F: -1 });
    expect(anisotropic.classification).toBe('ellipse');
    expect(anisotropic.semiMajor).toBeCloseTo(100, 8);
    expect(anisotropic.semiMinor).toBeCloseTo(1, 8);

    const nearRankDef = analyzeGeneralConic({ A: 1, B: 0, C: 1e-7, D: 0, E: 0, F: -1 });
    expect(nearRankDef.confidence).toBe('uncertain_near_degenerate');
    expect(nearRankDef.conditionNumber).toBeGreaterThan(1e6);

    // 3. Circle explicitly discloses non-unique principal-axis basis
    const cir = analyzeGeneralConic({ A: 3, B: 0, C: 3, D: -6, E: 12, F: 3 });
    expect(cir.classification).toBe('circle');
    expect(cir.hasRepeatedEigenvalues).toBe(true);
    expect(cir.principalDirections).toHaveLength(0);

    // 4. Continuous rotation sweep (0 -> pi/2): semi-axes and focal distance remain invariant
    for (let step = 0; step <= 12; step++) {
      const theta = (step / 12) * (Math.PI / 2);
      const coeffs = rigidTransformQuadratic(
        { A: 1 / 9, B: 0, C: 1 / 4, D: 0, E: 0, F: -1 },
        theta,
        1.5,
        -0.5,
        1,
        false
      );
      const res = analyzeGeneralConic(coeffs);
      expect(res.classification).toBe('ellipse');
      expect(res.semiMajor).toBeCloseTo(3, 10);
      expect(res.semiMinor).toBeCloseTo(2, 10);
      expect(dist(res.foci[0]!, res.foci[1]!)).toBeCloseTo(2 * Math.sqrt(5), 10);
    }
  });
});
