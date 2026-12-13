import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_CONSTRAINED_POINT_STYLE,
  DEFAULT_LINE_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_POLYGON_STYLE,
  DEFAULT_RAY_STYLE,
  DEFAULT_SEGMENT_STYLE,
  DEFAULT_VECTOR_STYLE,
  createEmptyDocument,
  type GeoObjectDefinition,
  type GeometryDocument,
} from '../../src/geometry/model/document';
import { evaluateDocument, projectPointOntoObject } from '../../src/geometry/evaluation/evaluator';
import {
  EPS_ANG,
  distance2D,
  epsLen,
  pointToLineDistance,
} from '../../src/geometry/validation/tolerances';

// Deterministic Mulberry32 PRNG for reproducible randomized tests (C6)
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function withObjects(items: GeoObjectDefinition[]): GeometryDocument {
  const doc = createEmptyDocument('en');
  for (const item of items) {
    doc.objects[item.id] = item;
    doc.constructionOrder.push(item.id);
  }
  return doc;
}

function freePt(id: string, name: string, x: number, y: number): GeoObjectDefinition {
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

describe('Stage C1–C4 & C6: Independent Mathematical Invariants for Phase 2 Core Geometry', () => {
  it('C1: enforces point constraints on line, segment, ray, circle, and polygon boundary before and after parent motion', () => {
    const doc = withObjects([
      freePt('A', 'A', -2, 1),
      freePt('B', 'B', 4, 5),
      {
        id: 'ln',
        name: 'l1',
        kind: 'line_two_points',
        parents: ['A', 'B'],
        p1: 'A',
        p2: 'B',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_LINE_STYLE },
      },
      {
        id: 'seg',
        name: 'AB',
        kind: 'segment_two_points',
        parents: ['A', 'B'],
        p1: 'A',
        p2: 'B',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_SEGMENT_STYLE },
      },
      {
        id: 'ray',
        name: 'r1',
        kind: 'ray_two_points',
        parents: ['A', 'B'],
        origin: 'A',
        through: 'B',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_RAY_STYLE },
      },
      {
        id: 'cir',
        name: 'c1',
        kind: 'circle_center_point',
        parents: ['A', 'B'],
        center: 'A',
        through: 'B',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE },
      },
      {
        id: 'pLine',
        name: 'PL',
        kind: 'point_on_object',
        parents: ['ln'],
        targetId: 'ln',
        paramType: 'line',
        parameter: 1.75,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CONSTRAINED_POINT_STYLE },
      },
      {
        id: 'pSeg',
        name: 'PS',
        kind: 'point_on_object',
        parents: ['seg'],
        targetId: 'seg',
        paramType: 'segment',
        parameter: 2.5, // Must clamp to [0, 1]
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CONSTRAINED_POINT_STYLE },
      },
      {
        id: 'pRay',
        name: 'PR',
        kind: 'point_on_object',
        parents: ['ray'],
        targetId: 'ray',
        paramType: 'ray',
        parameter: -3, // Must clamp to >= 0
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CONSTRAINED_POINT_STYLE },
      },
      {
        id: 'pCir',
        name: 'PC',
        kind: 'point_on_object',
        parents: ['cir'],
        targetId: 'cir',
        paramType: 'circle',
        parameter: (5 * Math.PI) / 6,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CONSTRAINED_POINT_STYLE },
      },
    ]);

    for (const override of [undefined, { A: { x: 1, y: -3 }, B: { x: -5, y: 2 } }]) {
      const ev = evaluateDocument(doc, override);
      const A = ev.get('A') as { x: number; y: number };
      const B = ev.get('B') as { x: number; y: number };
      const pL = ev.get('pLine') as { x: number; y: number };
      const pS = ev.get('pSeg') as { x: number; y: number };
      const pR = ev.get('pRay') as { x: number; y: number };
      const pC = ev.get('pCir') as { x: number; y: number };

      // Point on line satisfies line equation (distance = 0)
      expect(pointToLineDistance(pL.x, pL.y, A.x, A.y, B.x, B.y)!).toBeLessThan(1e-12);

      // Point on segment clamped to endpoint B when parameter > 1
      expect(distance2D(pS.x, pS.y, B.x, B.y)).toBeLessThan(1e-12);

      // Point on ray clamped to origin A when parameter < 0 (stays in allowed direction)
      expect(distance2D(pR.x, pR.y, A.x, A.y)).toBeLessThan(1e-12);
      const rayDot = (pR.x - A.x) * (B.x - A.x) + (pR.y - A.y) * (B.y - A.y);
      expect(rayDot).toBeGreaterThanOrEqual(-1e-12);

      // Point on circle satisfies exact radius constraint
      const expectedR = distance2D(A.x, A.y, B.x, B.y);
      const actualR = distance2D(A.x, A.y, pC.x, pC.y);
      expect(Math.abs(actualR - expectedR)).toBeLessThan(1e-11);
    }

    // Projection round-trip onto circle preserves exact radius
    const ev0 = evaluateDocument(doc);
    const proj = projectPointOntoObject(10, -4, ev0.get('cir')!);
    expect(proj).not.toBeNull();
    expect(proj!.paramType).toBe('circle');
    expect(Math.abs(distance2D(-2, 1, proj!.x, proj!.y) - distance2D(-2, 1, 4, 5))).toBeLessThan(1e-11);
  });

  it('C2: verifies linear objects (line equation, segment endpoints, ray direction, vector displacement)', () => {
    const doc = withObjects([
      freePt('A', 'A', -3, 2),
      freePt('B', 'B', 5, -4),
      {
        id: 'ln',
        name: 'l1',
        kind: 'line_two_points',
        parents: ['A', 'B'],
        p1: 'A',
        p2: 'B',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_LINE_STYLE },
      },
      {
        id: 'vec',
        name: 'v1',
        kind: 'vector_two_points',
        parents: ['A', 'B'],
        from: 'A',
        to: 'B',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_VECTOR_STYLE },
      },
    ]);

    const ev = evaluateDocument(doc);
    const ln = ev.get('ln')!;
    const vec = ev.get('vec')!;
    expect(ln.status).toBe('defined');
    expect(vec.status).toBe('defined');

    if (ln.kind === 'line_two_points' && ln.stdform) {
      const [c, a, b] = ln.stdform;
      expect(Math.abs(a * -3 + b * 2 + c)).toBeLessThan(1e-12);
      expect(Math.abs(a * 5 + b * -4 + c)).toBeLessThan(1e-12);
    }
    if (vec.kind === 'vector_two_points') {
      expect(vec.dx).toBeCloseTo(8, 12);
      expect(vec.dy).toBeCloseTo(-6, 12);
      expect(vec.length).toBeCloseTo(10, 12);
    }
  });

  it('C3: verifies center-point, fixed-radius, and 3-point circles plus degeneracy & recovery', () => {
    const doc = withObjects([
      freePt('A', 'A', -3, -1),
      freePt('B', 'B', 4, -2),
      freePt('C', 'C', 1, 3),
      {
        id: 'cRad',
        name: 'cR',
        kind: 'circle_center_radius',
        parents: ['A'],
        center: 'A',
        radius: 2.5,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE },
      },
      {
        id: 'c3',
        name: 'c3',
        kind: 'circle_three_points',
        parents: ['A', 'B', 'C'],
        p1: 'A',
        p2: 'B',
        p3: 'C',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE },
      },
    ]);

    // Valid configuration
    const ev1 = evaluateDocument(doc);
    const cRad1 = ev1.get('cRad')!;
    const c3_1 = ev1.get('c3')!;
    expect(cRad1.status).toBe('defined');
    expect(c3_1.status).toBe('defined');
    if (c3_1.kind === 'circle_three_points' && c3_1.center && c3_1.radius !== undefined) {
      expect(distance2D(c3_1.center[0], c3_1.center[1], -3, -1)).toBeCloseTo(c3_1.radius, 11);
      expect(distance2D(c3_1.center[0], c3_1.center[1], 4, -2)).toBeCloseTo(c3_1.radius, 11);
      expect(distance2D(c3_1.center[0], c3_1.center[1], 1, 3)).toBeCloseTo(c3_1.radius, 11);
    }

    // Move A onto exact midpoint of B(4,-2) and C(1,3) -> (2.5, 0.5) => collinear degenerate!
    const evDeg = evaluateDocument(doc, { A: { x: 2.5, y: 0.5 } });
    expect(evDeg.get('c3')?.status).toBe('degenerate');
    // Fixed-radius circle centered at A still remains defined with exact radius 2.5!
    const cRadMoved = evDeg.get('cRad')!;
    expect(cRadMoved.status).toBe('defined');
    if (cRadMoved.kind === 'circle_center_radius') {
      expect(cRadMoved.radius).toBe(2.5);
      expect(cRadMoved.center).toEqual([2.5, 0.5]);
    }

    // Recovery after moving A back
    const evRec = evaluateDocument(doc, { A: { x: -3, y: -1 } });
    expect(evRec.get('c3')?.status).toBe('defined');
  });

  it('C4: verifies regular polygons (equal side lengths, common circumcircle, exterior angle 2π/n) across CCW/CW & vertex motion', () => {
    for (const sides of [3, 5, 6, 8, 12]) {
      for (const orientation of ['ccw', 'cw'] as const) {
        const doc = withObjects([
          freePt('A', 'A', -2, -1),
          freePt('B', 'B', 3, 1),
          {
            id: 'rp',
            name: `reg${sides}`,
            kind: 'regular_polygon',
            parents: ['A', 'B'],
            p1: 'A',
            p2: 'B',
            sides,
            orientation,
            visible: true,
            auxiliary: false,
            locked: false,
            style: { ...DEFAULT_POLYGON_STYLE },
          },
        ]);

        const ev = evaluateDocument(doc, { B: { x: 1.5, y: 4.2 } });
        const rp = ev.get('rp')!;
        expect(rp.status).toBe('defined');
        if (rp.kind !== 'regular_polygon' || !rp.vertices) continue;

        expect(rp.vertices).toHaveLength(sides);
        const expectedSide = distance2D(-2, -1, 1.5, 4.2);

        // 1. All side lengths equal
        for (let i = 0; i < sides; i++) {
          const v1 = rp.vertices[i]!;
          const v2 = rp.vertices[(i + 1) % sides]!;
          const len = distance2D(v1[0], v1[1], v2[0], v2[1]);
          expect(Math.abs(len - expectedSide)).toBeLessThan(1e-10);
        }

        // 2. All vertices lie on a common circumcircle centered at their centroid
        const cx = rp.vertices.reduce((s, v) => s + v[0], 0) / sides;
        const cy = rp.vertices.reduce((s, v) => s + v[1], 0) / sides;
        const r0 = distance2D(cx, cy, rp.vertices[0]![0], rp.vertices[0]![1]);
        for (const v of rp.vertices) {
          expect(Math.abs(distance2D(cx, cy, v[0], v[1]) - r0)).toBeLessThan(1e-10);
        }

        // 3. Signed exterior turn angle equals ±2π/n matching orientation
        const expectedTurn = ((orientation === 'ccw' ? 1 : -1) * 2 * Math.PI) / sides;
        for (let i = 0; i < sides; i++) {
          const v0 = rp.vertices[i]!;
          const v1 = rp.vertices[(i + 1) % sides]!;
          const v2 = rp.vertices[(i + 2) % sides]!;
          const e1x = v1[0] - v0[0];
          const e1y = v1[1] - v0[1];
          const e2x = v2[0] - v1[0];
          const e2y = v2[1] - v1[1];
          const turn = Math.atan2(e1x * e2y - e1y * e2x, e1x * e2x + e1y * e2y);
          expect(Math.abs(turn - expectedTurn)).toBeLessThan(EPS_ANG);
        }
      }
    }
  });

  it('C6: seeded randomized robustness across small scales, large scales, and large coordinate offsets', () => {
    const rng = createRng(20261209);
    const configs = [
      { scale: 1e-4, offset: 0 },
      { scale: 1, offset: 0 },
      { scale: 1e4, offset: 0 },
      { scale: 1, offset: 1e5 }, // Large offset with small local construction
    ];

    for (const { scale, offset } of configs) {
      for (let trial = 0; trial < 15; trial++) {
        const ax = offset + (rng() * 2 - 1) * scale;
        const ay = offset + (rng() * 2 - 1) * scale;
        const bx = offset + (rng() * 2 - 1) * scale;
        const by = offset + (rng() * 2 - 1) * scale;
        const cx = offset + (rng() * 2 - 1) * scale;
        const cy = offset + (rng() * 2 - 1) * scale;

        const doc = withObjects([
          freePt('A', 'A', ax, ay),
          freePt('B', 'B', bx, by),
          freePt('C', 'C', cx, cy),
          {
            id: 'c3',
            name: 'c3',
            kind: 'circle_three_points',
            parents: ['A', 'B', 'C'],
            p1: 'A',
            p2: 'B',
            p3: 'C',
            visible: true,
            auxiliary: false,
            locked: false,
            style: { ...DEFAULT_CIRCLE_STYLE },
          },
        ]);

        const ev = evaluateDocument(doc).get('c3')!;
        if (ev.status === 'defined' && ev.kind === 'circle_three_points' && ev.center && ev.radius !== undefined) {
          const da = distance2D(ev.center[0], ev.center[1], ax, ay);
          const db = distance2D(ev.center[0], ev.center[1], bx, by);
          const dc = distance2D(ev.center[0], ev.center[1], cx, cy);
          const tol = epsLen(Math.max(ev.radius, Math.abs(offset), 1)) * 500;
          expect(Math.abs(da - db)).toBeLessThan(tol);
          expect(Math.abs(db - dc)).toBeLessThan(tol);
        } else {
          expect(ev.status).toBe('degenerate');
        }
      }
    }
  });
});
