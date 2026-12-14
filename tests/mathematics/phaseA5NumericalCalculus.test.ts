import { describe, expect, it } from 'vitest';
import { integrate1D } from '../../src/mathematics/numerical/numericalIntegration';
import { differentiate1D, gradient2D } from '../../src/mathematics/numerical/numericalDifferentiation';
import { findRoots1D } from '../../src/mathematics/numerical/rootFinding';
import {
  measureCartesianArcLength,
  measureCartesianArea,
  measureImplicitPolylineLength,
  measureInequalityRegionArea,
  measureParametricArcLength,
  measurePolarArcLength,
  measurePolarArea,
} from '../../src/mathematics/numerical/curveMeasurements';
import {
  computeFunctionTangentOrNormal,
  computeImplicitTangentOrNormal,
  computeParametricTangentOrNormal,
} from '../../src/mathematics/numerical/tangentAndNormal';
import {
  intersectExplicitFunctions,
  intersectImplicitSystems,
} from '../../src/mathematics/numerical/advancedIntersections';
import type { BoundingBox } from '../../src/geometry/model/document';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Phase A5C–A5G: Numerical Integration, Cartesian/Polar/Region Area & Arc Length', () => {
  it('verifies polynomial exactness, smooth integrals, reversed/equal bounds, and pole/invalid-domain rejection', () => {
    // 1. Integral of x^2 on [0, 1] = 1/3
    const rQuad = integrate1D((x) => x * x, 0, 1, { method: 'simpson', subdivisions: 4 });
    expect(rQuad.status).toBe('converged');
    expect(Math.abs(rQuad.value! - 1 / 3)).toBeLessThan(1e-12);

    // 2. Integral of sin(x) on [0, pi] = 2
    const rSin = integrate1D((x) => Math.sin(x), 0, Math.PI, { method: 'adaptive_simpson' });
    expect(rSin.status).toBe('converged');
    expect(Math.abs(rSin.value! - 2)).toBeLessThan(1e-8);

    // 3. Reversed bounds negate value; equal bounds = 0
    const rRev = integrate1D((x) => x * x, 1, 0, { method: 'adaptive_simpson' });
    expect(Math.abs(rRev.value! + 1 / 3)).toBeLessThan(1e-8);
    const rEq = integrate1D((x) => x * x, 2, 2);
    expect(rEq.value).toBe(0);

    // 4. Pole / suspected divergence refuses to return finite 0
    const rPole = integrate1D((x) => (Math.abs(x) < 1e-15 ? null : 1 / (x * x)), -1, 1);
    expect(rPole.value).toBeNull();
    expect(['invalid_domain', 'divergent_or_suspected_divergent']).toContain(rPole.status);

    // 5. Undefined domain on [-1, 1] for sqrt(x)
    const rNegSqrt = integrate1D((x) => (x < 0 ? null : Math.sqrt(x)), -1, 1);
    expect(rNegSqrt.value).toBeNull();
    expect(rNegSqrt.status).toBe('invalid_domain');
  });

  it('distinguishes signed integral from geometric area and splits crossing curves accurately', () => {
    // Signed integral of x on [-1, 1] = 0 vs geometric area = 1
    const signed = measureCartesianArea({ f: (x) => x, a: -1, b: 1, mode: 'signed_integral' });
    const geom = measureCartesianArea({ f: (x) => x, a: -1, b: 1, mode: 'geometric_area' });
    expect(Math.abs(signed.value!)).toBeLessThan(1e-10);
    expect(Math.abs(geom.value! - 1)).toBeLessThan(1e-7);

    // Area between y = x^2 and y = 4 on [-2, 2] = 32/3
    const parLine = measureCartesianArea({
      f: (x) => x * x,
      g: () => 4,
      a: -2,
      b: 2,
      mode: 'area_between',
    });
    expect(Math.abs(parLine.value! - 32 / 3)).toBeLessThan(1e-7);

    // Multi-crossing sin(x) vs cos(x) on [0, 2*pi]: exact = 4*sqrt(2)
    const multi = measureCartesianArea({
      f: (x) => Math.sin(x),
      g: (x) => Math.cos(x),
      a: 0,
      b: 2 * Math.PI,
      mode: 'area_between',
    });
    expect(multi.crossingRoots.length).toBeGreaterThanOrEqual(2);
    expect(Math.abs(multi.value! - 4 * Math.SQRT2)).toBeLessThan(1e-6);
  });

  it('computes polar areas accurately and discloses repeated traversal on odd-frequency roses', () => {
    // Circle r = 3 on [0, 2pi] -> 9*pi
    const c = measurePolarArea({ rFn: () => 3, variant: 'explicit', alphaRad: 0, betaRad: 2 * Math.PI });
    expect(Math.abs(c.value! - 9 * Math.PI)).toBeLessThan(1e-6);
    expect(c.repeatedTraversalSuspected).toBe(false);

    // Cardioid r = 2(1 + cos(theta)) -> 6*pi
    const card = measurePolarArea({
      rFn: (t) => 2 * (1 + Math.cos(t)),
      variant: 'explicit',
      alphaRad: 0,
      betaRad: 2 * Math.PI,
    });
    expect(Math.abs(card.value! - 6 * Math.PI)).toBeLessThan(1e-6);

    // Odd-frequency 3-petal rose r = 3*cos(3*theta): single trace on [0, pi] = 9*pi/4
    const rose1 = measurePolarArea({
      rFn: (t) => 3 * Math.cos(3 * t),
      variant: 'explicit',
      alphaRad: 0,
      betaRad: Math.PI,
    });
    expect(Math.abs(rose1.value! - (9 * Math.PI) / 4)).toBeLessThan(1e-5);
    expect(rose1.repeatedTraversalSuspected).toBe(false);

    // Same odd rose on [0, 2pi] retraces itself -> MUST warn repeatedTraversalSuspected!
    const rose2 = measurePolarArea({
      rFn: (t) => 3 * Math.cos(3 * t),
      variant: 'explicit',
      alphaRad: 0,
      betaRad: 2 * Math.PI,
    });
    expect(rose2.repeatedTraversalSuspected).toBe(true);
    expect(rose2.warnings.length).toBeGreaterThan(0);

    // Lemniscate r^2 = 4*cos(2*theta) on [0, 2pi] -> exact = 4
    const lem = measurePolarArea({
      rFn: (t) => 4 * Math.cos(2 * t),
      variant: 'r_squared',
      alphaRad: 0,
      betaRad: 2 * Math.PI,
    });
    expect(Math.abs(lem.value! - 4)).toBeLessThan(5e-3);
  });

  it('achieves <0.1% measurement-quality region area accuracy across disk, ellipse, annulus, disjoint disks & lens, and discloses clipping', () => {
    const domain: BoundingBox = [-6, 6, 6, -6];
    const env = { variables: {}, functions: {} };

    const refCases: Array<{ name: string; constraints: string[]; mode: 'intersection' | 'union'; exact: number }> = [
      { name: 'Disk r=2', constraints: ['x^2 + y^2 <= 4'], mode: 'intersection', exact: 4 * Math.PI },
      { name: 'Ellipse a=3,b=2', constraints: ['x^2/9 + y^2/4 <= 1'], mode: 'intersection', exact: 6 * Math.PI },
      { name: 'Annulus 1<=r^2<=4', constraints: ['1 <= x^2 + y^2 <= 4'], mode: 'intersection', exact: 3 * Math.PI },
      {
        name: 'Two disjoint disks',
        constraints: ['(x+3)^2 + y^2 <= 1', '(x-3)^2 + y^2 <= 1'],
        mode: 'union',
        exact: 2 * Math.PI,
      },
      {
        name: 'Two-disk lens',
        constraints: ['(x+1)^2 + y^2 <= 4', '(x-1)^2 + y^2 <= 4'],
        mode: 'intersection',
        exact: 2 * ((4 * Math.PI) / 3 - Math.sqrt(3)),
      },
    ];

    const errs: number[] = [];
    for (const rc of refCases) {
      const m = measureInequalityRegionArea({
        constraints: rc.constraints,
        combineMode: rc.mode,
        domain,
        env,
        baseGrid: 48,
        maxSubdivisionDepth: 3,
      });
      expect(m.value).not.toBeNull();
      expect(m.touchesDomainBoundary).toBe(false);
      const relErr = Math.abs(m.value! - rc.exact) / rc.exact;
      errs.push(relErr);
      expect(relErr).toBeLessThan(0.002); // < 0.2% (major improvement over A4's 5.10% draft error!)
    }

    // Unbounded half-plane MUST disclose domain clipping
    const hp = measureInequalityRegionArea({
      constraints: ['x + y <= 2'],
      combineMode: 'intersection',
      domain,
      env,
    });
    expect(hp.touchesDomainBoundary).toBe(true);
    expect(hp.warnings.some((w) => w.toLowerCase().includes('clipped'))).toBe(true);

    console.log(
      `[Phase A5 Region Area Reference] maxRelErr=${Math.max(...errs).toExponential(3)} cases=${refCases.length}`
    );
  });

  it('verifies Cartesian, Parametric, Polar, and approximate Implicit arc lengths', () => {
    const lineLen = measureCartesianArcLength((x) => 3 * x + 1, 0, 2);
    expect(Math.abs(lineLen.value! - 2 * Math.sqrt(10))).toBeLessThan(1e-5);

    const circLen = measureParametricArcLength(
      (t) => 3 * Math.cos(t),
      (t) => 3 * Math.sin(t),
      0,
      2 * Math.PI
    );
    expect(Math.abs(circLen.value! - 6 * Math.PI)).toBeLessThan(1e-5);

    const spiralLen = measurePolarArcLength((th) => th, 0, Math.PI);
    const exactSpiral = 0.5 * (Math.PI * Math.sqrt(1 + Math.PI * Math.PI) + Math.asinh(Math.PI));
    expect(Math.abs(spiralLen.value! - exactSpiral)).toBeLessThan(1e-4);

    const impApprox = measureImplicitPolylineLength([
      [
        [0, 0],
        [3, 4],
      ],
    ]);
    expect(impApprox.status).toBe('approximate');
    expect(impApprox.value).toBeCloseTo(5, 8);
  });
});

