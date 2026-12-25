import { describe, expect, test } from 'vitest';
import { createEmptyDocument } from '../../src/geometry/model/document';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { extractImplicitContour } from '../../src/geometry/constructions/implicitContour';
import { ToolController } from '../../src/tools/toolController';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import { serializeProjectFile, parseAndValidateProjectFile } from '../../src/persistence/projectFileFormat';

describe('Phase A5.3 — Implicit Curve Accuracy, Constrained Arc/Sector Endpoints & Midpoint/Center', () => {
  test('Task 1: Implicit curve topology, zero inner gaps, high accuracy residual, and viewportOverride support across 6 equations', () => {
    const equations = [
      'x^3 + y^3 = 3*x*y',
      'x^2 + y^2 = 4',
      'x*y = 1',
      'x^2 - y^2 = 1',
      'y^2 = x^3',
      '(x^2 + y^2)^2 = 2*(x^2 - y^2)',
    ];
    const bboxes: Array<[number, number, number, number]> = [
      [-8, 6, 8, -6],
      [-10, 6.25, 10, -6.25],
      [-14.2, 8.1, 14.2, -8.1],
    ];

    for (const eq of equations) {
      for (const bbox of bboxes) {
        const res = extractImplicitContour({
          equation: eq,
          bbox,
          quality: 'standard',
          env: { variables: {}, functions: {} },
        });
        expect(res.ok).toBe(true);
        if (!res.ok) continue;
        expect(res.status).toBe('contour_detected');
        expect(res.components.length).toBeGreaterThanOrEqual(1);
        expect(res.stats.poleRejectionCount).toBe(0);
        expect(res.stats.maxNormalizedResidual).toBeLessThan(1e-6);

        // Verify zero unexpected open endpoints inside the viewport interior
        const [xMin, yMax, xMax, yMin] = bbox;
        for (const c of res.components) {
          if (c.isClosed) {
            const first = c.points[0]!;
            const last = c.points[c.points.length - 1]!;
            expect(Math.hypot(first[0] - last[0], first[1] - last[1])).toBeLessThan(1e-6);
          } else {
            for (const endPt of [c.points[0]!, c.points[c.points.length - 1]!]) {
              const onBoundary =
                Math.abs(endPt[0] - xMin) < 1e-3 ||
                Math.abs(endPt[0] - xMax) < 1e-3 ||
                Math.abs(endPt[1] - yMin) < 1e-3 ||
                Math.abs(endPt[1] - yMax) < 1e-3;
              expect(onBoundary).toBe(true);
            }
          }
        }
      }
    }

    // Verify evaluator honors viewportOverride for implicit_curve (Zoom/Pan recalculation)
    let doc = createEmptyDocument('en');
    const created = parseAndCompileCommand('fol = Implicit("x^3 + y^3 = 3*x*y")', doc);
    expect(created.ok).toBe(true);
    if (!created.ok) throw new Error(created.error);
    const folObj = created.created![0]!;
    doc = {
      ...doc,
      objects: { ...doc.objects, [folObj.id]: folObj },
      constructionOrder: [folObj.id],
    };
    const evDefault = evaluateDocument(doc);
    const evZoomed = evaluateDocument(doc, undefined, [-3, 3, 3, -3]);
    const sDef = evDefault.get(folObj.id);
    const sZoom = evZoomed.get(folObj.id);
    expect(sDef?.kind === 'implicit_curve' && sDef.status === 'defined').toBe(true);
    expect(sZoom?.kind === 'implicit_curve' && sZoom.status === 'defined').toBe(true);
    if (sDef?.kind === 'implicit_curve' && sZoom?.kind === 'implicit_curve') {
      // Zoomed-in contour points must stay within [-3, 3] (proving viewportOverride was honored!)
      const zoomPts = (sZoom.segments ?? []).flat();
      const defPts = (sDef.segments ?? []).flat();
      const maxZoomX = Math.max(...zoomPts.map((pt) => Math.abs(pt[0])));
      expect(maxZoomX).toBeLessThanOrEqual(3.01);
      const maxDefX = Math.max(...defPts.map((pt) => Math.abs(pt[0])));
      expect(maxDefX).toBeGreaterThan(4);
    }
  });

  test('Task 2: Circular Arc & Sector (center_start_end) constrain new endpoint C onto circle(A, AB) dynamically', () => {
    let doc = createEmptyDocument('en');
    const tc = new ToolController();
    const click = (world: [number, number], hitObjectId: string | null = null) =>
      tc.handleClick({
        world,
        hitObjectId,
        doc,
        locale: 'en',
        circleRadius: 3,
        regularSides: 4,
        regularOrientation: 'ccw',
        textContent: '',
        textContentType: 'plain',
      });

    tc.setTool('circular_arc');
    click([0, 0]); // A (center)
    click([4, 0]); // B (start, radius = 4)
    // Click C at (0, 10) -> MUST be constrained onto circle(A, 4) at (0, 4)!
    const res = click([0, 10]);
    expect(res.commitItems).toBeDefined();
    const items = res.commitItems!;
    doc = {
      ...doc,
      objects: { ...doc.objects, ...Object.fromEntries(items.map((o) => [o.id, o])) },
      constructionOrder: [...doc.constructionOrder, ...items.map((o) => o.id)],
    };

    const arc = items.find((o) => o.kind === 'circular_arc')!;
    const helperCir = items.find((o) => o.kind === 'circle_center_point')!;
    const ptC = items.find((o) => o.kind === 'point_on_object')!;
    expect(arc).toBeDefined();
    expect(helperCir.visible).toBe(false);
    expect(helperCir.auxiliary).toBe(true);
    expect(ptC.visible).toBe(true);
    expect(ptC.locked).toBe(false); // Draggable along circumference!

    const [aId, bId, cId] = arc.parents;
    const ev = evaluateDocument(doc);
    const evC = ev.get(cId!);
    expect(evC?.status).toBe('defined');
    if (evC && 'x' in evC && evC.x !== undefined && evC.y !== undefined) {
      // AC MUST equal AB = 4 (projected to (0, 4), NOT (0, 10)!)
      expect(Math.hypot(evC.x, evC.y)).toBeCloseTo(4, 6);
      expect(evC.x).toBeCloseTo(0, 6);
      expect(evC.y).toBeCloseTo(4, 6);
    }

    // Drag B to (6, 0) -> radius becomes 6 and C dynamically moves to (0, 6)!
    const evMovedB = evaluateDocument(doc, { [bId!]: { x: 6, y: 0 } });
    const evCMovedB = evMovedB.get(cId!);
    if (evCMovedB && 'x' in evCMovedB && evCMovedB.x !== undefined && evCMovedB.y !== undefined) {
      expect(Math.hypot(evCMovedB.x, evCMovedB.y)).toBeCloseTo(6, 6);
    }

    // Drag A to (2, 1) -> C stays at distance AB from A!
    const evMovedA = evaluateDocument(doc, { [aId!]: { x: 2, y: 1 } });
    const evAM = evMovedA.get(aId!);
    const evBM = evMovedA.get(bId!);
    const evCM = evMovedA.get(cId!);
    if (
      evAM && 'x' in evAM && evAM.x !== undefined && evAM.y !== undefined &&
      evBM && 'x' in evBM && evBM.x !== undefined && evBM.y !== undefined &&
      evCM && 'x' in evCM && evCM.x !== undefined && evCM.y !== undefined
    ) {
      const rAB = Math.hypot(evBM.x - evAM.x, evBM.y - evAM.y);
      const rAC = Math.hypot(evCM.x - evAM.x, evCM.y - evAM.y);
      expect(rAC).toBeCloseTo(rAB, 6);
    }

    // Persistence & Export (helper circle must not leak into ExportScene)
    const nowIso = new Date().toISOString();
    const saved = serializeProjectFile(doc, {
      projectId: 'a53-test',
      title: 'A5.3 Arc',
      description: '',
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
    });
    expect(parseAndValidateProjectFile(saved).ok).toBe(true);
    const scene = buildExportScene(doc);
    expect(scene.circles).toHaveLength(0); // Hidden auxiliary helper circle is NOT exported!
    expect(exportSceneToSvg(scene)).toContain('<svg');
    expect(exportSceneToTikz(scene)).toContain('\\begin{tikzpicture}');
  });

  test('Task 3: Midpoint / Center creates dynamic Circle center and reports clear diagnostic on Parabola', () => {
    let doc = createEmptyDocument('en');
    const run = (cmd: string) => {
      const res = parseAndCompileCommand(cmd, doc);
      if (!res.ok) throw new Error(res.error);
      const created = res.created ?? [];
      doc = {
        ...doc,
        objects: { ...doc.objects, ...Object.fromEntries(created.map((o) => [o.id, o])) },
        constructionOrder: [...doc.constructionOrder, ...created.map((o) => o.id)],
      };
      return created;
    };
    const [A] = run('A = Point(1, 2)');
    const [B] = run('B = Point(4, 2)');
    const [cir] = run('c1 = Circle(A, B)');
    const [F] = run('F = Point(0, 2)');
    const [L1] = run('L1 = Point(-3, 0)');
    const [L2] = run('L2 = Point(3, 0)');
    const [dir] = run('d1 = Line(L1, L2)');
    const [par] = run('par1 = Parabola(F, d1)');

    const tc = new ToolController();
    tc.setTool('midpoint');

    // Click circle -> creates dynamic center at (1, 2)
    const cirRes = tc.handleClick({
      world: [4, 2],
      hitObjectId: cir!.id,
      doc,
      locale: 'en',
      circleRadius: 3,
      regularSides: 4,
      regularOrientation: 'ccw',
      textContent: '',
      textContentType: 'plain',
    });
    expect(cirRes.commitItems).toHaveLength(1);
    expect(cirRes.commitItems![0]!.kind).toBe('conic_feature');

    // Click parabola -> returns explicit no-finite-center diagnostic and creates nothing
    const parRes = tc.handleClick({
      world: [0, 1],
      hitObjectId: par!.id,
      doc,
      locale: 'en',
      circleRadius: 3,
      regularSides: 4,
      regularOrientation: 'ccw',
      textContent: '',
      textContentType: 'plain',
    });
    expect(parRes.commitItems).toBeUndefined();
    expect(parRes.invalidMessage).toContain('parabola');
    expect(A && B && F && L1 && L2 && dir).toBeTruthy();
  });
});
