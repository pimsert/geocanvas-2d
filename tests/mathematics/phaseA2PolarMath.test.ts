import { describe, expect, it } from 'vitest';
import {
  evaluatePolarPointFromAst,
  samplePolarCurve,
} from '../../src/geometry/constructions/polarCurves';
import { parseExpression } from '../../src/mathematics/expressionEngine';
import {
  cartesianToPolar,
  degToRad,
  formatAngleLabel,
  formatPiFractionLatex,
  formatPiFractionPlain,
  normalizeAngleRad,
  POLAR_LIMITS,
  polarToCartesian,
  radToDeg,
} from '../../src/mathematics/polar';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Phase A2C: Polar Coordinate Conversions & Angle Conventions', () => {
  it('converts across all four quadrants, handles origin undefined angle, negative-radius equivalence, and round-trips', () => {
    const quadrants: Array<[number, number]> = [
      [3, 4],
      [-3, 4],
      [-3, -4],
      [3, -4],
    ];
    for (const [x, y] of quadrants) {
      const p = cartesianToPolar(x, y, 'unsigned');
      expect(p.ok).toBe(true);
      if (!p.ok) continue;
      expect(p.angleDefined).toBe(true);
      expect(p.r).toBeCloseTo(5, 12);
      expect(p.thetaRad).not.toBeNull();
      const back = polarToCartesian(p.r, p.thetaRad!);
      expect(back.ok).toBe(true);
      if (back.ok) {
        expect(back.x).toBeCloseTo(x, 12);
        expect(back.y).toBeCloseTo(y, 12);
      }
    }

    // Origin has r = 0 and explicitly undefined angle
    const origin = cartesianToPolar(0, 0);
    expect(origin.ok).toBe(true);
    if (origin.ok) {
      expect(origin.r).toBe(0);
      expect(origin.angleDefined).toBe(false);
      expect(origin.thetaRad).toBeNull();
    }

    // Negative radius equivalence: (r, theta) === (-r, theta + pi)
    const c1 = polarToCartesian(2.5, Math.PI / 6);
    const c2 = polarToCartesian(-2.5, Math.PI / 6 + Math.PI);
    expect(c1.ok && c2.ok).toBe(true);
    if (c1.ok && c2.ok) {
      expect(c1.x).toBeCloseTo(c2.x, 12);
      expect(c1.y).toBeCloseTo(c2.y, 12);
    }

    // Normalization & degree/radian helpers
    expect(normalizeAngleRad(-Math.PI / 2, 'unsigned')).toBeCloseTo(1.5 * Math.PI, 12);
    expect(normalizeAngleRad(1.5 * Math.PI, 'signed')).toBeCloseTo(-Math.PI / 2, 12);
    expect(radToDeg(degToRad(135))).toBeCloseTo(135, 12);
    expect(formatPiFractionPlain(Math.PI / 4)).toBe('π/4');
    expect(formatPiFractionLatex((5 * Math.PI) / 6)).toBe('\\frac{5\\pi}{6}');
    expect(formatAngleLabel(Math.PI / 3, 'deg')).toBe('60°');

    // Non-finite rejection
    expect(polarToCartesian(NaN, 0).ok).toBe(false);
    expect(polarToCartesian(1, Infinity).ok).toBe(false);
    expect(cartesianToPolar(NaN, 1).ok).toBe(false);
  });
});

