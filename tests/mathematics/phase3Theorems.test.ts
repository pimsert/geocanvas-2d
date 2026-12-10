import { describe, expect, it } from 'vitest';
import {
  computeAngleBisector,
  computeMidpoint,
  computeOrthogonalProjection,
  computeParallelLine,
  computePerpendicularBisector,
  computePerpendicularLine,
} from '../../src/geometry/constructions/derived';
import {
  intersectCircleCircle,
  intersectLinearCircle,
  intersectLinearLinear,
  type Vec2,
} from '../../src/geometry/constructions/intersections';
import {
  computeCircleTangents,
  computeTriangleCenter,
} from '../../src/geometry/constructions/tangentsAndCenters';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  EPS_ANG,
  distance2D,
  normalizedCross,
  normalizedDot,
  pointToLineDistance,
} from '../../src/geometry/validation/tolerances';
import { DEMO_PROJECTS } from '../../src/examples/demos';

function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Subphase 3E: Classical Mathematical Theorems, 540 Seeded Scenarios & Metamorphic Tests', () => {
  it('E1: Euler Line (H = 3G - 2O, collinearity, GH = 2·OG, equilateral O=G=H, and independent altitude checks)', () => {
    const triangles: Array<{ name: string; a: Vec2; b: Vec2; c: Vec2; equilateral?: boolean }> = [
      { name: 'acute', a: [-4, -2], b: [5, -1], c: [0, 5] },
      { name: 'right', a: [0, 0], b: [6, 0], c: [0, 4] },
      { name: 'obtuse', a: [-3, 0], b: [4, 0], c: [-5, 3] },
      { name: 'equilateral', a: [0, 0], b: [4, 0], c: [2, 2 * Math.sqrt(3)], equilateral: true },
    ];

    for (const tri of triangles) {
      const G = computeTriangleCenter(tri.a, tri.b, tri.c, 'centroid');
      const O = computeTriangleCenter(tri.a, tri.b, tri.c, 'circumcenter');
      const H = computeTriangleCenter(tri.a, tri.b, tri.c, 'orthocenter');

      expect(G.status).toBe('defined');
      expect(O.status).toBe('defined');
      expect(H.status).toBe('defined');

      const g = G.point!;
      const o = O.point!;
      const h = H.point!;

      // Independent check 1: H lies on all three altitudes (AH ⊥ BC, BH ⊥ CA, CH ⊥ AB)
      const pairs: Array<[Vec2, Vec2, Vec2]> = [
        [tri.a, tri.b, tri.c],
        [tri.b, tri.c, tri.a],
        [tri.c, tri.a, tri.b],
      ];
      for (const [v, s1, s2] of pairs) {
        if (distance2D(h[0], h[1], v[0], v[1]) > 1e-9) {
          const dot = normalizedDot(h[0] - v[0], h[1] - v[1], s2[0] - s1[0], s2[1] - s1[1]);
          expect(Math.abs(dot!)).toBeLessThan(1e-10);
        }
      }

      // Independent check 2: Euler vector identity H = 3G - 2O
      expect(distance2D(h[0], h[1], 3 * g[0] - 2 * o[0], 3 * g[1] - 2 * o[1])).toBeLessThan(1e-10);

      const og = distance2D(o[0], o[1], g[0], g[1]);
      const gh = distance2D(g[0], g[1], h[0], h[1]);

      if (tri.equilateral) {
        expect(og).toBeLessThan(1e-10);
        expect(gh).toBeLessThan(1e-10);
      } else {
        expect(og).toBeGreaterThan(1e-6);
        expect(gh / og).toBeCloseTo(2.0, 9);
        const sinCollinear = normalizedCross(g[0] - o[0], g[1] - o[1], h[0] - o[0], h[1] - o[1]);
        expect(Math.abs(sinCollinear!)).toBeLessThan(1e-10);
      }
    }
  });

  it('E2: Nine-Point Circle theorem on actual GeometryDocument v3 (oblique & right triangles)', () => {
    const npcDoc = DEMO_PROJECTS.find((d) => d.id === 'demo-nine-point-circle')!.build();

    for (const override of [
      undefined, // oblique triangle
      { pA: { x: 0, y: 0 }, pB: { x: 6, y: 0 }, pC: { x: 0, y: 4 } }, // right triangle where feet coincide at A
    ]) {
      const ev = evaluateDocument(npcDoc, override);
      const npc = ev.get('npc')!;
      expect(npc.status).toBe('defined');
      if (npc.kind !== 'circle_three_points' || !npc.center || npc.radius === undefined) continue;

      const A = ev.get('pA') as { x: number; y: number };
      const B = ev.get('pB') as { x: number; y: number };
      const C = ev.get('pC') as { x: number; y: number };
      const O = computeTriangleCenter([A.x, A.y], [B.x, B.y], [C.x, C.y], 'circumcenter');
      const H = ev.get('H') as { x: number; y: number };

      // Nine-point center N = (O + H)/2 and radius = R/2
      const expectedN = computeMidpoint(O.point!, [H.x, H.y]);
      expect(distance2D(npc.center[0], npc.center[1], expectedN[0], expectedN[1])).toBeLessThan(1e-10);
      expect(Math.abs(npc.radius - O.radius! / 2)).toBeLessThan(1e-10);

      // All 9 points lie on the nine-point circle
      const nineIds = ['mAB', 'mBC', 'mCA', 'fA', 'fB', 'fC', 'eA', 'eB', 'eC'];
      for (const pid of nineIds) {
        const pt = ev.get(pid) as { status: string; x: number; y: number };
        expect(pt.status).toBe('defined');
        const distToN = distance2D(pt.x, pt.y, npc.center[0], npc.center[1]);
        expect(Math.abs(distToN - npc.radius)).toBeLessThan(1e-10);
      }
    }
  });

  it('E3: Concurrency of bisectors/medians/altitudes, Midpoint Theorem, Equal Tangents, Power of a Point & Thales Theorem', () => {
    const A: Vec2 = [-3.5, -1.5];
    const B: Vec2 = [4.5, -2.0];
    const C: Vec2 = [1.0, 4.0];

    // 1. Concurrency of perpendicular bisectors at Circumcenter O
    const pbAB = computePerpendicularBisector(A, B);
    const pbBC = computePerpendicularBisector(B, C);
    const pbCA = computePerpendicularBisector(C, A);
    const ix12 = intersectLinearLinear(
      { p1: pbAB.p1!, p2: pbAB.p2!, domain: 'line' },
      { p1: pbBC.p1!, p2: pbBC.p2!, domain: 'line' }
    );
    const O = computeTriangleCenter(A, B, C, 'circumcenter').point!;
    expect(distance2D(ix12.points[0]![0], ix12.points[0]![1], O[0], O[1])).toBeLessThan(1e-11);
    expect(pointToLineDistance(O[0], O[1], pbCA.p1![0], pbCA.p1![1], pbCA.p2![0], pbCA.p2![1])!).toBeLessThan(1e-11);

    // 2. Concurrency of internal angle bisectors at Incenter I & equal distances to sides
    const biA = computeAngleBisector(B, A, C, 'internal');
    const biB = computeAngleBisector(C, B, A, 'internal');
    const I = computeTriangleCenter(A, B, C, 'incenter');
    const ixBi = intersectLinearLinear(
      { p1: biA.p1!, p2: biA.p2!, domain: 'line' },
      { p1: biB.p1!, p2: biB.p2!, domain: 'line' }
    );
    expect(distance2D(ixBi.points[0]![0], ixBi.points[0]![1], I.point![0], I.point![1])).toBeLessThan(1e-11);
    expect(pointToLineDistance(I.point![0], I.point![1], A[0], A[1], B[0], B[1])!).toBeCloseTo(I.radius!, 11);
    expect(pointToLineDistance(I.point![0], I.point![1], B[0], B[1], C[0], C[1])!).toBeCloseTo(I.radius!, 11);
    expect(pointToLineDistance(I.point![0], I.point![1], C[0], C[1], A[0], A[1])!).toBeCloseTo(I.radius!, 11);

    // 3. Midpoint Theorem: MN || AB and |MN| = |AB|/2
    const M = computeMidpoint(A, C);
    const N = computeMidpoint(B, C);
    expect(Math.abs(normalizedCross(N[0] - M[0], N[1] - M[1], B[0] - A[0], B[1] - A[1])!)).toBeLessThan(1e-12);
    expect(distance2D(M[0], M[1], N[0], N[1])).toBeCloseTo(distance2D(A[0], A[1], B[0], B[1]) / 2, 12);

    // 4. Equal Tangent Lengths, OT ⊥ PT, and Power of a Point (|PT|^2 = |PO|^2 - r^2)
    const P: Vec2 = [7, 3];
    const cen: Vec2 = [1, -1];
    const r = 3;
    const tan = computeCircleTangents(P, { center: cen, radius: r });
    expect(tan.classification).toBe('two');
    const t0 = tan.branches[0]!.tangentPoint;
    const t1 = tan.branches[1]!.tangentPoint;
    const len0 = distance2D(P[0], P[1], t0[0], t0[1]);
    const len1 = distance2D(P[0], P[1], t1[0], t1[1]);
    expect(Math.abs(len0 - len1)).toBeLessThan(1e-11);
    expect(Math.abs(normalizedDot(t0[0] - cen[0], t0[1] - cen[1], P[0] - t0[0], P[1] - t0[1])!)).toBeLessThan(1e-11);
    const powerExpected = distance2D(P[0], P[1], cen[0], cen[1]) ** 2 - r * r;
    expect(Math.abs(len0 * len0 - powerExpected)).toBeLessThan(1e-10);

    // 5. Thales' Theorem: angle inscribed in a semicircle is 90 degrees
    const diamA: Vec2 = [-4, 1];
    const diamB: Vec2 = [6, 5];
    const mid = computeMidpoint(diamA, diamB);
    const rad = distance2D(mid[0], mid[1], diamA[0], diamA[1]);
    for (const theta of [0.4, 1.3, 2.5, 4.1]) {
      const Q: Vec2 = [mid[0] + rad * Math.cos(theta), mid[1] + rad * Math.sin(theta)];
      const dot = normalizedDot(Q[0] - diamA[0], Q[1] - diamA[1], Q[0] - diamB[0], Q[1] - diamB[1]);
      expect(Math.abs(dot!)).toBeLessThan(1e-12);
    }
  });

  it('E4: 540 deterministic seeded randomized scenarios across triangles, intersections, tangents & derived lines', () => {
    const SEED = 2026120903;
    const rng = createRng(SEED);
    let totalScenarios = 0;
    let validScenarios = 0;
    let degenerateScenarios = 0;
    let maxNormalizedResidual = 0;

    // Family 1: 180 Triangle Center & Euler Line scenarios (various scales & offsets)
    const scales = [1e-3, 1, 1e3];
    const offsets = [0, 1e4];
    for (let i = 0; i < 180; i++) {
      totalScenarios++;
      const scale = scales[i % scales.length]!;
      const offset = offsets[Math.floor(i / 90) % offsets.length]!;
      const a: Vec2 = [offset + (rng() * 2 - 1) * scale, offset + (rng() * 2 - 1) * scale];
      const b: Vec2 = [offset + (rng() * 2 - 1) * scale, offset + (rng() * 2 - 1) * scale];
      const c: Vec2 =
        i % 15 === 0
          ? [a[0] + (b[0] - a[0]) * 0.5, a[1] + (b[1] - a[1]) * 0.5 + 1e-11 * scale] // near-collinear
          : [offset + (rng() * 2 - 1) * scale, offset + (rng() * 2 - 1) * scale];

      const O = computeTriangleCenter(a, b, c, 'circumcenter');
      const G = computeTriangleCenter(a, b, c, 'centroid');
      const H = computeTriangleCenter(a, b, c, 'orthocenter');
      const I = computeTriangleCenter(a, b, c, 'incenter');

      expect(G.status).toBe('defined');
      if (O.status === 'defined' && H.status === 'defined' && I.status === 'defined') {
        validScenarios++;
        const eulerErr =
          distance2D(
            H.point![0],
            H.point![1],
            3 * G.point![0] - 2 * O.point![0],
            3 * G.point![1] - 2 * O.point![1]
          ) / Math.max(O.radius!, scale, 1);
        maxNormalizedResidual = Math.max(maxNormalizedResidual, eulerErr);
        expect(eulerErr).toBeLessThan(1e-6);
      } else {
        degenerateScenarios++;
      }
    }

    // Family 2: 180 Intersection scenarios (line-line, line-circle, circle-circle)
    for (let i = 0; i < 180; i++) {
      totalScenarios++;
      if (i < 60) {
        const p1: Vec2 = [rng() * 10 - 5, rng() * 10 - 5];
        const p2: Vec2 = [p1[0] + (rng() * 4 + 1), p1[1] + (rng() * 4 - 2)];
        const p3: Vec2 = [rng() * 10 - 5, rng() * 10 - 5];
        const p4: Vec2 =
          i % 6 === 0
            ? [p3[0] + (p2[0] - p1[0]), p3[1] + (p2[1] - p1[1])] // exact parallel
            : [p3[0] + (rng() * 4 - 2), p3[1] + (rng() * 4 + 1)];
        const res = intersectLinearLinear(
          { p1, p2, domain: 'line' },
          { p1: p3, p2: p4, domain: 'line' }
        );
        if (res.classification === 'one') {
          validScenarios++;
          const pt = res.points[0]!;
          const err1 = pointToLineDistance(pt[0], pt[1], p1[0], p1[1], p2[0], p2[1])!;
          const err2 = pointToLineDistance(pt[0], pt[1], p3[0], p3[1], p4[0], p4[1])!;
          maxNormalizedResidual = Math.max(maxNormalizedResidual, err1, err2);
          expect(err1).toBeLessThan(1e-8);
          expect(err2).toBeLessThan(1e-8);
        } else {
          degenerateScenarios++;
        }
      } else if (i < 120) {
        const cen: Vec2 = [rng() * 6 - 3, rng() * 6 - 3];
        const r = rng() * 4 + 0.5;
        const p1: Vec2 = [cen[0] - 5, cen[1] + (rng() * 6 - 3)];
        const p2: Vec2 = [cen[0] + 5, cen[1] + (rng() * 6 - 3)];
        const res = intersectLinearCircle({ p1, p2, domain: 'line' }, { center: cen, radius: r });
        if (res.points.length > 0) {
          validScenarios++;
          for (const pt of res.points) {
            const rErr = Math.abs(distance2D(pt[0], pt[1], cen[0], cen[1]) - r) / r;
            maxNormalizedResidual = Math.max(maxNormalizedResidual, rErr);
            expect(rErr).toBeLessThan(1e-8);
          }
        } else {
          degenerateScenarios++;
        }
      } else {
        const c1: Vec2 = [rng() * 4 - 2, rng() * 4 - 2];
        const r1 = rng() * 3 + 0.5;
        const c2: Vec2 = [rng() * 6 - 3, rng() * 6 - 3];
        const r2 = rng() * 3 + 0.5;
        const res = intersectCircleCircle({ center: c1, radius: r1 }, { center: c2, radius: r2 });
        if (res.points.length > 0) {
          validScenarios++;
          for (const pt of res.points) {
            const e1 = Math.abs(distance2D(pt[0], pt[1], c1[0], c1[1]) - r1) / r1;
            const e2 = Math.abs(distance2D(pt[0], pt[1], c2[0], c2[1]) - r2) / r2;
            maxNormalizedResidual = Math.max(maxNormalizedResidual, e1, e2);
            expect(e1).toBeLessThan(1e-8);
            expect(e2).toBeLessThan(1e-8);
          }
        } else {
          degenerateScenarios++;
        }
      }
    }

    // Family 3: 180 Tangent, Perpendicular, Parallel & Projection scenarios
    for (let i = 0; i < 180; i++) {
      totalScenarios++;
      const a: Vec2 = [rng() * 10 - 5, rng() * 10 - 5];
      const b: Vec2 = [a[0] + (rng() * 5 + 0.5), a[1] + (rng() * 5 - 2.5)];
      const p: Vec2 = [rng() * 10 - 5, rng() * 10 - 5];

      const perp = computePerpendicularLine(p, a, b);
      const par = computeParallelLine(p, a, b);
      const proj = computeOrthogonalProjection(p, a, b);

      expect(perp.status).toBe('defined');
      expect(par.status).toBe('defined');
      expect(proj.status).toBe('defined');
      if (perp.status === 'defined' && par.status === 'defined' && proj.status === 'defined') {
        validScenarios++;
        const dotP = Math.abs(
          normalizedDot(perp.p2![0] - perp.p1![0], perp.p2![1] - perp.p1![1], b[0] - a[0], b[1] - a[1])!
        );
        const crossPar = Math.abs(
          normalizedCross(par.p2![0] - par.p1![0], par.p2![1] - par.p1![1], b[0] - a[0], b[1] - a[1])!
        );
        maxNormalizedResidual = Math.max(maxNormalizedResidual, dotP, crossPar);
        expect(dotP).toBeLessThan(EPS_ANG);
        expect(crossPar).toBeLessThan(EPS_ANG);
      }
    }

    expect(totalScenarios).toBe(540);
    expect(validScenarios).toBeGreaterThan(450);
    expect(degenerateScenarios).toBeGreaterThan(10);
    expect(maxNormalizedResidual).toBeLessThan(1e-6);
  });

  it('E5: Metamorphic invariance under translation, rotation, uniform scaling, reflection & parent reversal', () => {
    const a: Vec2 = [-2, -1];
    const b: Vec2 = [3, -2];
    const c: Vec2 = [0.5, 4];

    const baseO = computeTriangleCenter(a, b, c, 'circumcenter');
    const baseI = computeTriangleCenter(a, b, c, 'incenter');

    const tx = 125.5;
    const ty = -83.25;
    const theta = 1.17;
    const s = 3.5;

    const transform = (p: Vec2): Vec2 => {
      const rx = p[0] * Math.cos(theta) - p[1] * Math.sin(theta);
      const ry = p[0] * Math.sin(theta) + p[1] * Math.cos(theta);
      return [s * rx + tx, s * ry + ty];
    };

    const ta = transform(a);
    const tb = transform(b);
    const tc = transform(c);
    const tO = computeTriangleCenter(ta, tb, tc, 'circumcenter');
    const tI = computeTriangleCenter(ta, tb, tc, 'incenter');

    const expectedO = transform(baseO.point!);
    const expectedI = transform(baseI.point!);

    expect(distance2D(tO.point![0], tO.point![1], expectedO[0], expectedO[1])).toBeLessThan(1e-10);
    expect(Math.abs(tO.radius! - baseO.radius! * s)).toBeLessThan(1e-10);
    expect(distance2D(tI.point![0], tI.point![1], expectedI[0], expectedI[1])).toBeLessThan(1e-10);

    // Reflection across Y-axis + parent reversal preserves circumradius and inradius
    const refl = (p: Vec2): Vec2 => [-p[0], p[1]];
    const rO = computeTriangleCenter(refl(c), refl(b), refl(a), 'circumcenter');
    expect(Math.abs(rO.radius! - baseO.radius!)).toBeLessThan(1e-11);
  });
});