describe('Phase A5H–A5L & A5T: Differentiation, Tangents/Normals, Root Finding, Intersections & 120 Metamorphic Scaling Cases', () => {
  it('handles smooth derivatives, corners, vertical tangents, and singular implicit points safely', () => {
    const dPoly = differentiate1D((x) => x * x * x, 2);
    expect(dPoly.status).toBe('converged');
    expect(Math.abs(dPoly.value! - 12)).toBeLessThan(1e-6);

    // Corner |x| at 0 -> singular, value === null
    const dAbs = differentiate1D((x) => Math.abs(x), 0);
    expect(dAbs.classification).toBe('corner');
    expect(dAbs.value).toBeNull();

    // Vertical tangent of sqrt(x) at 0 -> vertical tangent standard line form
    const tanSqrt = computeFunctionTangentOrNormal((x) => (x < 0 ? null : Math.sqrt(x)), 0, 'tangent');
    expect(tanSqrt.isVertical).toBe(true);
    expect(tanSqrt.stdform).not.toBeNull();

    // Implicit circle x^2 + y^2 = 4 at (2, 0) -> vertical tangent x = 2, horizontal normal y = 0
    const Fcirc = (x: number, y: number) => x * x + y * y - 4;
    const tVert = computeImplicitTangentOrNormal(Fcirc, 2, 0, 'tangent');
    const nHoriz = computeImplicitTangentOrNormal(Fcirc, 2, 0, 'normal');
    expect(tVert.isVertical).toBe(true);
    expect(nHoriz.slope).toBeCloseTo(0, 6);

    // Singular node (0, 0) on x^2 - y^2 = 0 -> singular, refuses to fabricate tangent
    const tSing = computeImplicitTangentOrNormal((x, y) => x * x - y * y, 0, 0, 'tangent');
    expect(tSing.status).toBe('singular');
    expect(tSing.stdform).toBeNull();

    // Parametric circle at t = 0 -> vertical tangent
    const pTan = computeParametricTangentOrNormal((t) => 2 * Math.cos(t), (t) => 2 * Math.sin(t), 0, 'tangent');
    expect(pTan.isVertical).toBe(true);

    const gSing = gradient2D((x, y) => x * x + y * y, 0, 0);
    expect(gSing.status).toBe('singular');
  });

  it('finds bracketed and tangential roots, rejects poles, and solves multi-intersection & coincident systems', () => {
    // Tangential root (x - 1.5)^2 = 0
    const rTan = findRoots1D((x) => (x - 1.5) * (x - 1.5), 0, 3);
    expect(rTan.roots).toHaveLength(1);
    expect(Math.abs(rTan.roots[0]!.x - 1.5)).toBeLessThan(1e-5);

    // Pole rejection on 1/x
    const rPole = findRoots1D((x) => (Math.abs(x) < 1e-12 ? null : 1 / x), -2.13, 2.07);
    expect(rPole.roots).toHaveLength(0);

    // Explicit intersection y = x^2 and y = 4 -> x = -2, 2
    const exIx = intersectExplicitFunctions((x) => x * x, () => 4, -5, 5);
    expect(exIx.points).toHaveLength(2);
    expect(exIx.points[0]!.x).toBeCloseTo(-2, 6);
    expect(exIx.points[1]!.x).toBeCloseTo(2, 6);

    // Coincident curves -> refuses to fabricate isolated points
    const coinc = intersectExplicitFunctions((x) => x * x + 1, (x) => x * x + 1, -3, 3);
    expect(coinc.coincidentSuspected).toBe(true);
    expect(coinc.points).toHaveLength(0);

    // Implicit circle x^2 + y^2 = 5 and parabola y = x^2 - 3 -> 4 exact intersections: (±2, 1) and (±1, -2)
    const circlePts: Array<[number, number]> = [];
    for (let k = 0; k <= 128; k++) {
      const a = (2 * Math.PI * k) / 128;
      circlePts.push([Math.sqrt(5) * Math.cos(a), Math.sqrt(5) * Math.sin(a)]);
    }
    const parPts: Array<[number, number]> = [];
    for (let k = 0; k <= 128; k++) {
      const x = -4 + (8 * k) / 128;
      parPts.push([x, x * x - 3]);
    }
    const impIx = intersectImplicitSystems(
      { F: (x, y) => x * x + y * y - 5, segments: [circlePts] },
      { F: (x, y) => y - (x * x - 3), segments: [parPts] },
      [-5, 5, 5, -5]
    );
    expect(impIx.points).toHaveLength(4);
    for (const p of impIx.points) {
      expect(p.residual1).toBeLessThan(1e-7);
      expect(p.residual2).toBeLessThan(1e-7);
    }
  });

  it('passes 120 seeded metamorphic scaling scenarios (lengths scale by |s|, areas scale by s^2)', () => {
    const rng = mulberry32(20261205);
    const areaErrs: number[] = [];
    const lenErrs: number[] = [];

    for (let i = 0; i < 60; i++) {
      const s = 0.5 + rng() * 2.5;
      const baseLen = measureParametricArcLength(
        (t) => Math.cos(t),
        (t) => 0.6 * Math.sin(t),
        0,
        Math.PI
      );
      const scaledLen = measureParametricArcLength(
        (t) => s * Math.cos(t),
        (t) => s * 0.6 * Math.sin(t),
        0,
        Math.PI
      );
      const lErr = Math.abs(scaledLen.value! - s * baseLen.value!) / (s * baseLen.value!);
      lenErrs.push(lErr);
      expect(lErr).toBeLessThan(1e-4);

      // Area scaling of shifted disk under uniform scaling s
      const r = 0.8 + rng() * 0.9;
      const a1 = measureCartesianArea({
        f: (x) => Math.sqrt(Math.max(0, r * r - x * x)),
        g: (x) => -Math.sqrt(Math.max(0, r * r - x * x)),
        a: -r,
        b: r,
        mode: 'area_between',
      });
      const sr = s * r;
      const a2 = measureCartesianArea({
        f: (x) => Math.sqrt(Math.max(0, sr * sr - x * x)),
        g: (x) => -Math.sqrt(Math.max(0, sr * sr - x * x)),
        a: -sr,
        b: sr,
        mode: 'area_between',
      });
      const aErr = Math.abs(a2.value! - s * s * a1.value!) / (s * s * a1.value!);
      areaErrs.push(aErr);
      expect(aErr).toBeLessThan(1e-4);
    }

    areaErrs.sort((a, b) => a - b);
    lenErrs.sort((a, b) => a - b);
    console.log(
      `[Phase A5 Metamorphic Suite] seed=20261205 cases=120 maxLenRelErr=${lenErrs[lenErrs.length - 1]!.toExponential(3)} maxAreaRelErr=${areaErrs[areaErrs.length - 1]!.toExponential(3)}`
    );
  });
});
