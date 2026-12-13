import { describe, expect, it } from 'vitest';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_CONIC_STYLE,
  DEFAULT_FUNCTION_STYLE,
  DEFAULT_LINE_STYLE,
  DEFAULT_MEASUREMENT_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_POLYGON_STYLE,
  DEFAULT_SLIDER_STYLE,
  DEFAULT_VECTOR_STYLE,
  createEmptyDocument,
  type GeoObjectDefinition,
  type GeometryDocument,
} from '../../src/geometry/model/document';
import { distance2D } from '../../src/geometry/validation/tolerances';

function makeDoc(items: GeoObjectDefinition[]): GeometryDocument {
  const doc = createEmptyDocument('en');
  for (const item of items) {
    doc.objects[item.id] = item;
    doc.constructionOrder.push(item.id);
  }
  return doc;
}

function pt(id: string, name: string, x: number, y: number): GeoObjectDefinition {
  return {
    id,
    name,
    kind: 'free_point',
    parents: [],
    x,
    y,
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_POINT_STYLE },
  };
}

// Deterministic Mulberry32 PRNG for reproducible mathematical fuzzing
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Subphases 4B, 4C, 4F & 4H: Independent Mathematical Verification & 520 Seeded Scenarios', () => {
  it('verifies all measurement invariants (distance, angle, area, perimeter, slope, circumference, coordinates)', () => {
    const doc = makeDoc([
      pt('A', 'A', 0, 0),
      pt('B', 'B', 3, 0),
      pt('C', 'C', 0, 4),
      { id: 'tri', name: 'T', kind: 'triangle', parents: ['A', 'B', 'C'], vertices: ['A', 'B', 'C'], visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } },
      { id: 'lBC', name: 'lBC', kind: 'line_two_points', parents: ['B', 'C'], p1: 'B', p2: 'C', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_LINE_STYLE } },
      { id: 'lAC', name: 'lAC', kind: 'line_two_points', parents: ['A', 'C'], p1: 'A', p2: 'C', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_LINE_STYLE } },
      { id: 'c1', name: 'c1', kind: 'circle_center_radius', parents: ['A'], center: 'A', radius: 5, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CIRCLE_STYLE } },
      { id: 'mDist', name: 'mDist', kind: 'measurement', parents: ['B', 'C'], metric: 'distance_points', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
      { id: 'mPL', name: 'mPL', kind: 'measurement', parents: ['A', 'lBC'], metric: 'distance_point_line', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
      { id: 'mAng', name: 'mAng', kind: 'measurement', parents: ['B', 'A', 'C'], metric: 'angle_three_points', displayUnit: 'deg', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
      { id: 'mArea', name: 'mArea', kind: 'measurement', parents: ['tri'], metric: 'polygon_area', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
      { id: 'mPerim', name: 'mPerim', kind: 'measurement', parents: ['tri'], metric: 'polygon_perimeter', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
      { id: 'mSlope', name: 'mSlope', kind: 'measurement', parents: ['lBC'], metric: 'line_slope', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
      { id: 'mVertSlope', name: 'mVertSlope', kind: 'measurement', parents: ['lAC'], metric: 'line_slope', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
      { id: 'mCArea', name: 'mCArea', kind: 'measurement', parents: ['c1'], metric: 'circle_area', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
      { id: 'mCCirc', name: 'mCCirc', kind: 'measurement', parents: ['c1'], metric: 'circle_circumference', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
    ]);

    const evals = evaluateDocument(doc);
    const val = (id: string) => {
      const e = evals.get(id);
      return e && e.kind === 'measurement' && e.status === 'defined' ? e.value : undefined;
    };

    // 3-4-5 right triangle (angle value is in radians = pi/2, angleDeg = 90)
    expect(val('mDist')).toBeCloseTo(5, 11);
    expect(val('mPL')).toBeCloseTo(12 / 5, 11); // altitude to hypotenuse = (3*4)/5 = 2.4
    expect(val('mAng')).toBeCloseTo(Math.PI / 2, 11);
    const mAngEv = evals.get('mAng');
    expect(mAngEv?.kind === 'measurement' && mAngEv.angleDeg).toBeCloseTo(90, 11);
    expect(val('mArea')).toBeCloseTo(6, 11);
    expect(val('mPerim')).toBeCloseTo(12, 11);
    expect(val('mSlope')).toBeCloseTo(-4 / 3, 11);
    // Vertical line slope must be undefined
    expect(evals.get('mVertSlope')?.status).toBe('undefined');
    expect(val('mCArea')).toBeCloseTo(Math.PI * 25, 10);
    expect(val('mCCirc')).toBeCloseTo(2 * Math.PI * 5, 10);
  });

  it('verifies all 5 geometric transformations and k=0 degeneracy rules', () => {
    const doc = makeDoc([
      pt('O', 'O', 1, -1),
      pt('P', 'P', 4, 3),
      pt('Q', 'Q', 7, 3),
      pt('R', 'R', 4, 7),
      { id: 'tri', name: 'T', kind: 'triangle', parents: ['P', 'Q', 'R'], vertices: ['P', 'Q', 'R'], visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } },
      { id: 'vec', name: 'v', kind: 'vector_two_points', parents: ['O', 'P'], from: 'O', to: 'P', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_VECTOR_STYLE } },
      { id: 'axis', name: 'l', kind: 'line_two_points', parents: ['O', 'Q'], p1: 'O', p2: 'Q', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_LINE_STYLE } },
      // Translate P by v = (3, 4) -> (7, 7)
      { id: 'tP', name: "P'", kind: 'transformed_object', parents: ['P', 'vec'], op: 'translate', sourceId: 'P', vectorId: 'vec', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE } },
      // Double reflection across line = identity
      { id: 'r1', name: 'R1', kind: 'transformed_object', parents: ['P', 'axis'], op: 'reflect_line', sourceId: 'P', axisId: 'axis', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE } },
      { id: 'r2', name: 'R2', kind: 'transformed_object', parents: ['r1', 'axis'], op: 'reflect_line', sourceId: 'r1', axisId: 'axis', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE } },
      // Rotate P by 90° around O=(1,-1): (4-1, 3-(-1))=(3,4) -> (-4,3) + (1,-1) = (-3, 2)
      { id: 'rotP', name: 'RotP', kind: 'transformed_object', parents: ['P', 'O'], op: 'rotate', sourceId: 'P', centerId: 'O', angleExpr: '90°', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE } },
      // Dilate triangle by k = -2 around O: Area' = k^2 * Area = 4 * 6 = 24
      { id: 'dilT', name: 'DilT', kind: 'transformed_object', parents: ['tri', 'O'], op: 'dilate', sourceId: 'tri', centerId: 'O', factorExpr: '-2', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POLYGON_STYLE } },
      // Dilate point by k = 0 -> collapses cleanly to center O (defined)
      { id: 'dilP0', name: 'DilP0', kind: 'transformed_object', parents: ['P', 'O'], op: 'dilate', sourceId: 'P', centerId: 'O', factorExpr: '0', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE } },
      // Dilate triangle by k = 0 -> degenerate (undefined)
      { id: 'dilT0', name: 'DilT0', kind: 'transformed_object', parents: ['tri', 'O'], op: 'dilate', sourceId: 'tri', centerId: 'O', factorExpr: '0', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POLYGON_STYLE } },
    ]);

    const evals = evaluateDocument(doc);
    const tP = evals.get('tP');
    expect(tP?.status === 'defined' && tP.kind === 'transformed_object' && tP.x).toBeCloseTo(7, 11);
    expect(tP?.status === 'defined' && tP.kind === 'transformed_object' && tP.y).toBeCloseTo(7, 11);

    const r2 = evals.get('r2');
    expect(r2?.status === 'defined' && r2.kind === 'transformed_object' && r2.x).toBeCloseTo(4, 10);
    expect(r2?.status === 'defined' && r2.kind === 'transformed_object' && r2.y).toBeCloseTo(3, 10);

    const rotP = evals.get('rotP');
    expect(rotP?.status === 'defined' && rotP.kind === 'transformed_object' && rotP.x).toBeCloseTo(-3, 10);
    expect(rotP?.status === 'defined' && rotP.kind === 'transformed_object' && rotP.y).toBeCloseTo(2, 10);

    const dilT = evals.get('dilT');
    expect(dilT?.status === 'defined' && dilT.kind === 'transformed_object' && dilT.area).toBeCloseTo(24, 9);

    const dilP0 = evals.get('dilP0');
    expect(dilP0?.status).toBe('defined');
    if (dilP0 && dilP0.kind === 'transformed_object') {
      expect(dilP0.x).toBeCloseTo(1, 11);
      expect(dilP0.y).toBeCloseTo(-1, 11);
    }

    expect(evals.get('dilT0')?.status).toBe('degenerate');
  });

  it('segments discontinuous functions (1/x, tan(x), sqrt(x), ln(x)) without false asymptote bridges', () => {
    const doc = makeDoc([
      { id: 'f1', name: 'f1', kind: 'function_plot', parents: [], paramName: 'x', expression: '1 / x', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_FUNCTION_STYLE } },
      { id: 'f2', name: 'f2', kind: 'function_plot', parents: [], paramName: 'x', expression: 'tan(x)', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_FUNCTION_STYLE } },
      { id: 'f3', name: 'f3', kind: 'function_plot', parents: [], paramName: 'x', expression: 'sqrt(x)', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_FUNCTION_STYLE } },
      { id: 'f4', name: 'f4', kind: 'function_plot', parents: [], paramName: 'x', expression: 'ln(x)', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_FUNCTION_STYLE } },
    ]);
    const evals = evaluateDocument(doc, {}, [-8, 8, 8, -8]);

    // 1/x must split into >= 2 segments (negative branch & positive branch) with no segment crossing x=0
    const ev1 = evals.get('f1');
    expect(ev1?.status === 'defined' && ev1.kind === 'function_plot').toBe(true);
    if (ev1 && ev1.kind === 'function_plot' && ev1.segments) {
      expect(ev1.segments.length).toBeGreaterThanOrEqual(2);
      for (const seg of ev1.segments) {
        const hasNeg = seg.some(([x]) => x < 0);
        const hasPos = seg.some(([x]) => x > 0);
        expect(hasNeg && hasPos).toBe(false);
      }
    }

    // tan(x) on [-8, 8] crosses 5 asymptotes -> >= 5 segments
    const ev2 = evals.get('f2');
    expect(ev2?.status === 'defined' && ev2.kind === 'function_plot' && (ev2.segments?.length ?? 0)).toBeGreaterThanOrEqual(5);

    // sqrt(x) and ln(x) must only contain x >= 0 (or x > 0)
    const ev3 = evals.get('f3');
    if (ev3 && ev3.kind === 'function_plot' && ev3.segments) {
      expect(ev3.segments.length).toBeGreaterThanOrEqual(1);
      for (const seg of ev3.segments) {
        for (const [x] of seg) expect(x).toBeGreaterThanOrEqual(0);
      }
    }
    const ev4 = evals.get('f4');
    if (ev4 && ev4.kind === 'function_plot' && ev4.segments) {
      expect(ev4.segments.length).toBeGreaterThanOrEqual(1);
      for (const seg of ev4.segments) {
        for (const [x] of seg) expect(x).toBeGreaterThan(0);
      }
    }
  });

  it('verifies conic section defining invariants (parabola, ellipse, hyperbola)', () => {
    const doc = makeDoc([
      pt('D1', 'D1', -5, -2),
      pt('D2', 'D2', 5, -2),
      { id: 'dir', name: 'dir', kind: 'line_two_points', parents: ['D1', 'D2'], p1: 'D1', p2: 'D2', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_LINE_STYLE } },
      pt('Fp', 'Fp', 0, 2),
      { id: 'par', name: 'par', kind: 'conic_parabola', parents: ['Fp', 'dir'], focusId: 'Fp', directrixId: 'dir', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONIC_STYLE } },
      pt('F1', 'F1', -3, 0),
      pt('F2', 'F2', 3, 0),
      pt('Pe', 'Pe', 0, 4), // PF1 + PF2 = 5 + 5 = 10 -> a = 5, b = 4
      { id: 'ell', name: 'ell', kind: 'conic_ellipse', parents: ['F1', 'F2', 'Pe'], focus1Id: 'F1', focus2Id: 'F2', throughPointId: 'Pe', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONIC_STYLE } },
      pt('Ph', 'Ph', 2, 0), // |PF1 - PF2| = |5 - 1| = 4 -> a = 2, c = 3, b = sqrt(5)
      { id: 'hyp', name: 'hyp', kind: 'conic_hyperbola', parents: ['F1', 'F2', 'Ph'], focus1Id: 'F1', focus2Id: 'F2', throughPointId: 'Ph', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONIC_STYLE } },
    ]);

    const evals = evaluateDocument(doc);
    // Parabola: every sampled point P satisfies d(P, Fp) == d(P, directrix y=-2)
    const par = evals.get('par');
    expect(par?.status === 'defined' && par.kind === 'conic_parabola').toBe(true);
    if (par && par.kind === 'conic_parabola' && par.segments) {
      for (const seg of par.segments) {
        for (const [x, y] of seg) {
          const dFocus = distance2D(x, y, 0, 2);
          const dDir = Math.abs(y - -2);
          expect(Math.abs(dFocus - dDir)).toBeLessThan(1e-8);
        }
      }
    }

    // Ellipse: every sampled point P satisfies PF1 + PF2 == 2a = 10
    const ell = evals.get('ell');
    expect(ell?.status === 'defined' && ell.kind === 'conic_ellipse').toBe(true);
    if (ell && ell.kind === 'conic_ellipse' && ell.segments) {
      expect(ell.semiMajorA).toBeCloseTo(5, 10);
      expect(ell.semiMinorB).toBeCloseTo(4, 10);
      for (const seg of ell.segments) {
        for (const [x, y] of seg) {
          const sum = distance2D(x, y, -3, 0) + distance2D(x, y, 3, 0);
          expect(Math.abs(sum - 10)).toBeLessThan(1e-8);
        }
      }
    }

    // Hyperbola: 2 branches, every sampled point P satisfies |PF1 - PF2| == 2a = 4
    const hyp = evals.get('hyp');
    expect(hyp?.status === 'defined' && hyp.kind === 'conic_hyperbola').toBe(true);
    if (hyp && hyp.kind === 'conic_hyperbola' && hyp.segments) {
      expect(hyp.segments.length).toBe(2);
      expect(hyp.semiMajorA).toBeCloseTo(2, 10);
      expect(hyp.semiMinorB).toBeCloseTo(Math.sqrt(5), 10);
      for (const seg of hyp.segments) {
        for (const [x, y] of seg) {
          const diff = Math.abs(distance2D(x, y, -3, 0) - distance2D(x, y, 3, 0));
          expect(Math.abs(diff - 4)).toBeLessThan(1e-7);
        }
      }
    }
  });

  it('passes 520 deterministic seeded randomized Phase 4 scenarios across measurements, transforms, functions, and conics', () => {
    const SEED = 20260401;
    const rng = createRng(SEED);
    const randCoord = () => (rng() - 0.5) * 20;

    let generated = 0;
    let valid = 0;
    let degenerate = 0;
    let failed = 0;
    const maxResiduals: Record<string, number> = {
      measurement: 0,
      transformation: 0,
      function_slider: 0,
      conic: 0,
    };

    // 1. 130 Measurement scenarios (triangle Heron area vs shoelace + angle sum = 180°)
    for (let i = 0; i < 130; i++) {
      generated++;
      const ax = randCoord(), ay = randCoord();
      const bx = randCoord(), by = randCoord();
      const cx = i < 10 ? ax + (bx - ax) * 0.5 : randCoord();
      const cy = i < 10 ? ay + (by - ay) * 0.5 : randCoord();

      const doc = makeDoc([
        pt('A', 'A', ax, ay),
        pt('B', 'B', bx, by),
        pt('C', 'C', cx, cy),
        { id: 'tri', name: 'T', kind: 'triangle', parents: ['A', 'B', 'C'], vertices: ['A', 'B', 'C'], visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } },
        { id: 'mA', name: 'mA', kind: 'measurement', parents: ['tri'], metric: 'polygon_area', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
        { id: 'a1', name: 'a1', kind: 'measurement', parents: ['B', 'A', 'C'], metric: 'angle_three_points', displayUnit: 'deg', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
        { id: 'a2', name: 'a2', kind: 'measurement', parents: ['A', 'B', 'C'], metric: 'angle_three_points', displayUnit: 'deg', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
        { id: 'a3', name: 'a3', kind: 'measurement', parents: ['A', 'C', 'B'], metric: 'angle_three_points', displayUnit: 'deg', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } },
      ]);
      const evs = evaluateDocument(doc);
      const ab = distance2D(ax, ay, bx, by);
      const bc = distance2D(bx, by, cx, cy);
      const ca = distance2D(cx, cy, ax, ay);
      const s = (ab + bc + ca) / 2;
      const heronArea = Math.sqrt(Math.max(0, s * (s - ab) * (s - bc) * (s - ca)));

      const mA = evs.get('mA');
      if (!mA || mA.status !== 'defined' || mA.kind !== 'measurement' || mA.value === undefined) {
        degenerate++;
        continue;
      }
      if (heronArea < 1e-5) {
        degenerate++;
        continue;
      }
      valid++;
      const resArea = Math.abs(mA.value - heronArea) / Math.max(1, heronArea);
      const ang1 = (evs.get('a1') as { angleDeg?: number }).angleDeg ?? 0;
      const ang2 = (evs.get('a2') as { angleDeg?: number }).angleDeg ?? 0;
      const ang3 = (evs.get('a3') as { angleDeg?: number }).angleDeg ?? 0;
      const resAng = Math.abs(ang1 + ang2 + ang3 - 180) / 180;
      const r = Math.max(resArea, resAng);
      maxResiduals.measurement = Math.max(maxResiduals.measurement!, r);
      if (r > 1e-6) failed++;
    }

    // 2. 130 Transformation scenarios (Rotation preserves distances; Dilation scales Area by k^2)
    for (let i = 0; i < 130; i++) {
      generated++;
      const ox = randCoord(), oy = randCoord();
      const ax = randCoord(), ay = randCoord();
      const bx = randCoord(), by = randCoord();
      const cx = randCoord(), cy = randCoord();
      const theta = (rng() - 0.5) * 360;
      const k = i < 10 ? 0 : (rng() > 0.5 ? 1 : -1) * (0.3 + rng() * 2.5);

      const doc = makeDoc([
        pt('O', 'O', ox, oy),
        pt('A', 'A', ax, ay),
        pt('B', 'B', bx, by),
        pt('C', 'C', cx, cy),
        { id: 'tri', name: 'T', kind: 'triangle', parents: ['A', 'B', 'C'], vertices: ['A', 'B', 'C'], visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } },
        { id: 'sT', name: 'th', kind: 'numeric_slider', parents: [], value: theta, min: -360, max: 360, step: 1, animate: false, speed: 1, animationMode: 'oscillate', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SLIDER_STYLE } },
        { id: 'sK', name: 'kk', kind: 'numeric_slider', parents: [], value: k, min: -5, max: 5, step: 0.1, animate: false, speed: 1, animationMode: 'oscillate', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SLIDER_STYLE } },
        { id: 'rot', name: 'R', kind: 'transformed_object', parents: ['tri', 'O', 'sT'], op: 'rotate', sourceId: 'tri', centerId: 'O', angleExpr: 'th°', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POLYGON_STYLE } },
        { id: 'dil', name: 'D', kind: 'transformed_object', parents: ['rot', 'O', 'sK'], op: 'dilate', sourceId: 'rot', centerId: 'O', factorExpr: 'kk', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POLYGON_STYLE } },
      ]);

      const evs = evaluateDocument(doc);
      const t0 = evs.get('tri');
      const d0 = evs.get('dil');
      if (k === 0 || !t0 || t0.status !== 'defined' || t0.kind !== 'triangle' || (t0.area ?? 0) < 1e-5) {
        degenerate++;
        if (k === 0 && d0?.status === 'defined') failed++;
        continue;
      }
      if (!d0 || d0.status !== 'defined' || d0.kind !== 'transformed_object' || d0.area === undefined) {
        failed++;
        continue;
      }
      valid++;
      const expectedArea = k * k * (t0.area ?? 0);
      const r = Math.abs(d0.area - expectedArea) / Math.max(1, expectedArea);
      maxResiduals.transformation = Math.max(maxResiduals.transformation!, r);
      if (r > 1e-7) failed++;
    }

    // 3. 130 Cross-domain Function + Slider + PointExpression scenarios
    for (let i = 0; i < 130; i++) {
      generated++;
      const a = (rng() - 0.5) * 6;
      const b = (rng() - 0.5) * 6;
      const c = (rng() - 0.5) * 6;
      const x0 = (rng() - 0.5) * 8;

      const doc = makeDoc([
        { id: 'sa', name: 'a', kind: 'numeric_slider', parents: [], value: a, min: -10, max: 10, step: 0.1, animate: false, speed: 1, animationMode: 'oscillate', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SLIDER_STYLE } },
        { id: 'sb', name: 'b', kind: 'numeric_slider', parents: [], value: b, min: -10, max: 10, step: 0.1, animate: false, speed: 1, animationMode: 'oscillate', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SLIDER_STYLE } },
        { id: 'sc', name: 'c', kind: 'numeric_slider', parents: [], value: c, min: -10, max: 10, step: 0.1, animate: false, speed: 1, animationMode: 'oscillate', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SLIDER_STYLE } },
        { id: 'fn', name: 'f', kind: 'function_plot', parents: ['sa', 'sb', 'sc'], paramName: 'x', expression: 'a*x^2 + b*x + c', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_FUNCTION_STYLE } },
        { id: 'pt', name: 'P', kind: 'point_expression', parents: ['fn'], xExpr: `${x0}`, yExpr: `f(${x0})`, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE } },
      ]);
      const evs = evaluateDocument(doc);
      const pEv = evs.get('pt');
      if (!pEv || pEv.status !== 'defined' || pEv.kind !== 'point_expression' || pEv.y === undefined) {
        failed++;
        continue;
      }
      valid++;
      const expectedY = a * x0 * x0 + b * x0 + c;
      const r = Math.abs(pEv.y - expectedY) / Math.max(1, Math.abs(expectedY));
      maxResiduals.function_slider = Math.max(maxResiduals.function_slider!, r);
      if (r > 1e-10) failed++;
    }

    // 4. 130 Conic scenarios (Ellipse PF1+PF2 = 2a and Hyperbola |PF1-PF2| = 2a)
    for (let i = 0; i < 130; i++) {
      generated++;
      const cx = (rng() - 0.5) * 6;
      const cy = (rng() - 0.5) * 6;
      const cDist = 0.5 + rng() * 3;
      const angle = rng() * Math.PI;
      const f1x = cx - cDist * Math.cos(angle);
      const f1y = cy - cDist * Math.sin(angle);
      const f2x = cx + cDist * Math.cos(angle);
      const f2y = cy + cDist * Math.sin(angle);
      const px = cx + (rng() - 0.5) * 10;
      const py = cy + (rng() - 0.5) * 10;

      const isEllipse = i % 2 === 0;
      const doc = makeDoc([
        pt('F1', 'F1', f1x, f1y),
        pt('F2', 'F2', f2x, f2y),
        pt('P', 'P', px, py),
        isEllipse
          ? { id: 'con', name: 'E', kind: 'conic_ellipse', parents: ['F1', 'F2', 'P'], focus1Id: 'F1', focus2Id: 'F2', throughPointId: 'P', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONIC_STYLE } }
          : { id: 'con', name: 'H', kind: 'conic_hyperbola', parents: ['F1', 'F2', 'P'], focus1Id: 'F1', focus2Id: 'F2', throughPointId: 'P', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONIC_STYLE } },
      ]);
      const evs = evaluateDocument(doc);
      const cEv = evs.get('con');
      if (!cEv || cEv.status !== 'defined' || !('segments' in cEv) || !cEv.segments || cEv.segments.length === 0) {
        degenerate++;
        continue;
      }
      valid++;
      const target2a = isEllipse
        ? distance2D(px, py, f1x, f1y) + distance2D(px, py, f2x, f2y)
        : Math.abs(distance2D(px, py, f1x, f1y) - distance2D(px, py, f2x, f2y));
      // Verify 5 sampled points on the curve satisfy the exact focal invariant
      const seg = cEv.segments[0]!;
      const step = Math.max(1, Math.floor(seg.length / 5));
      for (let k = 0; k < seg.length; k += step) {
        const [sx, sy] = seg[k]!;
        const val = isEllipse
          ? distance2D(sx, sy, f1x, f1y) + distance2D(sx, sy, f2x, f2y)
          : Math.abs(distance2D(sx, sy, f1x, f1y) - distance2D(sx, sy, f2x, f2y));
        const r = Math.abs(val - target2a) / Math.max(1, target2a);
        maxResiduals.conic = Math.max(maxResiduals.conic!, r);
        if (r > 1e-6) failed++;
      }
    }

    console.info(
      `[Phase 4 Randomized Suite] seed=${SEED} generated=${generated} valid=${valid} degenerate=${degenerate} failed=${failed} maxResiduals=${JSON.stringify(maxResiduals)}`
    );
    expect(generated).toBe(520);
    expect(failed).toBe(0);
    expect(valid).toBeGreaterThan(450);
  });
});
