import { describe, expect, it } from 'vitest';
import {
  solveConicThrough5Points,
  solveParabolaThrough4Points,
} from '../../src/geometry/constructions/conicThroughPoints';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  DEFAULT_BOUNDING_BOX,
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_CONIC_STYLE,
  DEFAULT_DERIVED_POINT_STYLE,
  DEFAULT_LINE_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_SLIDER_STYLE,
  DEFAULT_VECTOR_STYLE,
  type GeoObjectDefinition,
  type GeometryDocument,
} from '../../src/geometry/model/document';
import {
  computeSharedSquareGridStep,
  computeSquareGridMetrics,
} from '../../src/geometry/validation/gridMetrics';
import { ToolController } from '../../src/tools/toolController';

function makeDoc(items: GeoObjectDefinition[]): GeometryDocument {
  const now = '2026-12-15T00:00:00.000Z';
  const objects: Record<string, GeoObjectDefinition> = {};
  const constructionOrder: string[] = [];
  for (const item of items) {
    objects[item.id] = item;
    constructionOrder.push(item.id);
  }
  return {
    schemaVersion: 10,
    id: 'test_a51',
    metadata: { title: 'Phase A5.1 Math Test', locale: 'en', createdAt: now, updatedAt: now },
    viewport: {
      boundingBox: [...DEFAULT_BOUNDING_BOX],
      showAxes: true,
      showGrid: true,
      snapToGrid: false,
      gridStep: 1,
      gridMode: 'cartesian',
    },
    objects,
    constructionOrder,
  };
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

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pt5 = readonly [[number, number], [number, number], [number, number], [number, number], [number, number]];
type Pt4 = readonly [[number, number], [number, number], [number, number], [number, number]];

function rotateTranslateScale(
  pts: Array<[number, number]>,
  theta: number,
  tx: number,
  ty: number,
  s: number
): Array<[number, number]> {
  const c = Math.cos(theta);
  const sn = Math.sin(theta);
  return pts.map(([x, y]) => [s * (c * x - sn * y) + tx, s * (sn * x + c * y) + ty]);
}

describe('Phase A5.1A — General Conic Through Five Points', () => {
  it('recovers circle, rotated ellipse, hyperbola, parabola, and conic through origin (F = 0)', () => {
    // 1. Circle (x - 1)^2 + (y + 2)^2 = 9
    const circlePts: Array<[number, number]> = [0, 1.1, 2.3, 3.7, 5.1].map((t) => [
      1 + 3 * Math.cos(t),
      -2 + 3 * Math.sin(t),
    ]);
    const cRes = solveConicThrough5Points(circlePts as unknown as Pt5);
    expect(cRes.status).toBe('defined');
    expect(cRes.analysis?.classification).toBe('circle');
    expect(cRes.maxPointResidual).toBeLessThan(1e-8);
    expect(cRes.analysis?.radius).toBeCloseTo(3, 5);
    expect(cRes.analysis?.center?.[0]).toBeCloseTo(1, 5);
    expect(cRes.analysis?.center?.[1]).toBeCloseTo(-2, 5);

    // 2. Rotated ellipse (a=4, b=1.5, rotated by 35 deg, shifted to (2, -1))
    const ellPts = rotateTranslateScale(
      [0.1, 1.4, 2.7, 4.1, 5.5].map((t) => [4 * Math.cos(t), 1.5 * Math.sin(t)]),
      (35 * Math.PI) / 180,
      2,
      -1,
      1
    );
    const eRes = solveConicThrough5Points(ellPts as unknown as Pt5);
    expect(eRes.status).toBe('defined');
    expect(eRes.analysis?.classification).toBe('ellipse');
    expect(eRes.maxPointResidual).toBeLessThan(1e-8);
    expect(eRes.analysis?.semiMajor).toBeCloseTo(4, 4);
    expect(eRes.analysis?.semiMinor).toBeCloseTo(1.5, 4);

    // 3. Rotated hyperbola
    const hypPts = rotateTranslateScale(
      [
        [2 * Math.cosh(-1), Math.sinh(-1)],
        [2 * Math.cosh(0), Math.sinh(0)],
        [2 * Math.cosh(1.2), Math.sinh(1.2)],
        [-2 * Math.cosh(-0.8), Math.sinh(-0.8)],
        [-2 * Math.cosh(0.9), Math.sinh(0.9)],
      ],
      (28 * Math.PI) / 180,
      -1,
      2,
      1
    );
    const hRes = solveConicThrough5Points(hypPts as unknown as Pt5);
    expect(hRes.status).toBe('defined');
    expect(hRes.analysis?.classification).toBe('hyperbola');
    expect(hRes.maxPointResidual).toBeLessThan(1e-7);

    // 4. Rotated parabola passing through origin (F = 0!)
    const parPts = rotateTranslateScale(
      [-2, -1, 0, 1.5, 3].map((t) => [t, 0.5 * t * t]),
      (42 * Math.PI) / 180,
      0,
      0,
      1
    );
    const pRes = solveConicThrough5Points(parPts as unknown as Pt5);
    expect(pRes.status).toBe('defined');
    expect(pRes.analysis?.classification).toBe('parabola');
    expect(pRes.maxPointResidual).toBeLessThan(1e-8);
    expect(Math.abs(pRes.coefficients!.F)).toBeLessThan(1e-7);
  });

  it('classifies degenerate 5-point configurations (intersecting lines, parallel lines) and rejects duplicate/collinear points', () => {
    // Intersecting lines y = 0 and x = 0 (3 points on y=0, 2 points on x=0 -> unique reducible conic x*y = 0)
    const interRes = solveConicThrough5Points([
      [1, 0],
      [2, 0],
      [-3, 0],
      [0, 1],
      [0, -2],
    ]);
    expect(interRes.status).toBe('defined');
    expect(interRes.analysis?.classification).toBe('intersecting_lines');
    expect(interRes.maxPointResidual).toBeLessThan(1e-8);

    // Parallel lines y = 1 and y = -1
    const parRes = solveConicThrough5Points([
      [-2, 1],
      [0, 1],
      [3, 1],
      [-1, -1],
      [2, -1],
    ]);
    expect(parRes.status).toBe('defined');
    expect(parRes.analysis?.classification).toBe('parallel_lines');
    expect(parRes.maxPointResidual).toBeLessThan(1e-8);

    // Duplicate points -> underdetermined
    const dupRes = solveConicThrough5Points([
      [0, 0],
      [0, 0],
      [1, 1],
      [2, 0],
      [1, -1],
    ]);
    expect(dupRes.status).not.toBe('defined');

    // 5 collinear points -> rank < 5 -> underdetermined
    const colRes = solveConicThrough5Points([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ]);
    expect(colRes.status).not.toBe('defined');
  });

  it('passes 60 seeded rigid/scale metamorphic invariance cases for 5-point conics', () => {
    const rng = mulberry32(20260501);
    let maxRes = 0;
    for (let i = 0; i < 60; i++) {
      const mode = i % 3;
      const theta = (rng() - 0.5) * Math.PI;
      const tx = (rng() - 0.5) * 10;
      const ty = (rng() - 0.5) * 10;
      const scale = 0.25 + rng() * 4;
      let basePts: Array<[number, number]>;
      let expectedClass: string;
      if (mode === 0) {
        const a = 1.5 + rng() * 2;
        const b = 0.7 + rng() * 1.2;
        const [a0, b0] = Math.abs(a - b) < 0.25 ? [a + 0.5, b] : [a, b];
        basePts = [0.2, 1.3, 2.5, 3.9, 5.1].map((t) => [a0 * Math.cos(t), b0 * Math.sin(t)]);
        expectedClass = 'ellipse';
      } else if (mode === 1) {
        const a = 1 + rng() * 1.5;
        const b = 1 + rng() * 1.5;
        basePts = [-1.2, -0.3, 0.9].map((t) => [a * Math.cosh(t), b * Math.sinh(t)] as [number, number]).concat(
          [-0.7, 0.8].map((t) => [-a * Math.cosh(t), b * Math.sinh(t)] as [number, number])
        );
        expectedClass = 'hyperbola';
      } else {
        const p = 0.4 + rng() * 1.2;
        basePts = [-2.2, -0.9, 0.1, 1.2, 2.5].map((t) => [t, p * t * t]);
        expectedClass = 'parabola';
      }
      const transformed = rotateTranslateScale(basePts, theta, tx, ty, scale);
      const res = solveConicThrough5Points(transformed as unknown as Pt5);
      expect(res.status).toBe('defined');
      expect(res.analysis?.classification).toBe(expectedClass);
      expect(res.maxPointResidual).toBeLessThan(1e-7);
      maxRes = Math.max(maxRes, res.maxPointResidual);
    }
    expect(maxRes).toBeLessThan(1e-7);
  });
});

describe('Phase A5.1B — General Rotated Parabola Through Four Points', () => {
  it('detects parallelogram/rectangle as degenerate-only (0 nondegenerate parabolas) and finds 2 distinct rotated parabolas for a general convex quad', () => {
    // Mathematically, a rectangle/parallelogram has two pairs of parallel lines in its conic pencil,
    // exhausting both roots of B^2 - 4AC = 0; therefore NO nondegenerate parabola passes through its 4 vertices.
    const rectRes = solveParabolaThrough4Points([
      [0, 0],
      [3, 0],
      [3, 2],
      [0, 2],
    ]);
    expect(rectRes.status).toBe('degenerate_only');
    expect(rectRes.solutions.length).toBe(0);

    // General non-parallelogram convex quadrilateral -> exactly 2 distinct rotated parabolas
    const pts: Array<[number, number]> = [
      [-2, -1],
      [2.5, -0.5],
      [1.8, 2.2],
      [-1.4, 1.9],
    ];
    const res = solveParabolaThrough4Points(pts as unknown as Pt4);
    expect(res.status).toBe('two_parabolas');
    expect(res.solutions.length).toBe(2);
    for (const sol of res.solutions) {
      expect(sol.analysis.classification).toBe('parabola');
      expect(sol.maxPointResidual).toBeLessThan(1e-8);
      // Verify B^2 - 4AC ~ 0
      const { A, B, C } = sol.coefficients;
      const norm = Math.hypot(A, B, C);
      expect(Math.abs(B * B - 4 * A * C) / (norm * norm)).toBeLessThan(1e-8);
    }
    // Branches must have distinct principal axis directions
    const dir0 = res.solutions[0]!.analysis.principalAxes[0]!;
    const dir1 = res.solutions[1]!.analysis.principalAxes[0]!;
    const v0x = dir0.p2[0] - dir0.p1[0];
    const v0y = dir0.p2[1] - dir0.p1[1];
    const v1x = dir1.p2[0] - dir1.p1[0];
    const v1y = dir1.p2[1] - dir1.p1[1];
    const cross = Math.abs(v0x * v1y - v0y * v1x) / (Math.hypot(v0x, v0y) * Math.hypot(v1x, v1y));
    expect(cross).toBeGreaterThan(0.1);
  });

  it('finds 2 rotated parabolas through a general rotated convex quadrilateral', () => {
    const pts = rotateTranslateScale(
      [
        [-2, -1],
        [2.5, -0.5],
        [1.8, 2.2],
        [-1.4, 1.9],
      ],
      (33 * Math.PI) / 180,
      1.5,
      -0.7,
      1.2
    );
    const res = solveParabolaThrough4Points(pts as unknown as Pt4);
    expect(res.status).toBe('two_parabolas');
    expect(res.solutions.length).toBe(2);
    for (const sol of res.solutions) {
      expect(sol.analysis.classification).toBe('parabola');
      expect(sol.maxPointResidual).toBeLessThan(1e-7);
    }
  });

  it('returns 0 real parabolas when one point lies strictly inside the triangle of the other three', () => {
    // Non-convex configuration: (0,0) is strictly inside triangle (-3,-1), (3,-1), (0,3)
    const res = solveParabolaThrough4Points([
      [-3, -1],
      [3, -1],
      [0, 3],
      [0, 0],
    ]);
    expect(res.status).toBe('no_parabola');
    expect(res.solutions.length).toBe(0);
  });

  it('rejects duplicate points and 3 collinear points (no nondegenerate parabola)', () => {
    const dup = solveParabolaThrough4Points([
      [0, 0],
      [0, 0],
      [2, 1],
      [1, 3],
    ]);
    expect(dup.ok).toBe(false);

    // 3 collinear points on y = 0 plus (0, 2) -> only degenerate conic, never nondegenerate parabola
    const col3 = solveParabolaThrough4Points([
      [-2, 0],
      [0, 0],
      [2, 0],
      [0, 2],
    ]);
    expect(col3.solutions.length).toBe(0);
    expect(col3.ok).toBe(false);
  });

  it('updates dynamically in GeometryDocument when a parent point moves', () => {
    const doc = makeDoc([
      pt('A', 'A', -2, -1),
      pt('B', 'B', 2.5, -0.5),
      pt('C', 'C', 1.8, 2.2),
      pt('D', 'D', -1.4, 1.9),
      {
        id: 'p4_0',
        name: 'parab1',
        kind: 'parabola_four_points',
        parents: ['A', 'B', 'C', 'D'],
        points: ['A', 'B', 'C', 'D'],
        branchIndex: 0,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CONIC_STYLE },
      },
    ]);
    const ev1 = evaluateDocument(doc).get('p4_0');
    expect(ev1?.status).toBe('defined');
    expect(ev1?.kind === 'parabola_four_points' && ev1.solutionCount).toBe(2);

    // Move D inside triangle ABC -> becomes undefined cleanly!
    const movedDoc: GeometryDocument = {
      ...doc,
      objects: {
        ...doc.objects,
        D: pt('D', 'D', 0.8, 0.2),
      },
    };
    const ev2 = evaluateDocument(movedDoc).get('p4_0');
    expect(ev2?.status).toBe('undefined');
  });
});

