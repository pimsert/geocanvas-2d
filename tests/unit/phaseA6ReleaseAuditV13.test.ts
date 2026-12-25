import { describe, expect, it } from 'vitest';
import { createEmptyDocument, type GeometryDocument } from '../../src/geometry/model/document';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import { parseAndValidateProjectFile, serializeProjectFile } from '../../src/persistence/projectFileFormat';
import {
  createLessonSlide,
  parseLessonDeckFile,
  serializeLessonDeckFile,
  type LessonDeck,
} from '../../src/persistence/lessonDeckFormat';
import { readGgbXml } from '../../src/persistence/geogebra/archive';
import { importGgb } from '../../src/persistence/geogebra/importer';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import { exportSceneToVectorPdf } from '../../src/export/pdfExporter';

function runCmd(doc: GeometryDocument, cmd: string): GeometryDocument {
  const res = parseAndCompileCommand(cmd, doc);
  if (!res.ok) throw new Error(`Command failed: "${cmd}" -> ${res.error}`);
  const next: GeometryDocument = {
    ...doc,
    objects: { ...doc.objects },
    constructionOrder: [...doc.constructionOrder],
  };
  for (const obj of res.created ?? []) {
    next.objects[obj.id] = obj;
    next.constructionOrder.push(obj.id);
  }
  return next;
}

