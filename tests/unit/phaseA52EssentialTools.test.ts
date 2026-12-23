import { describe, expect, test } from 'vitest';
import { createEmptyDocument } from '../../src/geometry/model/document';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import { serializeProjectFile, parseAndValidateProjectFile } from '../../src/persistence/projectFileFormat';
import { createLessonSlide, serializeLessonDeckFile, parseLessonDeckFile } from '../../src/persistence/lessonDeckFormat';

describe('Phase A5.2 — Essential Geometry Tools & UX Completion', () => {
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

  test('Task 1: 60° <-> 300° reflex, CCW/CW directed angles, 270° given size, and dynamic reflex reference', () => {
    const { run, getDoc, setDoc, byName } = createDocRunner();
    run('A = Point(2, 0)');
    run('B = Point(0, 0)');
    run(`C = Point(1, ${Math.sqrt(3)})`);

    run('angInt = Angle(A, B, C)');
    run('angRef = ReflexAngle(A, B, C)');
    run('angCcw = DirectedAngle(A, B, C, "ccw")');
    run('angCw = DirectedAngle(A, B, C, "cw")');

    // Angle with given size 270° (both CCW and CW) must measure 270° (never collapse to 90°)
    run('D = Point(6, 0)');
    run('E = Point(4, 0)');
    run('ang270 = Angle(D, E, 270°)');
    run('ang270cw = Angle(D, E, 270°, "cw")');

    // Dynamic angle referencing reflex angle (angRef / 2 = 150°)
    run('angHalfRef = Angle(D, E, angRef / 2)');

    const ev = evaluateDocument(getDoc());
    const deg = (name: string, m = ev) => {
      const e = m.get(byName(name).id);
      return e?.kind === 'measurement' && e.status === 'defined' ? e.angleDeg ?? NaN : NaN;
    };

    expect(deg('angInt')).toBeCloseTo(60, 5);
    expect(deg('angRef')).toBeCloseTo(300, 5);
    expect(deg('angCcw')).toBeCloseTo(60, 5);
    expect(deg('angCw')).toBeCloseTo(300, 5);
    expect(deg('ang270')).toBeCloseTo(270, 5);
    expect(deg('ang270cw')).toBeCloseTo(270, 5);
    expect(deg('angHalfRef')).toBeCloseTo(150, 5);

    // Switch angInt metric from interior -> reflex dynamically
    const angIntObj = byName('angInt');
    setDoc({
      ...getDoc(),
      objects: {
        ...getDoc().objects,
        [angIntObj.id]: { ...angIntObj, metric: 'angle_three_points_reflex' } as typeof angIntObj,
      },
    });
    expect(deg('angInt', evaluateDocument(getDoc()))).toBeCloseTo(300, 5);

    // Move C to (0, 2) -> interior 90°, reflex 270° -> angHalfRef dynamically becomes 135°!
    const evMoved = evaluateDocument(getDoc(), { [byName('C').id]: { x: 0, y: 2 } });
    expect(deg('angRef', evMoved)).toBeCloseTo(270, 5);
    expect(deg('angHalfRef', evMoved)).toBeCloseTo(135, 5);
  });

  test('Task 3 & 4: Segment with Given Length, Semicircle, CircumcircularArc, CircularSector, and Compass', () => {
    const { run, getDoc, byName } = createDocRunner();
    run('A = Point(0, 0)');
    run('B = Point(4, 0)');
    run('O = Point(0, 0)');
    run('U = Point(0, 4)');
    run('L = Slider(1, 10, 0.5, 3)');

    // Segment with Given Length referencing Slider L
    run('sLen = Segment(A, L)');
    // Invalid non-positive length rejected
    expect(parseAndCompileCommand('Segment(A, -2)', getDoc()).ok).toBe(false);
    expect(parseAndCompileCommand('Segment(A, 0)', getDoc()).ok).toBe(false);

    // Semicircle, CircumcircularArc, CircularSector, Compass
    run('semi = Semicircle(A, B)');
    run('M = Point(2, 2)');
    run('arc3 = CircumcircularArc(A, M, B)');
    run('sec1 = CircularSector(O, B, U)');
    run('secArea = Area(sec1)');
    run('arcLen = Perimeter(semi)');
    run('compC = Compass(sLen, B)');

    const ev = evaluateDocument(getDoc());
    const sEv = ev.get(byName('sLen').id);
    expect(sEv?.status).toBe('defined');
    if (sEv && 'p1' in sEv && sEv.p1 && sEv.p2) {
      expect(Math.hypot(sEv.p2[0] - sEv.p1[0], sEv.p2[1] - sEv.p1[1])).toBeCloseTo(3, 6);
    }

    // Semicircle radius = 2, arc length = 2*pi
    const semiEv = ev.get(byName('semi').id);
    expect(semiEv?.kind === 'circular_arc' ? semiEv.arc?.radius : 0).toBeCloseTo(2, 6);
    const arcLenEv = ev.get(byName('arcLen').id);
    expect(arcLenEv?.kind === 'measurement' ? arcLenEv.value : 0).toBeCloseTo(2 * Math.PI, 5);

    // CircumcircularArc passes through A(0,0), M(2,2), B(4,0) -> center (2,0), radius 2
    const arc3Ev = ev.get(byName('arc3').id);
    expect(arc3Ev?.kind === 'circular_arc' ? arc3Ev.arc?.radius : 0).toBeCloseTo(2, 6);

    // CircularSector(O, B(4,0), U(0,4)) -> quarter circle of radius 4 -> area = 4*pi
    const secAreaEv = ev.get(byName('secArea').id);
    expect(secAreaEv?.kind === 'measurement' ? secAreaEv.value : 0).toBeCloseTo(4 * Math.PI, 5);

    // Compass circle radius matches sLen = 3
    expect(ev.get(byName('compC').id)).toMatchObject({ status: 'defined', radius: 3 });

    // Drag B to (8, 0) -> semicircle radius doubles to 4, sector area quadruples to 16*pi
    const evMoved = evaluateDocument(getDoc(), { [byName('B').id]: { x: 8, y: 0 } });
    const semiMoved = evMoved.get(byName('semi').id);
    expect(semiMoved?.kind === 'circular_arc' ? semiMoved.arc?.radius : 0).toBeCloseTo(4, 6);
  });

  test('Task 5: Concave Polygon InteriorAngles (>180° reflex interior vertex), Persistence, and Export', () => {
    const { run, getDoc, byName } = createDocRunner();
    // Concave dart quadrilateral: (0,0), (4,0), (2,1) [concave!], (2,4)
    run('P1 = Point(0, 0)');
    run('P2 = Point(4, 0)');
    run('P3 = Point(2, 1)');
    run('P4 = Point(2, 4)');
    run('dart = Polygon(P1, P2, P3, P4)');
    const createdAngles = run('InteriorAngles(dart)');
    expect(createdAngles).toHaveLength(4);

    const ev = evaluateDocument(getDoc());
    const degs = createdAngles.map((a) => {
      const e = ev.get(a.id);
      return e?.kind === 'measurement' && e.status === 'defined' ? e.angleDeg ?? NaN : NaN;
    });
    // Sum of interior angles of any simple quadrilateral MUST be 360°, with 1 reflex vertex > 180°
    const sum = degs.reduce((acc, d) => acc + d, 0);
    expect(sum).toBeCloseTo(360, 4);
    expect(degs.some((d) => d > 180)).toBe(true);

    // Circle center via conic_feature
    run('c1 = Circle(P1, P2)');
    run('ctr = ConicFeature(c1, "center")');
    expect(evaluateDocument(getDoc()).get(byName('ctr').id)).toMatchObject({ status: 'defined', x: 0, y: 0 });

    // Save/Load .thaigeo + .thaigeodeck + Export SVG & TikZ
    const nowIso = new Date().toISOString();
    const saved = serializeProjectFile(getDoc(), {
      projectId: 'a52-test',
      title: 'A5.2 Test',
      description: '',
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
    });
    expect(parseAndValidateProjectFile(saved).ok).toBe(true);
    const slide = createLessonSlide({ title: 'S1', document: getDoc() });
    const deckSer = serializeLessonDeckFile({
      deckId: 'a52-deck',
      title: 'A5.2 Deck',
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