describe('Phase A5.1C — Transformation Interoperability (Dilation, Negative/Zero Scale, Nested)', () => {
  it('intersects dilated circle with line and with another circle, including negative scale and zero-scale degeneracy', () => {
    const doc = makeDoc([
      pt('O', 'O', 0, 0),
      pt('R', 'R', 1, 0),
      {
        id: 'c1',
        name: 'c1',
        kind: 'circle_center_point',
        parents: ['O', 'R'],
        center: 'O',
        through: 'R',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE },
      },
      {
        id: 'k',
        name: 'k',
        kind: 'numeric_slider',
        parents: [],
        value: 3,
        min: -5,
        max: 5,
        step: 0.5,
        animate: false,
        speed: 1,
        animationMode: 'oscillate',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_SLIDER_STYLE },
      },
      {
        id: 'c1_dil',
        name: 'c1_dil',
        kind: 'transformed_object',
        parents: ['c1', 'O', 'k'],
        op: 'dilate',
        sourceId: 'c1',
        centerId: 'O',
        factorExpr: 'k',
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_CIRCLE_STYLE },
      },
      pt('L1', 'L1', -5, 0),
      pt('L2', 'L2', 5, 0),
      {
        id: 'l1',
        name: 'l1',
        kind: 'line_two_points',
        parents: ['L1', 'L2'],
        p1: 'L1',
        p2: 'L2',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_LINE_STYLE },
      },
      {
        id: 'ix0',
        name: 'I1',
        kind: 'intersection_point',
        parents: ['c1_dil', 'l1'],
        obj1: 'c1_dil',
        obj2: 'l1',
        branchIndex: 0,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_DERIVED_POINT_STYLE },
      },
      {
        id: 'ix1',
        name: 'I2',
        kind: 'intersection_point',
        parents: ['c1_dil', 'l1'],
        obj1: 'c1_dil',
        obj2: 'l1',
        branchIndex: 1,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_DERIVED_POINT_STYLE },
      },
    ]);

    // k = 3 -> circle radius 3, intersects y=0 at (±3, 0)
    const evals3 = evaluateDocument(doc);
    const ix0 = evals3.get('ix0');
    const ix1 = evals3.get('ix1');
    expect(ix0?.status).toBe('defined');
    expect(ix1?.status).toBe('defined');
    const xs = [
      ix0 && 'x' in ix0 ? ix0.x! : NaN,
      ix1 && 'x' in ix1 ? ix1.x! : NaN,
    ].sort((a, b) => a - b);
    expect(xs[0]).toBeCloseTo(-3, 6);
    expect(xs[1]).toBeCloseTo(3, 6);

    // Negative dilation k = -2 -> radius |k| * 1 = 2, intersects y=0 at (±2, 0)
    const evalsNeg = evaluateDocument(doc, { k: { value: -2 } });
    const neg0 = evalsNeg.get('ix0');
    const neg1 = evalsNeg.get('ix1');
    expect(neg0?.status).toBe('defined');
    expect(neg1?.status).toBe('defined');
    const negXs = [
      neg0 && 'x' in neg0 ? neg0.x! : NaN,
      neg1 && 'x' in neg1 ? neg1.x! : NaN,
    ].sort((a, b) => a - b);
    expect(negXs[0]).toBeCloseTo(-2, 6);
    expect(negXs[1]).toBeCloseTo(2, 6);

    // Zero dilation k = 0 -> dilated circle is degenerate, intersections are undefined
    const evalsZero = evaluateDocument(doc, { k: { value: 0 } });
    expect(evalsZero.get('c1_dil')?.status).toBe('degenerate');
    expect(evalsZero.get('ix0')?.status).not.toBe('defined');
    expect(evalsZero.get('ix1')?.status).not.toBe('defined');

    // Interactive ToolController `intersect` accepts dilated circle + line!
    const tc = new ToolController();
    tc.setTool('intersect');
    const baseCtx = {
      doc,
      locale: 'en' as const,
      circleRadius: 2,
      regularSides: 5,
      regularOrientation: 'ccw' as const,
      textContent: '',
    };
    const click1 = tc.handleClick({ ...baseCtx, world: [3, 0], hitObjectId: 'c1_dil' });
    expect(click1.invalidMessage).toBeUndefined();
    expect(click1.hasInProgressStep).toBe(true);
    const click2 = tc.handleClick({ ...baseCtx, world: [0, 0], hitObjectId: 'l1' });
    expect(click2.invalidMessage).toBeUndefined();
    expect(click2.commitItems?.length).toBe(2);
    expect(click2.commitItems?.[0]?.kind).toBe('intersection_point');
  });

  it('supports nested transformed objects (Dilate of Translate of Circle intersected with Rotated Line)', () => {
    const doc = makeDoc([
      pt('O', 'O', 0, 0),
      pt('R', 'R', 1, 0),
      {
        id: 'c1',
        name: 'c1',
        kind: 'circle_center_point',
        parents: ['O', 'R'],
        center: 'O',
        through: 'R',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE },
      },
      pt('V0', 'V0', 0, 0),
      pt('V1', 'V1', 2, 0),
      {
        id: 'v1',
        name: 'v1',
        kind: 'vector_two_points',
        parents: ['V0', 'V1'],
        from: 'V0',
        to: 'V1',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_VECTOR_STYLE },
      },
      {
        id: 'c_tr',
        name: 'c_tr',
        kind: 'transformed_object',
        parents: ['c1', 'v1'],
        op: 'translate',
        sourceId: 'c1',
        vectorId: 'v1',
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_CIRCLE_STYLE },
      },
      {
        id: 'c_tr_dil',
        name: 'c_tr_dil',
        kind: 'transformed_object',
        parents: ['c_tr', 'O'],
        op: 'dilate',
        sourceId: 'c_tr',
        centerId: 'O',
        factorExpr: '2',
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_CIRCLE_STYLE },
      },
      pt('L1', 'L1', 0, 0),
      pt('L2', 'L2', 0, 4),
      {
        id: 'l_vert',
        name: 'l_vert',
        kind: 'line_two_points',
        parents: ['L1', 'L2'],
        p1: 'L1',
        p2: 'L2',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_LINE_STYLE },
      },
      {
        id: 'l_rot',
        name: 'l_rot',
        kind: 'transformed_object',
        parents: ['l_vert', 'O'],
        op: 'rotate',
        sourceId: 'l_vert',
        centerId: 'O',
        angleExpr: '90°',
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_LINE_STYLE },
      },
      {
        id: 'ix_nested',
        name: 'I_n',
        kind: 'intersection_point',
        parents: ['c_tr_dil', 'l_rot'],
        obj1: 'c_tr_dil',
        obj2: 'l_rot',
        branchIndex: 0,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_DERIVED_POINT_STYLE },
      },
    ]);

    // c_tr has center (2,0), r=1; c_tr_dil has center (4,0), r=2; l_rot is y=0 -> intersects at (2,0) & (6,0)
    const evals = evaluateDocument(doc);
    const ix = evals.get('ix_nested');
    expect(ix?.status).toBe('defined');
    if (ix && 'x' in ix && ix.x !== undefined && ix.y !== undefined) {
      expect(ix.y).toBeCloseTo(0, 6);
      expect(Math.abs(Math.hypot(ix.x - 4, ix.y) - 2)).toBeLessThan(1e-6);
    }
  });
});