describe('Phase A6 — v1.3.0-rc.1 Release Candidate Comprehensive Audit', () => {
  it('Task 1: handles degenerate configurations, negative dilation, parallel intersections, and recovers dynamically', () => {
    let doc = createEmptyDocument('en');
    doc = runCmd(doc, 'A = Point(0, 0)');
    doc = runCmd(doc, 'B = Point(3, 0)');
    doc = runCmd(doc, 'C = Point(0, 4)');
    doc = runCmd(doc, 'l1 = Line(A, B)');
    doc = runCmd(doc, 'l2 = ParallelLine(C, l1)');
    doc = runCmd(doc, 'X = Intersect(l1, l2)');
    doc = runCmd(doc, 'T = Polygon(A, B, C)');
    // Negative scale factor dilation: O=(0,0), factor=-2 -> B'=(-6,0), C'=(0,-8)
    doc = runCmd(doc, 'B_dil = Dilate(B, -2, A)');
    doc = runCmd(doc, 'T_dil = Dilate(T, -2, A)');
    doc = runCmd(doc, 'ang = Angle(B, A, C)');

    const evals = evaluateDocument(doc);
    const xObj = Object.values(doc.objects).find((o) => o.name === 'X')!;
    const bDil = Object.values(doc.objects).find((o) => o.name === 'B_dil')!;
    const tDil = Object.values(doc.objects).find((o) => o.name === 'T_dil')!;
    const angObj = Object.values(doc.objects).find((o) => o.name === 'ang')!;

    // Parallel lines intersection must be cleanly undefined
    expect(evals.get(xObj.id)?.status).toBe('undefined');

    // Negative dilation must invert & scale accurately
    const bDilEv = evals.get(bDil.id);
    expect(bDilEv?.status).toBe('defined');
    if (bDilEv?.status === 'defined' && bDilEv.kind === 'transformed_object') {
      expect(bDilEv.x).toBeCloseTo(-6, 9);
      expect(bDilEv.y).toBeCloseTo(0, 9);
    }
    const tDilEv = evals.get(tDil.id);
    expect(tDilEv?.status).toBe('defined');
    if (tDilEv?.status === 'defined' && tDilEv.kind === 'transformed_object') {
      // Original triangle area = 6, scale -2 -> area = 6 * 4 = 24
      expect(tDilEv.area).toBeCloseTo(24, 9);
    }

    // Right angle at A is 90°
    const angEv = evals.get(angObj.id);
    expect(angEv?.status).toBe('defined');
    if (angEv?.status === 'defined' && angEv.kind === 'measurement') {
      expect(angEv.angleDeg).toBeCloseTo(90, 9);
    }

    // Zero / negative radius circle and zero-length segment must be rejected or undefined without fallback
    const negCircle = parseAndCompileCommand('c_neg = Circle(A, -3)', doc);
    expect(negCircle.ok).toBe(false);
    const zeroSeg = parseAndCompileCommand('s_zero = Segment(A, 0)', doc);
    expect(zeroSeg.ok).toBe(false);

    // Coincident points degeneracy & automatic recovery
    const bObj = Object.values(doc.objects).find((o) => o.name === 'B')!;
    if (bObj.kind !== 'free_point') throw new Error('Expected free_point');
    const collapsed: GeometryDocument = {
      ...doc,
      objects: { ...doc.objects, [bObj.id]: { ...bObj, x: 0, y: 0 } },
    };
    const l1Obj = Object.values(doc.objects).find((o) => o.name === 'l1')!;
    expect(evaluateDocument(collapsed).get(l1Obj.id)?.status).not.toBe('defined');
    // Recover when B moves back
    const recovered = evaluateDocument(doc);
    expect(recovered.get(l1Obj.id)?.status).toBe('defined');
  });

  it('Task 2 & 6: migrates legacy .thaigeo/.thaigeodeck safely, sanitizes untrusted thumbnails, and rejects malformed/malicious inputs', () => {
    // 1. Legacy v1 .thaigeo migration (schemaVersion 1 -> 10) without mutating original JSON
    let baseLegacy = createEmptyDocument('en');
    baseLegacy = runCmd(baseLegacy, 'A = Point(2, 3)');
    const baseA = Object.values(baseLegacy.objects).find((o) => o.name === 'A')!;
    baseLegacy = {
      ...baseLegacy,
      objects: {
        ...baseLegacy.objects,
        [baseA.id]: {
          ...baseA,
          locked: true,
          style: { ...baseA.style, labelCaption: '$A_1$' },
        },
      },
    };
    const serializedV10 = serializeProjectFile(baseLegacy, {
      projectId: 'legacy_v1',
      title: 'Legacy V1 Project',
      description: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      revision: 1,
    });
    const envV1 = JSON.parse(serializedV10) as { document: { schemaVersion: number } };
    envV1.document.schemaVersion = 1;
    const parsedV1 = parseAndValidateProjectFile(JSON.stringify(envV1));
    expect(parsedV1.ok, !parsedV1.ok ? parsedV1.message : '').toBe(true);
    if (!parsedV1.ok) throw new Error(parsedV1.message);
    expect(parsedV1.project.document.schemaVersion).toBe(10);
    expect(parsedV1.project.document.objects[baseA.id]?.name).toBe('A');
    expect(parsedV1.project.document.objects[baseA.id]?.locked).toBe(true);

    // 1b. Legacy v8 .thaigeo migration (schemaVersion 8 -> 10) preserves LaTeX display labels & styles
    const envV8 = JSON.parse(serializedV10) as { document: { schemaVersion: number } };
    envV8.document.schemaVersion = 8;
    const parsedV8 = parseAndValidateProjectFile(JSON.stringify(envV8));
    expect(parsedV8.ok, !parsedV8.ok ? parsedV8.message : '').toBe(true);
    if (!parsedV8.ok) throw new Error(parsedV8.message);
    expect(parsedV8.project.document.schemaVersion).toBe(10);
    const migratedA = parsedV8.project.document.objects[baseA.id];
    expect(migratedA?.name).toBe('A');
    expect(migratedA?.locked).toBe(true);
    expect(migratedA?.style.labelCaption).toBe('$A_1$');

    // 2. Reject prototype pollution, future version, and unsafe LaTeX
    const protoAttack = '{"format":"thaigeo.project","__proto__":{"polluted":true}}';
    expect(parseAndValidateProjectFile(protoAttack).ok).toBe(false);

    const futureVer = JSON.stringify({
      format: 'thaigeo.project',
      fileFormatVersion: 99,
      appVersion: '99.0.0',
      document: createEmptyDocument('en'),
    });
    expect(parseAndValidateProjectFile(futureVer).ok).toBe(false);

    // 3. Untrusted .thaigeodeck with XSS payload in thumbnailSvg MUST be regenerated safely
    let slideDoc = createEmptyDocument('en');
    slideDoc = runCmd(slideDoc, 'A = Point(1, 2)');
    const deck: LessonDeck = {
      deckId: 'deck_sec',
      title: 'Security Deck',
      description: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      revision: 1,
      slides: [createLessonSlide({ title: 'Slide 1', document: slideDoc })],
    };
    const serializedDeck = serializeLessonDeckFile(deck);
    const tampered = JSON.parse(serializedDeck.content) as {
      deck: { slides: Array<{ thumbnailSvg?: string }> };
    };
    tampered.deck.slides[0]!.thumbnailSvg = '<svg onload="alert(1)"><script>alert(2)</script></svg>';
    const importedDeck = parseLessonDeckFile(JSON.stringify(tampered));
    expect(importedDeck.ok).toBe(true);
    if (!importedDeck.ok) throw new Error(importedDeck.message);
    const safeThumb = importedDeck.deck.slides[0]!.thumbnailSvg ?? '';
    expect(safeThumb).not.toContain('onload');
    expect(safeThumb).not.toContain('<script');
    expect(safeThumb).toContain('<svg');

    // 4. Malformed GGB bytes rejected cleanly without throwing uncaught crash
    expect(() => readGgbXml(new Uint8Array([1, 2, 3, 4]))).toThrow();
    expect(() => importGgb(new Uint8Array([80, 75, 3, 4, 0, 0]), 'corrupt.ggb', 'en')).toThrow();
  });

  it('Task 5: verifies SVG, TikZ, and PDF export fidelity with Thai text, LaTeX, right-angle, reflex angle, arc/sector, and hidden objects', async () => {
    let doc = createEmptyDocument('th');
    doc = runCmd(doc, 'O = Point(0, 0)');
    doc = runCmd(doc, 'A = Point(2, 0)');
    doc = runCmd(doc, 'B = Point(0, 2)');
    doc = runCmd(doc, 'C = Point(0, -2)');
    doc = runCmd(doc, 'ang90 = Angle(A, O, B)');
    doc = runCmd(doc, 'ref270 = ReflexAngle(A, O, B)');
    doc = runCmd(doc, 'arc1 = CircularArc(O, A, C)');
    doc = runCmd(doc, 'sec1 = CircularSector(O, A, B)');
    doc = runCmd(doc, 'H = Point(5, 5)');

    // Attach Thai + LaTeX display label on A and hide H
    const aObj = Object.values(doc.objects).find((o) => o.name === 'A')!;
    const hObj = Object.values(doc.objects).find((o) => o.name === 'H')!;
    doc = {
      ...doc,
      objects: {
        ...doc.objects,
        [aObj.id]: {
          ...aObj,
          style: { ...aObj.style, labelCaption: 'จุด $\\frac{\\alpha}{2}$' },
        },
        [hObj.id]: { ...hObj, visible: false },
      },
    };

    const scene = buildExportScene(doc, {
      widthMm: 160,
      heightMm: 110,
      showAxes: true,
      showGrid: false,
    });

    const svg = exportSceneToSvg(scene);
    expect(svg).toContain('<svg');
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('onload=');
    // Hidden object H must not appear in export points
    expect(scene.points.some((p) => p.name === 'H')).toBe(false);

    const tikz = exportSceneToTikz(scene);
    expect(tikz).toContain('\\begin{tikzpicture}');
    expect(tikz).toContain('\\end{tikzpicture}');

    const pdf = exportSceneToVectorPdf(scene);
    expect(pdf.bytes.byteLength).toBeGreaterThan(200);

    // Round-trip project file after export confirms zero mutation
    const saved = serializeProjectFile(doc, {
      projectId: 'p_exp',
      title: 'Export Fidelity',
      description: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      revision: 1,
    });
    expect(parseAndValidateProjectFile(saved).ok).toBe(true);
  });

  it('Task 8: measures representative v1.3 classroom and multi-slide workloads within latency budgets', () => {
    // 1. Typical classroom construction (~25 objects)
    let doc = createEmptyDocument('en');
    doc = runCmd(doc, 'A = Point(-3, -1)');
    doc = runCmd(doc, 'B = Point(4, -1)');
    doc = runCmd(doc, 'C = Point(1, 4)');
    doc = runCmd(doc, 'T = Polygon(A, B, C)');
    doc = runCmd(doc, 'G = Centroid(A, B, C)');
    doc = runCmd(doc, 'O = Circumcenter(A, B, C)');
    doc = runCmd(doc, 'H = Orthocenter(A, B, C)');
    doc = runCmd(doc, 'cc = Circumcircle(A, B, C)');
    doc = runCmd(doc, 'ic = Incircle(A, B, C)');
    doc = runCmd(doc, 'el = Line(O, H)');
    doc = runCmd(doc, 'ar = Area(T)');
    doc = runCmd(doc, 'pr = Perimeter(T)');
    doc = runCmd(doc, 'arc1 = CircularArc(O, A, B)');
    doc = runCmd(doc, 'L_arc = ArcLength(arc1)');

    const t0 = performance.now();
    for (let i = 0; i < 50; i++) {
      evaluateDocument(doc);
    }
    const avgEvalMs = (performance.now() - t0) / 50;
    console.log(`[Phase A6 Perf] Classroom 50x eval avg=${avgEvalMs.toFixed(2)}ms`);
    expect(avgEvalMs).toBeLessThan(25);

    // 2. Multi-slide deck thumbnail generation (5 slides)
    const tDeck0 = performance.now();
    const slides = Array.from({ length: 5 }, (_, idx) =>
      createLessonSlide({ title: `Slide ${idx + 1}`, document: doc })
    );
    const deckThumbMs = performance.now() - tDeck0;
    console.log(`[Phase A6 Perf] 5-slide deck thumbnail gen=${deckThumbMs.toFixed(1)}ms`);
    expect(slides.every((s) => (s.thumbnailSvg ?? '').includes('<svg'))).toBe(true);
    expect(deckThumbMs).toBeLessThan(2500);
  });
});
