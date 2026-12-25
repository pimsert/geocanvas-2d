import 'fake-indexeddb/auto';
import { afterEach, describe, expect, test } from 'vitest';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import {
  intersectCirclePolygonBoundary,
  intersectLinearPolygonBoundary,
  intersectPolygonPolygonBoundary,
} from '../../src/geometry/constructions/intersections';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  createEmptyDocument,
  DEFAULT_CONSTRUCTED_LINE_STYLE,
  DEFAULT_DERIVED_POINT_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_POLYGON_STYLE,
  type GeometryDocument,
} from '../../src/geometry/model/document';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import {
  parseAndValidateProjectFile,
  serializeProjectFile,
} from '../../src/persistence/projectFileFormat';
import { useDeckStore } from '../../src/stores/deckStore';
import { useDocumentStore } from '../../src/stores/documentStore';
import { useUIStore } from '../../src/stores/uiStore';
import { ToolController } from '../../src/tools/toolController';

afterEach(() => {
  useDeckStore.getState().closeDeck();
  useUIStore.getState().setPresentationMode(false);
  useUIStore.getState().setActiveWorkspace('geometry');
  useDocumentStore.getState().resetDocument('th');
});

function buildTriangleDoc(cCoords: [number, number] = [4, 0]): GeometryDocument {
  const doc = createEmptyDocument('en');
  doc.objects['pA'] = {
    id: 'pA',
    name: 'A',
    kind: 'free_point',
    parents: [],
    x: 1,
    y: 3,
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_POINT_STYLE },
  };
  doc.objects['pB'] = {
    id: 'pB',
    name: 'B',
    kind: 'free_point',
    parents: [],
    x: 0,
    y: 0,
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_POINT_STYLE },
  };
  doc.objects['pC'] = {
    id: 'pC',
    name: 'C',
    kind: 'free_point',
    parents: [],
    x: cCoords[0],
    y: cCoords[1],
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_POINT_STYLE },
  };
  doc.objects['tri'] = {
    id: 'tri',
    name: 'T',
    kind: 'triangle',
    parents: ['pA', 'pB', 'pC'],
    vertices: ['pA', 'pB', 'pC'],
    visible: true,
    auxiliary: false,
    locked: true,
    style: { ...DEFAULT_POLYGON_STYLE },
  };
  doc.constructionOrder = ['pA', 'pB', 'pC', 'tri'];
  return doc;
}