describe('Phase A5.1E — Square Cartesian Grid Metrics', () => {
  it('enforces gridStepX === gridStepY and gridCellWidthPx === gridCellHeightPx across all aspect ratios and zoom levels', () => {
    const viewports: Array<{ w: number; h: number; scale: number }> = [
      { w: 1920, h: 900, scale: 50 }, // wide desktop
      { w: 2560, h: 800, scale: 80 }, // ultrawide
      { w: 390, h: 844, scale: 35 }, // mobile portrait
      { w: 800, h: 800, scale: 40 }, // square
      { w: 1280, h: 720, scale: 5000 }, // deep zoom-in
      { w: 1280, h: 720, scale: 0.05 }, // deep zoom-out
    ];

    for (const vp of viewports) {
      const halfW = vp.w / (2 * vp.scale);
      const halfH = vp.h / (2 * vp.scale);
      const bbox: [number, number, number, number] = [-halfW, halfH, halfW, -halfH];
      const step = computeSharedSquareGridStep(bbox, vp.w, vp.h, 64);
      const metrics = computeSquareGridMetrics(bbox, vp.w, vp.h, step);

      expect(metrics.gridStep).toBe(step);
      expect(Math.abs(metrics.pixelsPerWorldUnitX - metrics.pixelsPerWorldUnitY)).toBeLessThan(1e-9);
      expect(Math.abs(metrics.gridCellWidthPx - metrics.gridCellHeightPx)).toBeLessThan(1e-9);
      expect(metrics.aspectRatio).toBeCloseTo(1, 9);

      // Step must be a clean {1, 2, 5} * 10^k multiple
      const mag = Math.pow(10, Math.floor(Math.log10(step)));
      const mantissa = step / mag;
      expect([1, 2, 5].some((m) => Math.abs(mantissa - m) < 1e-6)).toBe(true);
    }
  });
});
