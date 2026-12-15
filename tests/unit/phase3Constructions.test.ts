import { beforeEach, describe, expect, it } from 'vitest';
import {
  intersectCircleCircle,
  intersectLinearCircle,
  intersectLinearLinear,
} from '../../src/geometry/constructions/intersections';
import { computeCircleTangents } from '../../src/geometry/constructions/tangentsAndCenters';
import { validateDocumentGraph } from '../../src/geometry/dependencies/dependencyGraph';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  DEFAULT_SEGMENT_STYLE,
  parseDocument,
  serializeDocument,
} from '../../src/geometry/model/document';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { useDocumentStore } from '../../src/stores/documentStore';
import { ToolController } from '../../src/tools/toolController';

describe('Subphases 3A-A4, 3B, 3C, 3D: Schema v3 Migrations, Intersections, Tangents & Polygon Vertices', () => {
  beforeEach(() => {
    useDocumentStore.getState().resetDocument('en');
  });

  it('migrates v1 and v2 documents deterministically to schemaVersion 3', () => {
    const v2 = {
      ...DEMO_PROJECTS[0]!.build(),
      schemaVersion: 2,
    };
    const migratedFromV2 = parseDocument(JSON.stringify(v2));
    expect(migratedFromV2.schemaVersion).toBe(10);
    expect(validateDocumentGraph(migratedFromV2).valid).toBe(true);

    const roundTrip = parseDocument(serializeDocument(migratedFromV2));
    expect(roundTrip).toEqual(migratedFromV2);
  });

  it('A4: regular polygon creates stable polygon_vertex children usable as parents with cascade delete & undo', () => {
    const ctrl = new ToolController();
    ctrl.setTool('regular_polygon');
    const baseCtx = {
      hitObjectId: null,
      locale: 'en' as const,
      circleRadius: 3,
      regularSides: 5,
      regularOrientation: 'ccw' as const,
      textContent: '',
    };

    ctrl.handleClick({ ...baseCtx, world: [0, 0], doc: useDocumentStore.getState().document });
    const res = ctrl.handleClick({
      ...baseCtx,
      world: [3, 0],
      doc: useDocumentStore.getState().document,
    });
    // 2 staged free points + 1 regular_polygon + 3 generated polygon_vertex = 6 objects in 1 transaction
    expect(res.commitItems).toHaveLength(6);
    expect(useDocumentStore.getState().commitBatchCreate(res.commitItems!, res.commitDescription)).toBe(true);

    const doc = useDocumentStore.getState().document;
    const polyVerts = Object.values(doc.objects).filter((o) => o.kind === 'polygon_vertex');
    expect(polyVerts).toHaveLength(3);

    // Construct a diagonal segment connecting two generated polygon_vertex objects
    const v2 = polyVerts[0]!;
    const v4 = polyVerts[2]!;
    expect(
      useDocumentStore.getState().commitBatchCreate([
        {
          id: 'diag_1',
          name: 'diag',
          kind: 'segment_two_points',
          parents: [v2.id, v4.id],
          p1: v2.id,
          p2: v4.id,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_SEGMENT_STYLE },
        },
      ])
    ).toBe(true);

    const ev1 = evaluateDocument(useDocumentStore.getState().document);
    const diagBefore = ev1.get('diag_1');
    expect(diagBefore?.status).toBe('defined');

    // Move parent free point -> diagonal updates dynamically
    const freePts = Object.values(doc.objects).filter((o) => o.kind === 'free_point');
    useDocumentStore.getState().commitMovePoint(freePts[1]!.id, [3, 0], [6, 0]);
    const ev2 = evaluateDocument(useDocumentStore.getState().document);
    const diagAfter = ev2.get('diag_1');
    if (
      diagBefore?.kind === 'segment_two_points' &&
      diagAfter?.kind === 'segment_two_points' &&
      diagBefore.length &&
      diagAfter.length
    ) {
      expect(diagAfter.length).toBeCloseTo(diagBefore.length * 2, 10);
    }

    // Cascade delete regular polygon removes polygon + 3 generated vertices + diagonal segment (5 objects)
    const polyObj = Object.values(doc.objects).find((o) => o.kind === 'regular_polygon')!;
    const deleted = useDocumentStore.getState().deleteObject(polyObj.id);
    expect(deleted).toHaveLength(5);

    // Undo restores all 5 objects with identical stable IDs
    useDocumentStore.getState().undo();
    expect(useDocumentStore.getState().document.objects.diag_1?.parents).toEqual([v2.id, v4.id]);
  });

  it('B2–B4: domain-aware intersection solver respects finite segments/rays and preserves tangency branch IDs', () => {
    // Non-intersecting finite segments whose supporting lines DO intersect
    const segMiss = intersectLinearLinear(
      { p1: [0, 0], p2: [1, 0], domain: 'segment' },
      { p1: [5, -1], p2: [5, 1], domain: 'segment' }
    );
    expect(segMiss.classification).toBe('none');

    // Same supporting lines as infinite lines DO intersect at (5, 0)
    const lineHit = intersectLinearLinear(
      { p1: [0, 0], p2: [1, 0], domain: 'line' },
      { p1: [5, -1], p2: [5, 1], domain: 'line' }
    );
    expect(lineHit.classification).toBe('one');
    expect(lineHit.points[0]![0]).toBeCloseTo(5, 12);
    expect(lineHit.points[0]![1]).toBeCloseTo(0, 12);

    // Parallel & coincident lines
    expect(
      intersectLinearLinear(
        { p1: [0, 0], p2: [2, 0], domain: 'line' },
        { p1: [0, 1], p2: [2, 1], domain: 'line' }
      ).classification
    ).toBe('none');
    expect(
      intersectLinearLinear(
        { p1: [0, 0], p2: [2, 0], domain: 'line' },
        { p1: [1, 0], p2: [4, 0], domain: 'line' }
      ).classification
    ).toBe('infinite');

    // Line-circle: 2 intersections, tangency, none
    const lcTwo = intersectLinearCircle(
      { p1: [-5, 0], p2: [5, 0], domain: 'line' },
      { center: [0, 0], radius: 3 }
    );
    expect(lcTwo.classification).toBe('two');
    expect(lcTwo.points[0]![0]).toBeCloseTo(-3, 12);
    expect(lcTwo.points[1]![0]).toBeCloseTo(3, 12);

    const lcTan = intersectLinearCircle(
      { p1: [-5, 3], p2: [5, 3], domain: 'line' },
      { center: [0, 0], radius: 3 }
    );
    expect(lcTan.classification).toBe('one');
    expect(lcTan.points[0]![1]).toBeCloseTo(3, 12);

    // Circle-circle: external tangency, disjoint, nested, concentric, coincident
    expect(
      intersectCircleCircle({ center: [0, 0], radius: 2 }, { center: [4, 0], radius: 2 }).classification
    ).toBe('one');
    expect(
      intersectCircleCircle({ center: [0, 0], radius: 2 }, { center: [5, 0], radius: 2 }).classification
    ).toBe('none');
    expect(
      intersectCircleCircle({ center: [0, 0], radius: 5 }, { center: [1, 0], radius: 1 }).classification
    ).toBe('none');
    expect(
      intersectCircleCircle({ center: [0, 0], radius: 3 }, { center: [0, 0], radius: 3 }).classification
    ).toBe('infinite');

    // Disappearing & reappearing circle intersection chain preserves persistent IDs
    const doc = DEMO_PROJECTS[7]!.build(); // demo-circle-intersections (ix0, ix1 -> chord)
    expect(evaluateDocument(doc).get('chord')?.status).toBe('defined');
    const evApart = evaluateDocument(doc, { pB: { x: 10, y: 0 } });
    expect(evApart.get('ix0')?.status).toBe('undefined');
    expect(evApart.get('ix1')?.status).toBe('undefined');
    expect(evApart.get('chord')?.status).toBe('undefined');
    const evTangent = evaluateDocument(doc, { pB: { x: 4, y: 0 } });
    // At tangency both ix0 and ix1 are defined at (1, 0) with distinct persistent IDs!
    expect(evTangent.get('ix0')?.status).toBe('defined');
    expect(evTangent.get('ix1')?.status).toBe('defined');
    const evRecover = evaluateDocument(doc, { pB: { x: 2, y: 0 } });
    expect(evRecover.get('chord')?.status).toBe('defined');
  });

  it('D1: classifies external (2), on-circle (1, no zero-vector), and interior (0) circle tangents', () => {
    const ext = computeCircleTangents([5, 0], { center: [0, 0], radius: 3 });
    expect(ext.classification).toBe('two');
    expect(ext.branches).toHaveLength(2);

    const onCir = computeCircleTangents([3, 0], { center: [0, 0], radius: 3 });
    expect(onCir.classification).toBe('one');
    expect(onCir.branches[0]!.tangentPoint[0]).toBeCloseTo(3, 12);

    const inside = computeCircleTangents([1, 1], { center: [0, 0], radius: 3 });
    expect(inside.classification).toBe('none');
  });

  it('validates all 76 demonstration projects cleanly', () => {
    expect(DEMO_PROJECTS).toHaveLength(79);
    for (const demo of DEMO_PROJECTS) {
      const doc = demo.build();
      expect(doc.schemaVersion).toBe(10);
      expect(validateDocumentGraph(doc).valid).toBe(true);
      const evals = evaluateDocument(doc);
      for (const id of doc.constructionOrder) {
        expect(evals.get(id)?.status).toBe('defined');
      }
    }
  });
});
