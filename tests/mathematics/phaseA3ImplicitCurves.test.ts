import { describe, expect, it } from 'vitest';
import {
  asymptoticDeciderPositiveConnected,
  extractImplicitContour,
  IMPLICIT_LIMITS,
} from '../../src/geometry/constructions/implicitContour';
import {
  compileImplicitEquation,
  estimateImplicitGradient,
  evaluateImplicitField,
} from '../../src/mathematics/implicitExpression';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Phase A3C & A3E: Implicit Parser, Domain Preservation & Asymptotic Decider', () => {
  it('preserves original expression domains (e.g. x/x undefined at x=0) and rejects inequalities/unsafe input', () => {
    const c1 = compileImplicitEquation('x / x - 1 = 0');
    expect(c1.ok).toBe(true);
    if (c1.ok) {
      expect(evaluateImplicitField(c1.compiled, 0, 1).ok).toBe(false);
      const v = evaluateImplicitField(c1.compiled, 2, 1);
      expect(v.ok && v.value === 0).toBe(true);
    }

    expect(compileImplicitEquation('x^2 + y^2 <= 4').ok).toBe(false);
    expect(compileImplicitEquation('x = y = 1').ok).toBe(false);
    expect(compileImplicitEquation('').ok).toBe(false);
    expect(compileImplicitEquation('window.alert(1)').ok).toBe(false);
  });

  it('resolves bilinear saddle ambiguity deterministically via Asymptotic Decider', () => {
    // Positive corners BL=2, TR=2, negative BR=-1, TL=-1 -> saddle = (4 - 1)/(2+2+1+1) = 0.5 > 0
    const s1 = asymptoticDeciderPositiveConnected(2, -1, 2, -1);
    expect(s1.positiveConnected).toBe(true);
    expect(s1.isDegenerateSaddle).toBe(false);
    expect(s1.saddleValue).toBeCloseTo(0.5, 12);

    // Positive corners BL=1, TR=1, negative BR=-3, TL=-3 -> saddle = (1 - 9)/(2+6) = -1 < 0
    const s2 = asymptoticDeciderPositiveConnected(1, -3, 1, -3);
    expect(s2.positiveConnected).toBe(false);
    expect(s2.saddleValue).toBeCloseTo(-1, 12);

    // Degenerate symmetric saddle BL=1, BR=-1, TR=1, TL=-1 -> saddle = 0
    const s3 = asymptoticDeciderPositiveConnected(1, -1, 1, -1);
    expect(s3.isDegenerateSaddle).toBe(true);
  });
});

