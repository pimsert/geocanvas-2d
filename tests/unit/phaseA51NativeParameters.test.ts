import { describe, expect, test } from 'vitest';
import { createEmptyDocument, shouldRenderRightAngleSquare } from '../../src/geometry/model/document';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import {
  buildAngleGivenSizeObjects,
  buildDilateObject,
  buildDynamicCircleFromExpression,
  buildDynamicCircleFromLinearOrEdge,
  buildRotateObject,
} from '../../src/geometry/constructions/parameterConstructions';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import { serializeProjectFile, parseAndValidateProjectFile } from '../../src/persistence/projectFileFormat';
import { createLessonSlide, serializeLessonDeckFile, parseLessonDeckFile } from '../../src/persistence/lessonDeckFormat';

describe('Phase A5.1 — Native Geometry Construction & Dynamic Parameter Refinement', () => {
  function createDocRunner() {
    let doc = createEmptyDocument('en');
    const run = (cmd: string) => {
      const res = parseAndCompileCommand(cmd, doc);
      if (!res.ok) throw new Error(`Command failed (${cmd}): ${res.error}`);
      const created = res.created ?? [];
      doc = {
        ...doc,
        objects: {
          ...doc.objects,
          ...Object.fromEntries(created.map((o) => [o.id, o])),
        },
        constructionOrder: [...doc.constructionOrder, ...created.map((o) => o.id)],
      };
      return created;
    };
    const getDoc = () => doc;
    const setDoc = (next: typeof doc) => {
      doc = next;
    };
    const byName = (n: string) => Object.values(doc.objects).find((o) => o.name === n)!;
    return { run, getDoc, setDoc, byName };
  }

  test('Task 1: Automatic right-angle square marker for 3-point and 2-line angles, dynamic 90° <-> 80° transition, and inspector modes', () => {
    const { run, getDoc, setDoc, byName } = createDocRunner();
    run('A = Point(0, 3)');
    run('B = Point(0, 0)');
    run('C = Point(3, 0)');
    run('ang1 = Angle(A, B, C)');
    run('l1 = Line(B, A)');
    run('l2 = Line(B, C)');
    run('ang2 = Angle(l1, l2)');

    // 1. At 90°, both 3-point angle and 2-line angle emit right_angle_marker automatically
    const scene90 = buildExportScene(getDoc());
    expect(scene90.markers.filter((m) => m.kind === 'right_angle_marker')).toHaveLength(2);

    // 2. Drag A so angle becomes ~80° -> switches automatically back to angle_arc
    const rad80 = (80 * Math.PI) / 180;
    const doc80 = {
      ...getDoc(),
      objects: {
        ...getDoc().objects,
        [byName('A').id]: {
          ...byName('A'),
          x: 3 * Math.cos(rad80),
          y: 3 * Math.sin(rad80),
        } as ReturnType<typeof byName>,
      },
    };
    const scene80 = buildExportScene(doc80);
    expect(scene80.markers.filter((m) => m.kind === 'right_angle_marker')).toHaveLength(0);
    expect(scene80.markers.filter((m) => m.kind === 'angle_arc')).toHaveLength(2);

    // 3. Explicit 'arc' mode forces arc even at 90°
    const ang1 = byName('ang1');
    setDoc({
      ...getDoc(),
      objects: {
        ...getDoc().objects,
        [ang1.id]: { ...ang1, angleMarkerMode: 'arc', emphasizeRightAngle: false } as typeof ang1,
      },
    });
    expect(shouldRenderRightAngleSquare(byName('ang1'), Math.PI / 2)).toBe(false);
    const sceneForcedArc = buildExportScene(getDoc());
    expect(sceneForcedArc.markers.filter((m) => m.kind === 'right_angle_marker')).toHaveLength(1);
    expect(sceneForcedArc.markers.filter((m) => m.kind === 'angle_arc')).toHaveLength(1);
  });

  test('Task 3: Dynamic Circle from Segment, Polygon edge, Slider, and multi-variable expressions', () => {
    const { run, getDoc, setDoc, byName } = createDocRunner();
    run('A = Point(0, 0)');
    run('B = Point(3, 0)');
    run('C = Point(0, 4)');
    run('s1 = Segment(A, B)');
    run('s2 = Segment(A, C)');
    run('T = Polygon(A, B, C)');
    run('O = Point(5, 5)');
    run('k = Slider(0.5, 10, 0.5, 2)');

    // 1. Command Bar Circle(O, s1) -> radius dynamically equals |AB| = 3
    run('cSeg = Circle(O, s1)');
    // 2. Command Bar Circle(O, s1 + s2) -> radius dynamically equals 3 + 4 = 7
    run('cExpr = Circle(O, s1 + s2)');
    // 3. Command Bar Circle(O, sqrt(2) * k) -> radius dynamically equals 2*sqrt(2)
    run('cSlider = Circle(O, sqrt(2) * k)');

    // 4. Polygon edge circle (edge 1 = BC, length = 5)
    const edgeCircleRes = buildDynamicCircleFromLinearOrEdge({
      centerId: byName('O').id,
      sourceId: byName('T').id,
      edgeIndex: 1,
      doc: getDoc(),
      locale: 'en',
      assignedName: 'cEdge',
    });
    expect(edgeCircleRes.ok).toBe(true);
    if (!edgeCircleRes.ok) throw new Error(edgeCircleRes.error);
    setDoc({
      ...getDoc(),
      objects: {
        ...getDoc().objects,
        ...Object.fromEntries(edgeCircleRes.items.map((o) => [o.id, o])),
      },
      constructionOrder: [...getDoc().constructionOrder, ...edgeCircleRes.items.map((o) => o.id)],
    });

    const ev1 = evaluateDocument(getDoc());
    expect(ev1.get(byName('cSeg').id)).toMatchObject({ status: 'defined', radius: 3 });
    expect(ev1.get(byName('cExpr').id)).toMatchObject({ status: 'defined', radius: 7 });
    const cSliderEv = ev1.get(byName('cSlider').id);
    expect(cSliderEv && 'radius' in cSliderEv ? cSliderEv.radius : 0).toBeCloseTo(2 * Math.SQRT2, 6);
    expect(ev1.get(byName('cEdge').id)).toMatchObject({ status: 'defined', radius: 5 });

    // Drag B to (6, 0) -> |AB|=6, |AB|+|AC|=10, |BC|=sqrt(36+16)=sqrt(52)
    const evMoved = evaluateDocument(getDoc(), { [byName('B').id]: { x: 6, y: 0 } });
    expect(evMoved.get(byName('cSeg').id)).toMatchObject({ status: 'defined', radius: 6 });
    expect(evMoved.get(byName('cExpr').id)).toMatchObject({ status: 'defined', radius: 10 });
    const cEdgeMoved = evMoved.get(byName('cEdge').id);
    expect(cEdgeMoved && 'radius' in cEdgeMoved ? cEdgeMoved.radius : 0).toBeCloseTo(Math.hypot(6, 4), 6);

    // Invalid / non-positive / undefined radius rejected cleanly
    expect(
      buildDynamicCircleFromExpression({ centerId: byName('O').id, rawExpr: '-3', doc: getDoc(), locale: 'en' }).ok
    ).toBe(false);
    expect(
      buildDynamicCircleFromExpression({ centerId: byName('O').id, rawExpr: '0', doc: getDoc(), locale: 'en' }).ok
    ).toBe(false);
    expect(
      buildDynamicCircleFromExpression({ centerId: byName('O').id, rawExpr: 'noSuchVar', doc: getDoc(), locale: 'en' }).ok
    ).toBe(false);
  });

  test('Task 4: Angle with Given Size (constants, radians, ang1, ang1/2, 2*ang1, CW/CCW) and degree/radian consistency', () => {
    const { run, getDoc, setDoc, byName } = createDocRunner();
    // Acceptance scenario: Triangle ABC -> measure ang1 = Angle(A, B, C) -> create DEF = ang1 -> drag A/C
    run('A = Point(3, 0)');
    run('B = Point(0, 0)');
    run('C = Point(0, 3)');
    run('ang1 = Angle(A, B, C)');
    run('D = Point(8, 0)');
    run('E = Point(5, 0)');

    // Create angle DEF = ang1 via Command Bar (degree/radian consistency: ang1 is already in radians!)
    run('angDEF = Angle(D, E, ang1)');
    // Also create half-angle ang1/2 and double-angle 2*ang1 and radian pi/3
    run('angHalf = Angle(D, E, ang1 / 2)');
    run('angDouble = Angle(D, E, 2 * ang1)');
    run('angPi3 = Angle(D, E, pi / 3)');

    // Also test CW direction via builder
    const cwRes = buildAngleGivenSizeObjects({
      armId: byName('D').id,
      vertexId: byName('E').id,
      rawExpr: '45',
      unitMode: 'deg',
      direction: 'cw',
      doc: getDoc(),
      locale: 'en',
      assignedName: 'angCW',
    });
    expect(cwRes.ok).toBe(true);
    if (!cwRes.ok) throw new Error(cwRes.error);
    setDoc({
      ...getDoc(),
      objects: {
        ...getDoc().objects,
        ...Object.fromEntries(cwRes.items.map((o) => [o.id, o])),
      },
      constructionOrder: [...getDoc().constructionOrder, ...cwRes.items.map((o) => o.id)],
    });

    const ev = evaluateDocument(getDoc());
    const degOf = (name: string, m = ev) => {
      const e = m.get(byName(name).id);
      return e?.kind === 'measurement' && e.status === 'defined' ? e.angleDeg ?? NaN : NaN;
    };
    expect(degOf('ang1')).toBeCloseTo(90, 5);
    expect(degOf('angDEF')).toBeCloseTo(90, 5);
    expect(degOf('angHalf')).toBeCloseTo(45, 5);
    expect(degOf('angDouble')).toBeCloseTo(180, 5);
    expect(degOf('angPi3')).toBeCloseTo(60, 5);
    expect(degOf('angCW')).toBeCloseTo(45, 5);

    // Drag C to (3, 3) -> angle ABC becomes 45° -> angDEF MUST become 45°, angHalf = 22.5°, angDouble = 90°!
    const evMoved = evaluateDocument(getDoc(), { [byName('C').id]: { x: 3, y: 3 } });
    expect(degOf('ang1', evMoved)).toBeCloseTo(45, 5);
    expect(degOf('angDEF', evMoved)).toBeCloseTo(45, 5);
    expect(degOf('angHalf', evMoved)).toBeCloseTo(22.5, 5);
    expect(degOf('angDouble', evMoved)).toBeCloseTo(90, 5);

    // Rotate & Dilate referencing variables (ang1, k)
    run('k = Slider(0.5, 5, 0.5, 2)');
    const rotRes = buildRotateObject({
      targetId: byName('D').id,
      centerId: byName('E').id,
      rawExpr: 'ang1',
      unitMode: 'deg',
      direction: 'ccw',
      doc: getDoc(),
      locale: 'en',
    });
    expect(rotRes.ok).toBe(true);
    const dilRes = buildDilateObject({
      targetId: byName('D').id,
      centerId: byName('E').id,
      rawExpr: 'k',
      doc: getDoc(),
      locale: 'en',
    });
    expect(dilRes.ok).toBe(true);

    // Persistence round-trip (.thaigeo + .thaigeodeck) & SVG/TikZ export
    const nowIso = new Date().toISOString();
    const saved = serializeProjectFile(getDoc(), {
      projectId: 'a51-test',
      title: 'A5.1 Test',
      description: '',
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
    });
    expect(parseAndValidateProjectFile(saved).ok).toBe(true);
    const slide = createLessonSlide({ title: 'S1', document: getDoc() });
    const deckSer = serializeLessonDeckFile({
      deckId: 'a51-deck',
      title: 'A5.1 Deck',
      description: '',
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
      slides: [slide],
    });
    expect(parseLessonDeckFile(deckSer.content).ok).toBe(true);
    const scene = buildExportScene(getDoc());
    expect(exportSceneToSvg(scene)).toContain('<svg');
    expect(exportSceneToTikz(scene)).toContain('\\begin{tikzpicture}');
  });
});