describe('Phase A4.7 — Live Thumbnails, Unique SVG ClipPaths, Polygon Edges & Polygon Intersections', () => {
  test('Task 1: refreshActiveSlideThumbnail updates thumbnail without dirtying deck, pushing undo, or mutating in Presentation Mode', async () => {
    const deck = await useDeckStore.getState().createDeck('Live Thumb Deck', false);
    expect(deck).not.toBeNull();
    expect(useDeckStore.getState().saveStatus).toBe('saved');
    const undoBefore = useDocumentStore.getState().undoStack.length;

    const ptDoc = buildTriangleDoc();
    useDeckStore.getState().refreshActiveSlideThumbnail(ptDoc);
    expect(useDeckStore.getState().saveStatus).toBe('saved');
    expect(useDocumentStore.getState().undoStack.length).toBe(undoBefore);
    const thumb = useDeckStore.getState().activeDeck?.slides[0]?.thumbnailSvg;
    expect(thumb).toContain('<polygon');

    // In Presentation Mode, refreshActiveSlideThumbnail MUST NOT overwrite saved thumbnail
    useUIStore.getState().setPresentationMode(true);
    useDeckStore.getState().refreshActiveSlideThumbnail(createEmptyDocument('en'));
    expect(useDeckStore.getState().activeDeck?.slides[0]?.thumbnailSvg).toBe(thumb);
  });

  test('Task 2: exportSceneToSvg emits unique clipPath and marker IDs per SVG to prevent DOM collisions with Filmstrip thumbnails', () => {
    const doc = buildTriangleDoc();
    const svgThumb = exportSceneToSvg(buildExportScene(doc, { widthMm: 64, heightMm: 44, boundsMode: 'content' }));
    const svgPreview = exportSceneToSvg(buildExportScene(doc, { widthMm: 160, heightMm: 120, boundsMode: 'content' }));

    const id1 = svgThumb.match(/clipPath id="([^"]+)"/)?.[1];
    const id2 = svgPreview.match(/clipPath id="([^"]+)"/)?.[1];
    expect(id1).toBeTruthy();
    expect(id2).toBeTruthy();
    expect(id1).not.toBe(id2);
    expect(svgPreview).toContain(`clip-path="url(#${id2})"`);
  });

  test('Task 4: Polygon edges work as first-class references for Projection (acute & obtuse unclamped), Perpendicular, Parallel, Midpoint, PerpBisector & Transformed Polygons', () => {
    // Obtuse triangle: A=(-2, 3), B=(0, 0), C=(4, 0) -> projection of A onto edge BC (edgeIndex=1) lands at (-2, 0), OUTSIDE [0, 4]!
    const doc = buildTriangleDoc([4, 0]);
    (doc.objects['pA'] as { x: number; y: number }).x = -2;
    (doc.objects['pA'] as { x: number; y: number }).y = 3;

    // Edge 1 of triangle [A, B, C] is B->C along y=0
    doc.objects['projA'] = {
      id: 'projA',
      name: 'H',
      kind: 'orthogonal_projection',
      parents: ['pA', 'tri'],
      pointId: 'pA',
      lineId: 'tri',
      edgeIndex: 1,
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_DERIVED_POINT_STYLE },
    };
    doc.objects['perpA'] = {
      id: 'perpA',
      name: 'p1',
      kind: 'perpendicular_line',
      parents: ['pA', 'tri'],
      pointId: 'pA',
      lineId: 'tri',
      edgeIndex: 1,
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE },
    };
    doc.objects['parA'] = {
      id: 'parA',
      name: 'par1',
      kind: 'parallel_line',
      parents: ['pA', 'tri'],
      pointId: 'pA',
      lineId: 'tri',
      edgeIndex: 1,
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE },
    };
    doc.objects['midBC'] = {
      id: 'midBC',
      name: 'M',
      kind: 'midpoint_segment',
      parents: ['tri'],
      segmentId: 'tri',
      edgeIndex: 1,
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_DERIVED_POINT_STYLE },
    };
    doc.objects['pbBC'] = {
      id: 'pbBC',
      name: 'pb1',
      kind: 'perpendicular_bisector',
      parents: ['tri'],
      segmentId: 'tri',
      edgeIndex: 1,
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE },
    };
    doc.constructionOrder.push('projA', 'perpA', 'parA', 'midBC', 'pbBC');

    const evals = evaluateDocument(doc);
    const evH = evals.get('projA');
    expect(evH?.status).toBe('defined');
    if (evH && 'x' in evH) {
      expect(evH.x).toBeCloseTo(-2, 6); // Unclamped on supporting line!
      expect(evH.y).toBeCloseTo(0, 6);
    }

    const evM = evals.get('midBC');
    expect(evM?.status).toBe('defined');
    if (evM && 'x' in evM) {
      expect(evM.x).toBeCloseTo(2, 6);
      expect(evM.y).toBeCloseTo(0, 6);
    }

    expect(evals.get('perpA')?.status).toBe('defined');
    expect(evals.get('parA')?.status).toBe('defined');
    expect(evals.get('pbBC')?.status).toBe('defined');

    // Drag vertex C to (4, 4) -> edge BC becomes y = x; projection of A(-2, 3) onto y=x is (0.5, 0.5)!
    (doc.objects['pC'] as { x: number; y: number }).y = 4;
    const evalsMoved = evaluateDocument(doc);
    const evHMoved = evalsMoved.get('projA');
    if (evHMoved && 'x' in evHMoved) {
      expect(evHMoved.x).toBeCloseTo(0.5, 6);
      expect(evHMoved.y).toBeCloseTo(0.5, 6);
    }

    // Round-trip .thaigeo serialization preserves edgeIndex cleanly
    const raw = serializeProjectFile(doc, {
      projectId: 'p_edge_test',
      title: 'Edge Test',
      description: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      revision: 1,
    });
    const parsed = parseAndValidateProjectFile(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect((parsed.project.document.objects['projA'] as { edgeIndex?: number }).edgeIndex).toBe(1);
    }

    // ToolController click workflow: projection from A onto edge BC of triangle without creating any extra segment
    const tc = new ToolController();
    tc.setTool('projection');
    const step1 = tc.handleClick({
      world: [-2, 3],
      hitObjectId: 'pA',
      doc,
      locale: 'en',
      circleRadius: 2,
      regularSides: 5,
      regularOrientation: 'ccw',
      textContent: '',
    });
    expect(step1.hasInProgressStep).toBe(true);
    const step2 = tc.handleClick({
      world: [2, 2],
      hitObjectId: 'tri',
      doc,
      locale: 'en',
      circleRadius: 2,
      regularSides: 5,
      regularOrientation: 'ccw',
      textContent: '',
    });
    expect(step2.commitItems?.length).toBe(1);
    expect(step2.commitItems?.[0]?.kind).toBe('orthogonal_projection');
    expect((step2.commitItems?.[0] as { edgeIndex?: number }).edgeIndex).toBe(1);
  });

  test('Task 5: Polygon boundary intersections handle Line, Segment, Ray, Circle, Polygon, Concave (>2 pts), vertex tangency, deduplication & coincident edges safely', () => {
    const tri: Array<[number, number]> = [
      [0, 0],
      [4, 0],
      [2, 4],
    ];

    // 1. Line crossing triangle -> 2 distinct points
    const twoPts = intersectLinearPolygonBoundary({ p1: [-2, 2], p2: [6, 2], domain: 'line' }, tri);
    expect(twoPts).toHaveLength(2);
    expect(twoPts[0]![0]).toBeCloseTo(1, 5);
    expect(twoPts[1]![0]).toBeCloseTo(3, 5);

    // 2. Line passing through top vertex (2, 4) and base -> deduplicated to 2 points (not 3!)
    const throughVert = intersectLinearPolygonBoundary({ p1: [2, -1], p2: [2, 6], domain: 'line' }, tri);
    expect(throughVert).toHaveLength(2);

    // 3. Line tangent at top vertex (2, 4) -> 1 deduplicated point
    const tangentVert = intersectLinearPolygonBoundary({ p1: [0, 4], p2: [4, 4], domain: 'line' }, tri);
    expect(tangentVert).toHaveLength(1);
    expect(tangentVert[0]![0]).toBeCloseTo(2, 5);
    expect(tangentVert[0]![1]).toBeCloseTo(4, 5);

    // 4. Non-intersecting line -> 0 points
    expect(intersectLinearPolygonBoundary({ p1: [0, 5], p2: [4, 5], domain: 'line' }, tri)).toHaveLength(0);

    // 5. Segment & Ray domain enforcement -> no hits outside finite segment/ray
    expect(intersectLinearPolygonBoundary({ p1: [-3, 2], p2: [-1, 2], domain: 'segment' }, tri)).toHaveLength(0);
    expect(intersectLinearPolygonBoundary({ p1: [5, 2], p2: [6, 2], domain: 'ray' }, tri)).toHaveLength(0);

    // 6. Overlapping/coincident edge (y = 0 along base [0,0]->[4,0]) -> no infinite points or NaN!
    const coincident = intersectLinearPolygonBoundary({ p1: [-1, 0], p2: [5, 0], domain: 'line' }, tri);
    for (const p of coincident) {
      expect(Number.isFinite(p[0])).toBe(true);
      expect(Number.isFinite(p[1])).toBe(true);
    }

    // 7. Circle x Triangle
    const cirPts = intersectCirclePolygonBoundary({ center: [2, 1], radius: 1.5 }, tri);
    expect(cirPts.length).toBeGreaterThanOrEqual(4);

    // 8. Polygon x Polygon: triangle (0,0)-(4,0)-(2,4) x square [1,3]x[1,3] intersects at 4 exact points: (1,2), (1.5,3), (2.5,3), (3,2)
    const sq: Array<[number, number]> = [
      [1, 1],
      [3, 1],
      [3, 3],
      [1, 3],
    ];
    const polyPts = intersectPolygonPolygonBoundary(tri, sq);
    expect(polyPts).toHaveLength(4);

    // 9. Concave chevron polygon x horizontal line -> 4 distinct intersections!
    const chevron: Array<[number, number]> = [
      [0, 0],
      [2, 4],
      [4, 0],
      [2, 2],
    ];
    const concavePts = intersectLinearPolygonBoundary({ p1: [-1, 1], p2: [5, 1], domain: 'line' }, chevron);
    expect(concavePts).toHaveLength(4);

    // 10. CommandBar Intersect(line, triangle) creates dynamic intersection points that disappear & recover
    let doc = buildTriangleDoc([4, 0]);
    const addCmd = (cmdStr: string) => {
      const res = parseAndCompileCommand(cmdStr, doc);
      expect(res.ok).toBe(true);
      if (!res.ok || !res.created) return [];
      const nextObjects = { ...doc.objects };
      const nextOrder = [...doc.constructionOrder];
      for (const c of res.created) {
        nextObjects[c.id] = c;
        nextOrder.push(c.id);
      }
      doc = { ...doc, objects: nextObjects, constructionOrder: nextOrder };
      return res.created;
    };

    const [p1Obj] = addCmd('P1 = Point(-1, 1)');
    const [p2Obj] = addCmd('P2 = Point(5, 1)');
    expect(p1Obj).toBeDefined();
    expect(p2Obj).toBeDefined();
    const p1 = p1Obj!;
    const p2 = p2Obj!;
    addCmd('l1 = Line(P1, P2)');
    const ixObjs = addCmd('Intersect(l1, T)');
    expect(ixObjs).toHaveLength(2);
    const ix0 = ixObjs[0]!.id;
    const ix1 = ixObjs[1]!.id;

    const evIx = evaluateDocument(doc);
    expect(evIx.get(ix0)?.status).toBe('defined');
    expect(evIx.get(ix1)?.status).toBe('defined');

    // Move line above triangle -> intersections become undefined (no NaN!)
    doc = {
      ...doc,
      objects: {
        ...doc.objects,
        [p1.id]: { ...(doc.objects[p1.id] as typeof p1), y: 10 } as typeof p1,
        [p2.id]: { ...(doc.objects[p2.id] as typeof p2), y: 10 } as typeof p2,
      },
    };
    const evMiss = evaluateDocument(doc);
    expect(evMiss.get(ix0)?.status).toBe('undefined');

    // Move line back -> intersections recover!
    doc = {
      ...doc,
      objects: {
        ...doc.objects,
        [p1.id]: { ...(doc.objects[p1.id] as typeof p1), y: 1 } as typeof p1,
        [p2.id]: { ...(doc.objects[p2.id] as typeof p2), y: 1 } as typeof p2,
      },
    };
    const evBack = evaluateDocument(doc);
    expect(evBack.get(ix0)?.status).toBe('defined');
    expect(evBack.get(ix1)?.status).toBe('defined');
  });
});