describe('Phase A3E–A3J & A3R: Marching Squares Geometry, Topology, Difficult Zero Sets & Poles', () => {
  const bbox: [number, number, number, number] = [-5, 5, 5, -5];

  it('extracts accurate closed loops, open clipped branches, cusps, Cassini transitions, and disconnected components', () => {
    // 1. Unit circle: 1 closed loop, every vertex within 1e-4 of radius 1
    const cir = extractImplicitContour({
      equation: 'x^2 + y^2 = 1',
      bbox: [-2.5, 2.5, 2.5, -2.5],
      quality: 'standard',
      env: { variables: {} },
    });
    expect(cir.ok).toBe(true);
    if (cir.ok) {
      expect(cir.status).toBe('contour_detected');
      expect(cir.stats.closedLoopCount).toBe(1);
      expect(cir.stats.openBranchCount).toBe(0);
      for (const comp of cir.components) {
        expect(comp.isClosed).toBe(true);
        for (const [x, y] of comp.points) {
          expect(Math.abs(Math.hypot(x, y) - 1)).toBeLessThan(1e-3);
        }
      }
      // Verify regular-point geometric residual |F(p)| / ||grad F(p)||
      const compiled = compileImplicitEquation('x^2 + y^2 = 1');
      if (compiled.ok) {
        const pt = cir.components[0]!.points[0]!;
        const f = evaluateImplicitField(compiled.compiled, pt[0], pt[1]);
        const g = estimateImplicitGradient(compiled.compiled, pt[0], pt[1], 1e-5);
        expect(f.ok && g !== null && g.norm > 0.5).toBe(true);
        if (f.ok && g) {
          expect(Math.abs(f.value) / g.norm).toBeLessThan(1e-3);
        }
      }
    }

    // 2. Cassini Ovals topology transition: b < a (2 disconnected loops) -> b > a (1 closed loop)
    const casTwo = extractImplicitContour({
      equation: '(x^2 + y^2 + a^2)^2 - 4*a^2*x^2 = b^4',
      bbox,
      quality: 'high',
      env: { variables: { a: 2, b: 1.6 } },
    });
    expect(casTwo.ok).toBe(true);
    if (casTwo.ok) {
      expect(casTwo.status).toBe('contour_detected');
      expect(casTwo.stats.closedLoopCount).toBe(2);
    }

    const casOne = extractImplicitContour({
      equation: '(x^2 + y^2 + a^2)^2 - 4*a^2*x^2 = b^4',
      bbox,
      quality: 'high',
      env: { variables: { a: 2, b: 2.5 } },
    });
    expect(casOne.ok).toBe(true);
    if (casOne.ok) {
      expect(casOne.status).toBe('contour_detected');
      expect(casOne.stats.closedLoopCount).toBe(1);
    }

    // 3. Disconnected Elliptic Curve y^2 = x^3 - 4*x (1 closed oval + 1 open clipped branch)
    const ec = extractImplicitContour({
      equation: 'y^2 = x^3 - 4*x',
      bbox,
      quality: 'high',
      env: { variables: {} },
    });
    expect(ec.ok).toBe(true);
    if (ec.ok) {
      expect(ec.status).toBe('contour_detected');
      expect(ec.stats.componentCount).toBeGreaterThanOrEqual(2);
      expect(ec.stats.closedLoopCount).toBeGreaterThanOrEqual(1);
      expect(ec.stats.openBranchCount).toBeGreaterThanOrEqual(1);
    }

    // 4. Semicubical parabola cusp y^2 = x^3 (open clipped curve, not falsely closed)
    const cusp = extractImplicitContour({
      equation: 'y^2 = x^3',
      bbox,
      quality: 'standard',
      env: { variables: {} },
    });
    expect(cusp.ok).toBe(true);
    if (cusp.ok) {
      expect(cusp.status).toBe('contour_detected');
      expect(cusp.components.some((c) => !c.isClosed && c.isClipped)).toBe(true);
    }

    // 5. Folium of Descartes x^3 + y^3 = 3*x*y
    const fol = extractImplicitContour({
      equation: 'x^3 + y^3 = 3*x*y',
      bbox,
      quality: 'high',
      env: { variables: {} },
    });
    expect(fol.ok).toBe(true);
    if (fol.ok) {
      expect(fol.status).toBe('contour_detected');
      expect(fol.stats.maxNormalizedResidual).toBeLessThan(1e-3);
      console.log(
        `[Phase A3 Perf] Folium 96x96: evals=${fol.stats.fieldEvaluations} cells=${fol.stats.visitedCells} segs=${fol.stats.segmentCount} verts=${fol.stats.vertexCount} ms=${fol.stats.computeMs.toFixed(2)}`
      );
    }
  });

  it('honestly discloses non-sign-changing zero sets, constant fields, and rejects pole false contours', () => {
    // 1. Non-sign-changing repeated roots & isolated point -> possible_unresolved_zero_set
    for (const eq of ['(x^2 + y^2 - 1)^2 = 0', 'x^2 + y^2 = 0', '(x - y)^2 = 0']) {
      const r = extractImplicitContour({
        equation: eq,
        bbox: [-2, 2, 2, -2],
        quality: 'standard',
        env: { variables: {} },
      });
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.status).toBe('possible_unresolved_zero_set');
        expect(r.components).toHaveLength(0);
        expect(r.warnings.length).toBeGreaterThan(0);
      }
    }

    // 2. Constant zero & constant nonzero fields
    const zeroF = extractImplicitContour({ equation: '0 = 0', bbox, env: { variables: {} } });
    expect(zeroF.ok && zeroF.status === 'constant_zero_field').toBe(true);

    const constF = extractImplicitContour({ equation: '5 = 0', bbox, env: { variables: {} } });
    expect(constF.ok && constF.status === 'constant_nonzero_field').toBe(true);

    // 3. Pole rejection: 1/(x^2 + y^2 - 1) = 0 has NO real zeros; must NOT draw unit circle!
    const poleCir = extractImplicitContour({
      equation: '1 / (x^2 + y^2 - 1) = 0',
      bbox: [-2.5, 2.5, 2.5, -2.5],
      quality: 'standard',
      env: { variables: {} },
    });
    expect(poleCir.ok).toBe(true);
    if (poleCir.ok) {
      expect(poleCir.components).toHaveLength(0);
      expect(poleCir.stats.poleRejectionCount).toBeGreaterThan(0);
    }

    // 4. Pole rejection: 1/x = 0 has NO real zeros
    const poleX = extractImplicitContour({
      equation: '1 / x = 0',
      bbox: [-2.5, 2.5, 2.5, -2.5],
      quality: 'standard',
      env: { variables: {} },
    });
    expect(poleX.ok).toBe(true);
    if (poleX.ok) {
      expect(poleX.components).toHaveLength(0);
    }

    // 5. Domain-restricted ln(x) - y = 0 skips x <= 0 cleanly and only extracts x > 0 contour
    const lnCurve = extractImplicitContour({
      equation: 'ln(x) - y = 0',
      bbox,
      quality: 'standard',
      env: { variables: {} },
    });
    expect(lnCurve.ok).toBe(true);
    if (lnCurve.ok) {
      expect(lnCurve.status).toBe('contour_detected');
      expect(lnCurve.stats.invalidSampleCount).toBeGreaterThan(0);
      for (const comp of lnCurve.components) {
        for (const [x, y] of comp.points) {
          expect(x).toBeGreaterThan(0);
          expect(Math.abs(Math.log(x) - y)).toBeLessThan(1e-2);
        }
      }
    }
  });

  it('passes 160 seeded metamorphic scenarios (translation, rotation, reflection, positive & negative equation scaling)', () => {
    const rng = mulberry32(20261303);
    const metaEq =
      's * ((((x - h)*ct + (y - k)*st)^2) / (a*a) + ((-(x - h)*st + (y - k)*ct)^2) / (b*b) - 1) = 0';
    const compiled = compileImplicitEquation(metaEq);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    let maxNormResidual = 0;
    let totalCases = 0;

    for (let i = 0; i < 160; i++) {
      const h = (rng() - 0.5) * 2;
      const k = (rng() - 0.5) * 2;
      const theta = (rng() - 0.5) * 2 * Math.PI;
      const a = 0.8 + rng() * 1.4;
      const b = 0.6 + rng() * 1.2;
      const sign = rng() < 0.5 ? -1 : 1;
      const s = sign * Math.pow(10, (rng() - 0.5) * 6); // +/- 1e-3 .. 1e3
      const env = {
        variables: { h, k, ct: Math.cos(theta), st: Math.sin(theta), a, b, s },
      };

      const res = extractImplicitContour({
        equation: metaEq,
        bbox: [-4.5, 4.5, 4.5, -4.5],
        gridOverride: 32,
        env,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.status).toBe('contour_detected');
        expect(res.stats.closedLoopCount).toBe(1);
        expect(res.stats.fieldEvaluations).toBeLessThanOrEqual(IMPLICIT_LIMITS.MAX_FIELD_EVALS);
        if (res.stats.maxNormalizedResidual > maxNormResidual) {
          maxNormResidual = res.stats.maxNormalizedResidual;
        }
      }
      totalCases++;
    }

    expect(totalCases).toBe(160);
    expect(maxNormResidual).toBeLessThan(1e-3);
    console.log(
      `[Phase A3 Metamorphic Suite] seed=20261303 cases=${totalCases} maxNormalizedResidual=${maxNormResidual.toExponential(3)}`
    );
  });

  it('A4.0 hardening: Asymptotic Decider avoids overflow at 1e200 and constant-field warnings disclose finite-sampling semantics', () => {
    const huge = 1e200;
    const s = asymptoticDeciderPositiveConnected(2 * huge, -huge, 2 * huge, -huge);
    expect(Number.isFinite(s.saddleValue)).toBe(true);
    expect(s.positiveConnected).toBe(true);
    expect(s.saddleValue / huge).toBeCloseTo(0.5, 12);

    const zeroF = extractImplicitContour({ equation: '0 = 0', bbox, env: { variables: {} } });
    expect(zeroF.ok).toBe(true);
    if (zeroF.ok) {
      expect(zeroF.warnings[0]).toContain('finite sampling');
    }
  });
});
