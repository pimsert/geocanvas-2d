import { describe, expect, it } from 'vitest';
import {
  solveConicThrough5Points,
  solveParabolaThrough4Points,
} from '../../src/geometry/constructions/conicThroughPoints';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  DEFAULT_BOUNDING_BOX,
  type GeometryDocument,
} from '../../src/geometry/model/document';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import { integrate1D } from '../../src/mathematics/numerical/numericalIntegration';
import { differentiate1D } from '../../src/mathematics/numerical/numericalDifferentiation';
import {
  measureInequalityRegionArea,
  measurePolarArea,
} from '../../src/mathematics/numerical/curveMeasurements';

function makeEmptyDoc(): GeometryDocument {
  const now = '2026-12-15T00:00:00.000Z';
  return {
    schemaVersion: 10,
    id: 'a6_audit',
    metadata: { title: 'Phase A6 Audit', locale: 'en', createdAt: now, updatedAt: now },
    viewport: {
      boundingBox: [...DEFAULT_BOUNDING_BOX],
      showAxes: true,
      showGrid: true,
      snapToGrid: false,
      gridStep: 1,
      gridMode: 'cartesian',
    },
    objects: {},
    constructionOrder: [],
  };
}

function runCmds(cmds: string[]): GeometryDocument {
  let doc = makeEmptyDoc();
  for (const cmd of cmds) {
    const res = parseAndCompileCommand(cmd, doc);
    if (!res.ok) throw new Error(`Command failed "${cmd}": ${res.error}`);
    if (res.created) {
      const objects = { ...doc.objects };
      const constructionOrder = [...doc.constructionOrder];
      for (const obj of res.created) {
        objects[obj.id] = obj;
        constructionOrder.push(obj.id);
      }
      doc = { ...doc, objects, constructionOrder };
    }
  }
  return doc;
}

describe('Phase A6.1 — Deep Conic-Through-Points Scale, Near-Collinearity & Branch Identity Audit', () => {
  it('handles large (1e5) and small (1e-4) coordinate scales cleanly via Hartley normalization', () => {
    for (const s of [1e5, 1e-4]) {
      const pts: readonly [
        [number, number],
        [number, number],
        [number, number],
        [number, number],
        [number, number],
      ] = [
        [s * (2 + 3 * Math.cos(0.1)), s * (-1 + 1.5 * Math.sin(0.1))],
        [s * (2 + 3 * Math.cos(1.3)), s * (-1 + 1.5 * Math.sin(1.3))],
        [s * (2 + 3 * Math.cos(2.6)), s * (-1 + 1.5 * Math.sin(2.6))],
        [s * (2 + 3 * Math.cos(4.0)), s * (-1 + 1.5 * Math.sin(4.0))],
        [s * (2 + 3 * Math.cos(5.3)), s * (-1 + 1.5 * Math.sin(5.3))],
      ];
      const res = solveConicThrough5Points(pts);
      expect(res.ok).toBe(true);
      expect(res.analysis?.classification).toBe('ellipse');
      expect(res.maxPointResidual).toBeLessThan(1e-7);
    }
  });

  it('distinguishes 1-parabola trapezoid, 2-parabola convex quad, and emits branch-merging warning', () => {
    // Symmetric trapezoid: parallel top/bottom edges yield 1 degenerate parallel-line root + 1 genuine parabola!
    const trap = solveParabolaThrough4Points([
      [-2, 0],
      [2, 0],
      [1, 3],
      [-1, 3],
    ]);
    expect(trap.ok).toBe(true);
    expect(trap.status).toBe('one_parabola');
    expect(trap.solutions.length).toBe(1);
    expect(trap.solutions[0]!.analysis.classification).toBe('parabola');
    expect(trap.solutions[0]!.maxPointResidual).toBeLessThan(1e-8);

    // Near-merging 2-parabola configuration: point D very close to edge AC of convex quad
    const nearMerge = solveParabolaThrough4Points([
      [-3, 0],
      [3, 0],
      [0, 3],
      [-1.4995, 1.5008],
    ]);
    expect(nearMerge.ok).toBe(true);
    expect(nearMerge.solutions.length).toBeGreaterThanOrEqual(1);
    if (nearMerge.solutions.length === 2) {
      expect(nearMerge.warnings.some((w) => w.includes('branchIndex'))).toBe(true);
    }
  });
});