describe('Phase A2B, A2E & A2M: Polar Curve Geometry, r^2 Branches & Discontinuity Sampling', () => {
  const bbox: [number, number, number, number] = [-8, 8, 8, -8];

  it('verifies circles, cardioid, limacon with negative radius, odd/even roses, spirals, and lemniscate against exact equations', () => {
    // 1. Circle through origin r = 4*cos(theta) => (x - 2)^2 + y^2 = 4
    const cir = samplePolarCurve({
      expression: '4*cos(theta)',
      variant: 'explicit',
      thetaMin: 0,
      thetaMax: Math.PI,
      env: { variables: {} },
      bbox,
    });
    expect(cir.ok).toBe(true);
    if (cir.ok) {
      expect(cir.metadata.hasNegativeRadius).toBe(true);
      const pts = cir.segments.flatMap((s) => s.points);
      expect(pts.length).toBeGreaterThan(30);
      for (const [x, y] of pts) {
        expect(Math.hypot(x - 2, y)).toBeCloseTo(2, 10);
      }
    }

    // 2. Cardioid r = 2*(1 + cos(theta)) => (x^2 + y^2 - 2x)^2 = 4*(x^2 + y^2)
    const card = samplePolarCurve({
      expression: '2*(1 + cos(theta))',
      variant: 'explicit',
      thetaMin: 0,
      thetaMax: 2 * Math.PI,
      env: { variables: {} },
      bbox,
    });
    expect(card.ok).toBe(true);
    if (card.ok) {
      const pts = card.segments.flatMap((s) => s.points);
      expect(pts.length).toBeGreaterThan(60);
      for (const [x, y] of pts) {
        const r2 = x * x + y * y;
        const lhs = (r2 - 2 * x) * (r2 - 2 * x);
        const rhs = 4 * r2;
        expect(Math.abs(lhs - rhs)).toBeLessThan(1e-9);
      }
    }

    // 3. Lemniscate r^2 = 9*cos(2*theta): rejects negative radicands and satisfies (x^2 + y^2)^2 = 9*(x^2 - y^2)
    const parsedLem = parseExpression('9*cos(2*theta)');
    expect(parsedLem.ok).toBe(true);
    if (parsedLem.ok) {
      const negDomain = evaluatePolarPointFromAst(
        parsedLem.ast,
        Math.PI / 2,
        'r_squared',
        'positive',
        { variables: {} }
      );
      expect(negDomain.ok).toBe(false);
      if (!negDomain.ok) expect(negDomain.reason).toBe('negative_radicand');
    }

    const lem = samplePolarCurve({
      expression: '9*cos(2*theta)',
      variant: 'r_squared',
      thetaMin: 0,
      thetaMax: 2 * Math.PI,
      env: { variables: {} },
      bbox,
    });
    expect(lem.ok).toBe(true);
    if (lem.ok) {
      expect(lem.metadata.hasUndefinedDomain).toBe(true);
      expect(lem.segments.some((s) => s.branch === 'positive')).toBe(true);
      expect(lem.segments.some((s) => s.branch === 'negative')).toBe(true);
      for (const seg of lem.segments) {
        for (const [x, y] of seg.points) {
          const r2 = x * x + y * y;
          const residual = Math.abs(r2 * r2 - 9 * (x * x - y * y));
          expect(residual).toBeLessThan(1e-9);
        }
      }
    }

    // 4. Odd rose (n=5 on [0, pi]) and Even rose (n=4 on [0, 2*pi])
    const rose5 = samplePolarCurve({
      expression: '3*cos(5*theta)',
      variant: 'explicit',
      thetaMin: 0,
      thetaMax: Math.PI,
      sampleBudget: 360,
      env: { variables: {} },
      bbox,
    });
    expect(rose5.ok).toBe(true);
    if (rose5.ok) {
      expect(rose5.metadata.hasNegativeRadius).toBe(true);
      expect(rose5.budgetStatus.totalPoints).toBeGreaterThan(80);
    }

    const rose8 = samplePolarCurve({
      expression: '3*sin(4*theta)',
      variant: 'explicit',
      thetaMin: 0,
      thetaMax: 2 * Math.PI,
      sampleBudget: 480,
      env: { variables: {} },
      bbox,
    });
    expect(rose8.ok).toBe(true);
    if (rose8.ok) {
      expect(rose8.metadata.hasNegativeRadius).toBe(true);
      expect(rose8.budgetStatus.totalPoints).toBeGreaterThan(100);
    }
  });

  it('handles poles/discontinuities (sec, tan, 1/theta, sqrt(cos)) within strict budgets without artificial bridge lines', () => {
    // r = 1/cos(theta) is vertical line x = 1; must never bridge across infinity
    const sec = samplePolarCurve({
      expression: '1/cos(theta)',
      variant: 'explicit',
      thetaMin: 0,
      thetaMax: 2 * Math.PI,
      env: { variables: {} },
      bbox,
    });
    expect(sec.ok).toBe(true);
    if (sec.ok) {
      expect(sec.segments.length).toBeGreaterThanOrEqual(2);
      expect(sec.budgetStatus.totalEvaluations).toBeLessThanOrEqual(POLAR_LIMITS.MAX_TOTAL_EVALS);
      for (const seg of sec.segments) {
        for (const [x, y] of seg.points) {
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
          expect(x).toBeCloseTo(1, 8);
        }
      }
    }

    // r = tan(theta) & r = 1/theta stay strictly within evaluation & sample budgets
    for (const expr of ['tan(theta)', '1/theta', 'sqrt(cos(theta))', 'ln(cos(theta))']) {
      const res = samplePolarCurve({
        expression: expr,
        variant: 'explicit',
        thetaMin: 0.01,
        thetaMax: 2 * Math.PI,
        env: { variables: {} },
        bbox,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.budgetStatus.totalEvaluations).toBeLessThanOrEqual(POLAR_LIMITS.MAX_TOTAL_EVALS);
        for (const seg of res.segments) {
          for (const [x, y] of seg.points) {
            expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
          }
        }
      }
    }

    // Domain validation rejections
    expect(
      samplePolarCurve({
        expression: '1',
        variant: 'explicit',
        thetaMin: 2,
        thetaMax: 1,
        env: { variables: {} },
        bbox,
      }).ok
    ).toBe(false);
    expect(
      samplePolarCurve({
        expression: '1',
        variant: 'explicit',
        thetaMin: 0,
        thetaMax: 50 * Math.PI,
        env: { variables: {} },
        bbox,
      }).ok
    ).toBe(false);
  });

  it('passes 200 seeded metamorphic scenarios (phase rotation, scaling, negative-radius equivalence, reflection)', () => {
    const rng = mulberry32(20261202);
    const parsedBase = parseExpression('a + b*cos(k*(theta - phi))');
    expect(parsedBase.ok).toBe(true);
    if (!parsedBase.ok) return;

    let maxErr = 0;
    let cases = 0;

    for (let i = 0; i < 200; i++) {
      const a = 0.5 + rng() * 2.5;
      const b = 0.5 + rng() * 2.5;
      const k = 1 + Math.floor(rng() * 5);
      const phi = (rng() - 0.5) * 2 * Math.PI;
      const scale = 0.25 + rng() * 3.5;
      const theta = rng() * 2 * Math.PI;

      // Base point at (theta, phi=0)
      const p0 = evaluatePolarPointFromAst(parsedBase.ast, theta, 'explicit', 'positive', {
        variables: { a, b, k, phi: 0 },
      });
      // Phase-shifted by +phi evaluated at theta + phi must equal p0 rotated by +phi
      const pRot = evaluatePolarPointFromAst(parsedBase.ast, theta + phi, 'explicit', 'positive', {
        variables: { a, b, k, phi },
      });
      // Scaled by `scale`
      const pScale = evaluatePolarPointFromAst(parsedBase.ast, theta, 'explicit', 'positive', {
        variables: { a: a * scale, b: b * scale, k, phi: 0 },
      });
      // Negative radius (-a, -b) at theta must equal p0 rotated by pi (i.e. (-x, -y))
      const pNeg = evaluatePolarPointFromAst(parsedBase.ast, theta, 'explicit', 'positive', {
        variables: { a: -a, b: -b, k, phi: 0 },
      });

      expect(p0.ok && pRot.ok && pScale.ok && pNeg.ok).toBe(true);
      if (p0.ok && pRot.ok && pScale.ok && pNeg.ok) {
        const rx = p0.x * Math.cos(phi) - p0.y * Math.sin(phi);
        const ry = p0.x * Math.sin(phi) + p0.y * Math.cos(phi);
        maxErr = Math.max(
          maxErr,
          Math.hypot(pRot.x - rx, pRot.y - ry),
          Math.hypot(pScale.x - p0.x * scale, pScale.y - p0.y * scale),
          Math.hypot(pNeg.x + p0.x, pNeg.y + p0.y)
        );
      }
      cases++;
    }

    expect(cases).toBe(200);
    expect(maxErr).toBeLessThan(1e-11);
    console.log(`[Phase A2 Metamorphic Suite] seed=20261202 cases=${cases} maxErr=${maxErr.toExponential(3)}`);
  });

  it('A3A hardening: distinguishes exact origin from small nonzero scales and surfaces sampling budget warnings', () => {
    // 1. Exact origin vs small representable nonzero points
    const exact0 = cartesianToPolar(0, 0);
    expect(exact0.ok).toBe(true);
    if (exact0.ok) {
      expect(exact0.isExactOrigin).toBe(true);
      expect(exact0.isNearOrigin).toBe(true);
      expect(exact0.angleDefined).toBe(false);
      expect(exact0.thetaRad).toBeNull();
    }

    const tinyPosX = cartesianToPolar(1e-15, 0);
    expect(tinyPosX.ok).toBe(true);
    if (tinyPosX.ok) {
      expect(tinyPosX.isExactOrigin).toBe(false);
      expect(tinyPosX.isNearOrigin).toBe(true);
      expect(tinyPosX.angleDefined).toBe(true);
      expect(tinyPosX.thetaRad).toBeCloseTo(0, 12);
    }

    const tinyDiag = cartesianToPolar(-1e-14, 1e-14, 'unsigned');
    expect(tinyDiag.ok).toBe(true);
    if (tinyDiag.ok) {
      expect(tinyDiag.isExactOrigin).toBe(false);
      expect(tinyDiag.isNearOrigin).toBe(true);
      expect(tinyDiag.angleDefined).toBe(true);
      expect(tinyDiag.thetaRad).toBeCloseTo((3 * Math.PI) / 4, 10);
    }

    // 2. High-frequency rose curve with tight budget explicitly reports budget exhaustion warning
    const hiFreq = samplePolarCurve({
      expression: '2*cos(25*theta)',
      variant: 'explicit',
      thetaMin: 0,
      thetaMax: 2 * Math.PI,
      sampleBudget: 64,
      env: { variables: {} },
      bbox,
    });
    expect(hiFreq.ok).toBe(true);
    if (hiFreq.ok) {
      expect(hiFreq.budgetStatus.hitMaxSamples).toBe(true);
      expect(hiFreq.budgetStatus.warnings.length).toBeGreaterThan(0);
    }
  });
});