describe('Phase A6.2 — Transformed Object Domain Preservation & Supported Combinations', () => {
  it('preserves transformed segment [0,1] and ray [0,+inf) domain restrictions and dilated circle-circle intersections', () => {
    const doc = runCmds([
      'O = Point(0, 0)',
      'A = Point(1, 0)',
      'B = Point(3, 0)',
      's1 = Segment(A, B)',
      's_dil = Dilate(s1, 2, O)', // segment from (2,0) to (6,0)
      'P1 = Point(4, -2)',
      'P2 = Point(4, 2)',
      'l_in = Line(P1, P2)', // x = 4 -> inside [2, 6]
      'Q1 = Point(8, -2)',
      'Q2 = Point(8, 2)',
      'l_out = Line(Q1, Q2)', // x = 8 -> outside [2, 6]
      'Ix_in = Intersect(s_dil, l_in)',
      'Ix_out = Intersect(s_dil, l_out)',
      'r1 = Ray(A, B)',
      'r_rot = Rotate(r1, 90°, O)', // ray from (0,1) upward along +y
      'C0 = Circle(O, 2)',
      'C_dil = Dilate(C0, 1.5, O)', // radius 3 centered at O
      'Ix_ray = Intersect(r_rot, C_dil)', // only (0, 3) is on ray; (0, -3) is undefined!
      'D = Point(4, 0)',
      'C2 = Circle(D, 1.5)',
      'C2_dil = Dilate(C2, 2, D)', // radius 3 centered at (4,0) -> intersects C_dil (r=3 at 0,0)
      'Ix_cc = Intersect(C_dil, C2_dil)',
      'd_pt = Distance(O, s_dil)',
      'ar_c = Area(C_dil)',
    ]);

    const evals = evaluateDocument(doc);
    const byName = (n: string) => evals.get(Object.values(doc.objects).find((o) => o.name === n)!.id);

    expect(byName('Ix_in')?.status).toBe('defined');
    expect(byName('Ix_out')?.status).not.toBe('defined'); // Segment domain respected!

    // Ray intersects circle at only 1 of the 2 algebraic branches
    const rayIxs = Object.values(doc.objects).filter(
      (o) => o.kind === 'intersection_point' && o.parents.includes(Object.values(doc.objects).find((x) => x.name === 'r_rot')!.id)
    );
    const definedRayIxs = rayIxs.filter((o) => evals.get(o.id)?.status === 'defined');
    expect(definedRayIxs.length).toBe(1);
    const rayEv = evals.get(definedRayIxs[0]!.id);
    expect(rayEv && 'y' in rayEv ? rayEv.y : NaN).toBeCloseTo(3, 6);

    // Dilated circle x dilated circle intersects at x = 2, y = ±sqrt(5)
    const ixCc = byName('Ix_cc');
    expect(ixCc?.status).toBe('defined');
    if (ixCc && 'x' in ixCc && ixCc.x !== undefined && ixCc.y !== undefined) {
      expect(ixCc.x).toBeCloseTo(2, 5);
      expect(Math.abs(ixCc.y)).toBeCloseTo(Math.sqrt(5), 5);
    }

    // Distance & Area on transformed objects
    const dEv = byName('d_pt');
    expect(dEv?.status).toBe('defined');
    const arEv = byName('ar_c');
    expect(arEv?.status).toBe('defined');
    if (arEv && 'value' in arEv && arEv.value !== undefined) {
      expect(arEv.value).toBeCloseTo(Math.PI * 9, 5);
    }
  });
});

describe('Phase A6.5 — Independent Numerical Calculus Audit', () => {
  it('verifies reversed bounds, singularity non-convergence, odd/even rose polar area, region area accuracy, and corner derivatives', () => {
    // 1. Reversed bounds: integral_b^a f(x) dx = -integral_a^b f(x) dx
    const fwd = integrate1D((x) => x * x, 0, 2, { method: 'adaptive_simpson', subdivisions: 16 });
    const rev = integrate1D((x) => x * x, 2, 0, { method: 'adaptive_simpson', subdivisions: 16 });
    expect(fwd.value).toBeCloseTo(8 / 3, 7);
    expect(rev.value).toBeCloseTo(-8 / 3, 7);

    // 2. Singularity / pole 1/x over [-1, 1] must NOT claim converged finite accuracy
    const pole = integrate1D((x) => 1 / x, -1, 1, { method: 'adaptive_simpson', subdivisions: 16 });
    expect(pole.status).not.toBe('converged');

    // 3. Odd vs Even rose polar area:
    // r = cos(3*theta) traces all 3 petals once on [0, pi] (area = pi/4) and TWICE on [0, 2*pi] (swept area = pi/2)
    const roseOddPi = measurePolarArea({
      rFn: (t) => Math.cos(3 * t),
      variant: 'explicit',
      alphaRad: 0,
      betaRad: Math.PI,
    });
    const roseOdd2Pi = measurePolarArea({
      rFn: (t) => Math.cos(3 * t),
      variant: 'explicit',
      alphaRad: 0,
      betaRad: 2 * Math.PI,
    });
    expect(roseOddPi.value).toBeCloseTo(Math.PI / 4, 5);
    expect(roseOdd2Pi.value).toBeCloseTo(Math.PI / 2, 5);
    expect(roseOdd2Pi.repeatedTraversalSuspected).toBe(true);
    expect(roseOdd2Pi.warnings.length).toBeGreaterThan(0);

    // r = cos(2*theta) traces all 4 petals once on [0, 2*pi] (area = pi/2)
    const roseEven2Pi = measurePolarArea({
      rFn: (t) => Math.cos(2 * t),
      variant: 'explicit',
      alphaRad: 0,
      betaRad: 2 * Math.PI,
    });
    expect(roseEven2Pi.value).toBeCloseTo(Math.PI / 2, 5);

    // 4. Region area with small hole & clipping disclosure
    const exactArea = Math.PI * (4 - 0.25);
    const reg = measureInequalityRegionArea({
      constraints: ['0.25 <= x^2 + y^2 <= 4'],
      combineMode: 'intersection',
      domain: [-3, 3, 3, -3],
      env: { variables: {} },
    });
    expect(reg.value).not.toBeNull();
    const relErr = Math.abs(reg.value! - exactArea) / exactArea;
    expect(relErr).toBeLessThan(0.002);

    // Clipped viewport [-1.5, 1.5, 1.5, -1.5] must disclose clipping
    const clipped = measureInequalityRegionArea({
      constraints: ['0.25 <= x^2 + y^2 <= 4'],
      combineMode: 'intersection',
      domain: [-1.5, 1.5, 1.5, -1.5],
      env: { variables: {} },
    });
    expect(clipped.warnings.some((w) => /clip|boundar/i.test(w))).toBe(true);

    // 5. Derivative at corner |x| at x = 0 must detect non-differentiability
    const corner = differentiate1D((x) => Math.abs(x), 0);
    expect(corner.status).not.toBe('converged');
  });
});
