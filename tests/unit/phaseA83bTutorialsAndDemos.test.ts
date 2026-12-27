import { beforeEach, describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { LEARNING_TUTORIALS } from '../../src/manual/tutorials';
import { validateLearningTutorials } from '../../src/manual/tutorialValidator';
import { validateDocumentGraph } from '../../src/geometry/dependencies/dependencyGraph';
import { evaluateDocument, type EvaluatedObject } from '../../src/geometry/evaluation/evaluator';
import {
  createEmptyDocument,
  DEFAULT_POINT_STYLE,
  GeometryDocumentV10Schema,
  shouldRenderRightAngleSquare,
  type GeometryDocument,
} from '../../src/geometry/model/document';
import {
  parseAndValidateProjectFile,
  serializeProjectFile,
} from '../../src/persistence/projectFileFormat';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import {
  requestExampleLaunch,
  resetExampleLauncherForTests,
} from '../../src/stores/exampleLauncher';
import { useDocumentStore } from '../../src/stores/documentStore';
import { useProjectStore } from '../../src/stores/projectStore';
import { useUIStore } from '../../src/stores/uiStore';

function getDemoDoc(id: string): GeometryDocument {
  const demo = DEMO_PROJECTS.find((d) => d.id === id);
  if (!demo) throw new Error(`Demo not found: ${id}`);
  return demo.build();
}

function movePoint(doc: GeometryDocument, id: string, x: number, y: number): GeometryDocument {
  const target = doc.objects[id];
  if (!target || target.kind !== 'free_point') {
    throw new Error(`Free point not found: ${id}`);
  }
  return {
    ...doc,
    objects: {
      ...doc.objects,
      [id]: { ...target, x, y },
    },
  };
}

function setSlider(doc: GeometryDocument, id: string, value: number): GeometryDocument {
  const target = doc.objects[id];
  if (!target || target.kind !== 'numeric_slider') {
    throw new Error(`Slider not found: ${id}`);
  }
  return {
    ...doc,
    objects: {
      ...doc.objects,
      [id]: { ...target, value },
    },
  };
}

function expectDefinedNumeric(evals: Map<string, EvaluatedObject>, id: string): number {
  const ev = evals.get(id);
  expect(ev?.status, `Expected ${id} to be defined`).toBe('defined');
  if (!ev || ev.status !== 'defined' || !('value' in ev) || typeof ev.value !== 'number') {
    throw new Error(`Object ${id} has no numeric value`);
  }
  expect(Number.isFinite(ev.value)).toBe(true);
  return ev.value;
}

function expectDefinedCoords(evals: Map<string, EvaluatedObject>, id: string): [number, number] {
  const ev = evals.get(id);
  expect(ev?.status, `Expected ${id} to be defined`).toBe('defined');
  if (!ev || ev.status !== 'defined') {
    throw new Error(`Object ${id} is not defined`);
  }
  if ('x' in ev && 'y' in ev && typeof ev.x === 'number' && typeof ev.y === 'number') {
    expect(Number.isFinite(ev.x)).toBe(true);
    expect(Number.isFinite(ev.y)).toBe(true);
    return [ev.x, ev.y];
  }
  if ('point' in ev && Array.isArray(ev.point) && ev.point.length >= 2) {
    const x = ev.point[0] as number;
    const y = ev.point[1] as number;
    expect(Number.isFinite(x)).toBe(true);
    expect(Number.isFinite(y)).toBe(true);
    return [x, y];
  }
  throw new Error(`Object ${id} has no point coordinates`);
}

function expectNoNaNInEvaluations(evals: Map<string, EvaluatedObject>): void {
  for (const [, ev] of evals) {
    if (ev.status !== 'defined') continue;
    if ('value' in ev && typeof ev.value === 'number') {
      expect(Number.isNaN(ev.value)).toBe(false);
    }
    if ('x' in ev && typeof ev.x === 'number') {
      expect(Number.isNaN(ev.x)).toBe(false);
    }
    if ('y' in ev && typeof ev.y === 'number') {
      expect(Number.isNaN(ev.y)).toBe(false);
    }
    if ('radius' in ev && typeof ev.radius === 'number') {
      expect(Number.isNaN(ev.radius)).toBe(false);
    }
  }
}

const BASELINE_79_DEMO_IDS = [
  'demo-linear',
  'demo-circle-constrained',
  'demo-triangle-circumcircle',
  'demo-pentagon',
  'demo-hexagon',
  'demo-dependency-chain',
  'demo-line-intersections',
  'demo-circle-intersections',
  'demo-tangents',
  'demo-perp-bisectors',
  'demo-triangle-centers',
  'demo-euler-line',
  'demo-nine-point-circle',
  'demo-midpoint-theorem',
  'demo-p4-quadratic',
  'demo-p4-transform-lab',
  'demo-p4-measure-chain',
  'demo-p4-discontinuities',
  'demo-p4-parametric',
  'demo-p4-conics',
  'demo-p6-pythagorean',
  'demo-p6-isosceles',
  'demo-p6-parallel',
  'demo-p6-thai-worksheet',
  'demo-a1-rotated-ellipse',
  'demo-a1-rotated-hyperbola',
  'demo-a1-rotated-parabola',
  'demo-a1-dynamic-conic',
  'demo-a2-circle-origin',
  'demo-a2-circle-through-origin',
  'demo-a2-cardioid',
  'demo-a2-limacon-no-loop',
  'demo-a2-limacon-loop',
  'demo-a2-rose-odd',
  'demo-a2-rose-even',
  'demo-a2-lemniscate',
  'demo-a2-archimedean-spiral',
  'demo-a2-log-spiral',
  'demo-a2-discontinuous-sec',
  'demo-a2-slider-rose',
  'demo-a3-unit-circle',
  'demo-a3-rotated-ellipse',
  'demo-a3-folium',
  'demo-a3-cusp',
  'demo-a3-lemniscate',
  'demo-a3-cassini',
  'demo-a3-heart',
  'demo-a3-trig-grid',
  'demo-a3-disconnected',
  'demo-a3-singular-cross',
  'demo-a3-domain-restricted',
  'demo-a3-slider-family',
  'demo-a4-disk',
  'demo-a4-exterior',
  'demo-a4-halfplane',
  'demo-a4-strict-parabola',
  'demo-a4-parabola-line',
  'demo-a4-annulus',
  'demo-a4-two-disks-and',
  'demo-a4-union-overlap',
  'demo-a4-union-disconnected',
  'demo-a4-feasible-lp',
  'demo-a4-slider-annulus',
  'demo-a4-domain-log',
  'demo-a4-crosshatch-mixed-boundary',
  'demo-a4-publication-latex-labels',
  'demo-a5-definite-integral',
  'demo-a5-signed-vs-area',
  'demo-a5-area-between',
  'demo-a5-polar-cardioid-area',
  'demo-a5-annulus-area',
  'demo-a5-lens-area',
  'demo-a5-arc-length-parametric',
  'demo-a5-tangent-normal',
  'demo-a5-advanced-intersections',
  'demo-a5-slider-integral',
  'demo-conic-5-points',
  'demo-parabola-4-points',
  'demo-dilated-circle-intersect',
] as const;

function expectDefinedAngleSweep(evals: Map<string, EvaluatedObject>, id: string): number {
  const ev = evals.get(id);
  expect(ev?.status, `Expected ${id} to be defined`).toBe('defined');
  expect(ev && 'angleSweep' in ev && typeof ev.angleSweep === 'number', `Expected ${id}.angleSweep`).toBe(true);
  const sweep = (ev as { angleSweep: number }).angleSweep;
  expect(Number.isFinite(sweep)).toBe(true);
  return sweep;
}

function expectDefinedLinear(
  evals: Map<string, EvaluatedObject>,
  id: string
): { p1: readonly [number, number]; p2: readonly [number, number] } {
  const ev = evals.get(id);
  expect(ev?.status, `Expected linear ${id} to be defined`).toBe('defined');
  expect(
    ev && 'p1' in ev && 'p2' in ev && Array.isArray(ev.p1) && Array.isArray(ev.p2),
    `Expected linear endpoints p1/p2 on ${id}`
  ).toBe(true);
  const { p1, p2 } = ev as { p1: readonly [number, number]; p2: readonly [number, number] };
  expect(Number.isFinite(p1[0]) && Number.isFinite(p1[1])).toBe(true);
  expect(Number.isFinite(p2[0]) && Number.isFinite(p2[1])).toBe(true);
  return { p1, p2 };
}

function expectDefinedCircleRadius(evals: Map<string, EvaluatedObject>, id: string): number {
  const ev = evals.get(id);
  expect(ev?.status, `Expected circle ${id} to be defined`).toBe('defined');
  expect(ev && 'radius' in ev && typeof ev.radius === 'number', `Expected circle radius on ${id}`).toBe(true);
  const radius = (ev as { radius: number }).radius;
  expect(Number.isFinite(radius) && radius > 0).toBe(true);
  return radius;
}

function roundTripAndExportSmoke(doc: GeometryDocument, title: string): void {
  const raw = serializeProjectFile(doc, {
    projectId: doc.id,
    title,
    description: '',
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z',
    revision: 1,
  });
  const parsed = parseAndValidateProjectFile(raw);
  expect(parsed.ok).toBe(true);
  const scene = buildExportScene(doc, { widthMm: 160, heightMm: 110, showAxes: true, showGrid: true });
  expect(exportSceneToSvg(scene)).toContain('<svg');
  expect(exportSceneToTikz(scene)).toContain('\\begin{tikzpicture}');
}

describe('Phase A8.3b — Catalog Expansion (79 -> 82) & Tutorial Metadata Validation', () => {
  it('contains exactly 82 unique demo IDs and preserves the complete ordered baseline 79 demo IDs', () => {
    expect(DEMO_PROJECTS).toHaveLength(82);
    const ids = DEMO_PROJECTS.map((d) => d.id);
    expect(new Set(ids).size).toBe(82);
    expect(ids).toEqual([
      ...BASELINE_79_DEMO_IDS,
      'demo-v13-arc-sector-angles',
      'demo-v13-polygon-edge-ops',
      'demo-v13-parameter-constructions',
    ]);
  });

  it('validates all 8 curated bilingual tutorials (T1–T8) cleanly', () => {
    const report = validateLearningTutorials(LEARNING_TUTORIALS, DEMO_PROJECTS);
    expect(report.ok, JSON.stringify(report.issues)).toBe(true);
    expect(report.tutorialCount).toBe(8);
    expect(report.issues).toEqual([]);

    expect(LEARNING_TUTORIALS.map((t) => t.id)).toEqual([
      'tutorial-triangle-centers-euler',
      'tutorial-arc-sector-angles',
      'tutorial-polygon-edge-ops',
      'tutorial-parameter-constructions',
      'tutorial-rotated-conics-5pt',
      'tutorial-polar-implicit-regions',
      'tutorial-numerical-calculus',
      'tutorial-lesson-deck-export',
    ]);

    // T1–T7 require unsaved guard; T8 is workflow-only
    for (const t of LEARNING_TUTORIALS.slice(0, 7)) {
      expect(t.demoIds.length).toBeGreaterThan(0);
      expect(t.requiresUnsavedGuard).toBe(true);
    }
    const t8 = LEARNING_TUTORIALS[7]!;
    expect(t8.demoIds).toEqual([]);
    expect(t8.requiresUnsavedGuard).toBe(false);
  });

  it('detects invalid tutorial metadata in validateLearningTutorials', () => {
    const broken = LEARNING_TUTORIALS.map((t) => ({ ...t }));
    broken[0] = {
      ...broken[0]!,
      sectionId: 'sec-nonexistent',
      demoIds: ['demo-does-not-exist'],
      requiresUnsavedGuard: false,
      title: { th: '   ', en: '' },
    };
    const report = validateLearningTutorials(broken, DEMO_PROJECTS);
    expect(report.ok).toBe(false);
    expect(report.issues.some((i) => i.field === 'sectionId')).toBe(true);
    expect(report.issues.some((i) => i.field === 'demoIds')).toBe(true);
    expect(report.issues.some((i) => i.field === 'requiresUnsavedGuard')).toBe(true);
    expect(report.issues.some((i) => i.field === 'title.th')).toBe(true);
    expect(report.issues.some((i) => i.field === 'title.en')).toBe(true);
  });

  it('verifies Demo #67 mathematical content and corrected ½x² title', () => {
    const demo67 = DEMO_PROJECTS.find((d) => d.id === 'demo-a5-definite-integral')!;
    expect(demo67.titleTh).toContain('½x²');
    expect(demo67.titleEn).toContain('½x²');
    const doc = demo67.build();
    const fn = doc.objects['fn_x2'];
    expect(fn?.kind === 'function_plot' && fn.expression).toBe('0.5*x^2');
    const evals = evaluateDocument(doc);
    const integralVal = expectDefinedNumeric(evals, 'int_x2');
    // Composite trapezoid for 0.5*x^2 on [0, 3] with n = 12 equals exactly 4.515625
    expect(integralVal).toBeCloseTo(4.515625, 9);
  });
});

describe('Phase A8.3b — Demo #80: demo-v13-arc-sector-angles', () => {
  it('satisfies exact initial invariants, right-angle marker, 270° drag, terminal-ray projection, degeneracy & recovery', () => {
    const doc = getDemoDoc('demo-v13-arc-sector-angles');
    expect(GeometryDocumentV10Schema.safeParse(doc).success).toBe(true);
    expect(validateDocumentGraph(doc).valid).toBe(true);

    const evals = evaluateDocument(doc);
    expectNoNaNInEvaluations(evals);

    // Initial state: O=(0,0), A=(3,0), B=(0,3) -> r=3, theta=pi/2
    const angCcw = expectDefinedNumeric(evals, 'ang_ccw');
    const angReflex = expectDefinedNumeric(evals, 'ang_reflex');
    expect(angCcw).toBeCloseTo(Math.PI / 2, 9);
    expect(angReflex).toBeCloseTo((3 * Math.PI) / 2, 9);
    expect(shouldRenderRightAngleSquare(doc.objects['ang_ccw'], angCcw)).toBe(true);

    expect(expectDefinedNumeric(evals, 'L_arc')).toBeCloseTo((3 * Math.PI) / 2, 9);
    expect(expectDefinedNumeric(evals, 'A_sec')).toBeCloseTo((9 * Math.PI) / 4, 9);
    expect(expectDefinedNumeric(evals, 'P_sec')).toBeCloseTo(6 + (3 * Math.PI) / 2, 9);
    expect(expectDefinedNumeric(evals, 'L_semi')).toBeCloseTo((3 * Math.PI) / 2, 9);

    // Verify reflex-angle magnitude, signed rendering sweep (angleSweep), and directed CCW angle:
    // At B=(0,3): CCW = pi/2 (sweep +pi/2), reflex = 3*pi/2 (negative signed sweep -3*pi/2)
    expect(angCcw).not.toBeCloseTo(angReflex, 4);
    expect(angCcw + angReflex).toBeCloseTo(2 * Math.PI, 9);
    expect(expectDefinedAngleSweep(evals, 'ang_ccw')).toBeCloseTo(Math.PI / 2, 9);
    expect(expectDefinedAngleSweep(evals, 'ang_reflex')).toBeCloseTo((-3 * Math.PI) / 2, 9);
    // At B=(1,1): CCW = pi/4 (sweep +pi/4), reflex = 7*pi/4 (negative signed sweep -7*pi/4)
    const evals45 = evaluateDocument(movePoint(doc, 'pB', 1, 1));
    const ccw45 = expectDefinedNumeric(evals45, 'ang_ccw');
    const reflex45 = expectDefinedNumeric(evals45, 'ang_reflex');
    expect(ccw45).toBeCloseTo(Math.PI / 4, 9);
    expect(reflex45).toBeCloseTo((7 * Math.PI) / 4, 9);
    expect(expectDefinedAngleSweep(evals45, 'ang_reflex')).toBeCloseTo((-7 * Math.PI) / 4, 9);
    expect(ccw45).not.toBeCloseTo(reflex45, 4);

    // Move B to (0, -3) -> 270° CCW sweep (CCW >= pi, so reflex signed sweep is positive +3*pi/2)
    const doc270 = movePoint(doc, 'pB', 0, -3);
    const evals270 = evaluateDocument(doc270);
    expectNoNaNInEvaluations(evals270);
    const ang270 = expectDefinedNumeric(evals270, 'ang_ccw');
    const reflex270 = expectDefinedNumeric(evals270, 'ang_reflex');
    expect(ang270).toBeCloseTo((3 * Math.PI) / 2, 9);
    expect(reflex270).toBeCloseTo((3 * Math.PI) / 2, 9);
    expect(expectDefinedAngleSweep(evals270, 'ang_reflex')).toBeCloseTo((3 * Math.PI) / 2, 9);
    expect(shouldRenderRightAngleSquare(doc270.objects['ang_ccw'], ang270)).toBe(false);
    expect(expectDefinedNumeric(evals270, 'L_arc')).toBeCloseTo((9 * Math.PI) / 2, 9);
    expect(expectDefinedNumeric(evals270, 'A_sec')).toBeCloseTo((27 * Math.PI) / 4, 9);
    expect(expectDefinedNumeric(evals270, 'P_sec')).toBeCloseTo(6 + (9 * Math.PI) / 2, 9);

    // Projected terminal-ray behavior: B=(0, 6) has OB=6 != OA=3, radius stays 3
    const docProj = movePoint(doc, 'pB', 0, 6);
    const evalsProj = evaluateDocument(docProj);
    expect(expectDefinedNumeric(evalsProj, 'L_arc')).toBeCloseTo((3 * Math.PI) / 2, 9);
    expect(expectDefinedNumeric(evalsProj, 'A_sec')).toBeCloseTo((9 * Math.PI) / 4, 9);

    // 180° straight angle: B=(-3, 0)
    const doc180 = movePoint(doc, 'pB', -3, 0);
    const evals180 = evaluateDocument(doc180);
    expect(expectDefinedNumeric(evals180, 'ang_ccw')).toBeCloseTo(Math.PI, 9);
    expect(expectDefinedNumeric(evals180, 'L_arc')).toBeCloseTo(3 * Math.PI, 9);

    // Coincident nonzero rays: B=(5, 0) with O=(0,0), A=(3,0):
    // CCW angle = defined (0, sweep 0); reflex = defined (magnitude 2*pi, signed sweep -2*pi);
    // arc1 & sec1 = degenerate; dependent measurements L_arc, A_sec, P_sec = exact 'undefined'.
    const docZeroSweep = movePoint(doc, 'pB', 5, 0);
    const evalsZeroSweep = evaluateDocument(docZeroSweep);
    expectNoNaNInEvaluations(evalsZeroSweep);
    expect(expectDefinedNumeric(evalsZeroSweep, 'ang_ccw')).toBeCloseTo(0, 9);
    expect(expectDefinedAngleSweep(evalsZeroSweep, 'ang_ccw')).toBeCloseTo(0, 9);
    expect(expectDefinedNumeric(evalsZeroSweep, 'ang_reflex')).toBeCloseTo(2 * Math.PI, 9);
    expect(expectDefinedAngleSweep(evalsZeroSweep, 'ang_reflex')).toBeCloseTo(-2 * Math.PI, 9);
    expect(evalsZeroSweep.get('arc1')?.status).toBe('degenerate');
    expect(evalsZeroSweep.get('sec1')?.status).toBe('degenerate');
    expect(evalsZeroSweep.get('L_arc')?.status).toBe('undefined');
    expect(evalsZeroSweep.get('A_sec')?.status).toBe('undefined');
    expect(evalsZeroSweep.get('P_sec')?.status).toBe('undefined');

    const docZeroSweepRestored = movePoint(docZeroSweep, 'pB', 0, 3);
    const evalsZeroSweepRestored = evaluateDocument(docZeroSweepRestored);
    expect(expectDefinedNumeric(evalsZeroSweepRestored, 'ang_ccw')).toBeCloseTo(Math.PI / 2, 9);
    expect(expectDefinedNumeric(evalsZeroSweepRestored, 'L_arc')).toBeCloseTo((3 * Math.PI) / 2, 9);
    expect(expectDefinedNumeric(evalsZeroSweepRestored, 'A_sec')).toBeCloseTo((9 * Math.PI) / 4, 9);
    expect(expectDefinedNumeric(evalsZeroSweepRestored, 'P_sec')).toBeCloseTo(
      6 + (3 * Math.PI) / 2,
      9
    );

    // Zero-length arm degeneracy: A=O -> arc1/sec1 'degenerate', angle measurements 'undefined', zero NaN
    const docDeg = movePoint(doc, 'pA', 0, 0);
    const evalsDeg = evaluateDocument(docDeg);
    expectNoNaNInEvaluations(evalsDeg);
    expect(evalsDeg.get('arc1')?.status).toBe('degenerate');
    expect(evalsDeg.get('sec1')?.status).toBe('degenerate');
    expect(evalsDeg.get('ang_ccw')?.status).toBe('undefined');
    expect(evalsDeg.get('ang_reflex')?.status).toBe('undefined');

    const docRec = movePoint(docDeg, 'pA', 3, 0);
    const evalsRec = evaluateDocument(docRec);
    expect(expectDefinedNumeric(evalsRec, 'L_arc')).toBeCloseTo((3 * Math.PI) / 2, 9);

    // Round-trip .thaigeo & SVG/TikZ export smoke
    roundTripAndExportSmoke(doc, 'Demo #80 Arc/Sector/Angles');
  });
});

describe('Phase A8.3b — Demo #81: demo-v13-polygon-edge-ops', () => {
  it('satisfies exact edge ops, supporting-line projection, boundary intersections, concave & degeneracy/recovery', () => {
    const doc = getDemoDoc('demo-v13-polygon-edge-ops');
    expect(GeometryDocumentV10Schema.safeParse(doc).success).toBe(true);
    expect(validateDocumentGraph(doc).valid).toBe(true);

    const evals = evaluateDocument(doc);
    expectNoNaNInEvaluations(evals);

    // Midpoint M = (0, -2), Projection H = (2, -2)
    const m = expectDefinedCoords(evals, 'm_ab');
    expect(m[0]).toBeCloseTo(0, 9);
    expect(m[1]).toBeCloseTo(-2, 9);

    const h = expectDefinedCoords(evals, 'proj_h');
    expect(h[0]).toBeCloseTo(2, 9);
    expect(h[1]).toBeCloseTo(-2, 9);

    // Area = 27, Perimeter = 8 + sqrt(29) + sqrt(17) + sqrt(20)
    expect(expectDefinedNumeric(evals, 'area_poly')).toBeCloseTo(27, 9);
    const expectedPerim = 8 + Math.sqrt(29) + Math.sqrt(17) + Math.sqrt(20);
    expect(expectDefinedNumeric(evals, 'perim_poly')).toBeCloseTo(expectedPerim, 9);

    // Unconditional normalized dot product for alt_C perp AB (= (8, 0))
    const altLine = expectDefinedLinear(evals, 'alt_c');
    const altDx = altLine.p2[0] - altLine.p1[0];
    const altDy = altLine.p2[1] - altLine.p1[1];
    const altNorm = Math.hypot(altDx, altDy);
    expect(altNorm).toBeGreaterThan(0);
    expect(Math.abs(altDx / altNorm)).toBeLessThan(1e-9);

    // Unconditional normalized cross product for par_E || BC (= (-2, 5))
    const parLine = expectDefinedLinear(evals, 'par_e');
    const parDx = parLine.p2[0] - parLine.p1[0];
    const parDy = parLine.p2[1] - parLine.p1[1];
    const parNorm = Math.hypot(parDx, parDy);
    expect(parNorm).toBeGreaterThan(0);
    const bcNorm = Math.hypot(-2, 5);
    const cross = (parDx * 5 - parDy * -2) / (parNorm * bcNorm);
    expect(Math.abs(cross)).toBeLessThan(1e-9);

    // Unordered intersection set {(0, -2), (20/9, 22/9)}
    const i1 = expectDefinedCoords(evals, 'ix_fg_0');
    const i2 = expectDefinedCoords(evals, 'ix_fg_1');
    const sorted = [i1, i2].sort((p, q) => p[0] - q[0]);
    expect(sorted[0]![0]).toBeCloseTo(0, 9);
    expect(sorted[0]![1]).toBeCloseTo(-2, 9);
    expect(sorted[1]![0]).toBeCloseTo(20 / 9, 9);
    expect(sorted[1]![1]).toBeCloseTo(22 / 9, 9);

    // Supporting-line extension: move C to (6, 3) -> H = (6, -2) outside finite segment [-4, 4]
    const docExt = movePoint(doc, 'pC', 6, 3);
    const hExt = expectDefinedCoords(evaluateDocument(docExt), 'proj_h');
    expect(hExt[0]).toBeCloseTo(6, 9);
    expect(hExt[1]).toBeCloseTo(-2, 9);

    // Line miss & recovery
    const docMiss = movePoint(movePoint(doc, 'pF', -6, -5), 'pG', -6, 5);
    const evalsMiss = evaluateDocument(docMiss);
    expectNoNaNInEvaluations(evalsMiss);
    expect(evalsMiss.get('ix_fg_0')?.status).toBe('undefined');
    expect(evalsMiss.get('ix_fg_1')?.status).toBe('undefined');
    const docRec = movePoint(movePoint(docMiss, 'pF', -1, -4), 'pG', 3, 4);
    expect(evaluateDocument(docRec).get('ix_fg_0')?.status).toBe('defined');

    // Concave simple polygon: pull D inward to (0, 0) -> area = 16
    const docConcave = movePoint(doc, 'pD', 0, 0);
    const evalsConcave = evaluateDocument(docConcave);
    expectNoNaNInEvaluations(evalsConcave);
    expect(expectDefinedNumeric(evalsConcave, 'area_poly')).toBeCloseTo(16, 9);

    // Degenerate edge (A = B) -> alt_C & proj_h non-defined safely, recover when separated
    const docDegEdge = movePoint(doc, 'pB', -4, -2);
    const evalsDegEdge = evaluateDocument(docDegEdge);
    expectNoNaNInEvaluations(evalsDegEdge);
    expect(['degenerate', 'undefined']).toContain(evalsDegEdge.get('alt_c')?.status);
    expect(['degenerate', 'undefined']).toContain(evalsDegEdge.get('proj_h')?.status);

    // Round-trip & export smoke
    roundTripAndExportSmoke(doc, 'Demo #81 Polygon Edge Ops');
  });
});

describe('Phase A8.3b — Demo #82: demo-v13-parameter-constructions', () => {
  it('verifies slider segment length, compass transfer & degeneracy, explicit-radian rotation & right-angle marker', () => {
    const doc = getDemoDoc('demo-v13-parameter-constructions');
    expect(GeometryDocumentV10Schema.safeParse(doc).success).toBe(true);
    expect(validateDocumentGraph(doc).valid).toBe(true);

    // Verify explicit radian angleExpr
    const uRotDef = doc.objects['pU_rot'];
    expect(uRotDef?.kind === 'transformed_object' && uRotDef.angleExpr).toBe('alpha * pi / 180');

    const evals = evaluateDocument(doc);
    expectNoNaNInEvaluations(evals);

    // A. Segment PQ length follows slider L
    expect(expectDefinedNumeric(evals, 'lenPQ')).toBeCloseTo(3, 9);
    const docL5 = setSlider(doc, 'sl_L', 5.5);
    expect(expectDefinedNumeric(evaluateDocument(docL5), 'lenPQ')).toBeCloseTo(5.5, 9);

    // B. Unconditional Compass circle radius tracks |AB|
    expect(expectDefinedCircleRadius(evals, 'compassC')).toBeCloseTo(3, 9);
    const docB5 = movePoint(doc, 'pB', 0, -3);
    expect(expectDefinedCircleRadius(evaluateDocument(docB5), 'compassC')).toBeCloseTo(5, 9);

    // Compass degeneracy when A = B -> non-defined without NaN; recovers when separated
    const docDeg = movePoint(doc, 'pB', -5, -3);
    const evalsDeg = evaluateDocument(docDeg);
    expectNoNaNInEvaluations(evalsDeg);
    expect(['degenerate', 'undefined']).toContain(evalsDeg.get('compassC')?.status);
    expect(GeometryDocumentV10Schema.safeParse(docDeg).success).toBe(true);

    const docRec = movePoint(docDeg, 'pB', -2, -3);
    expect(expectDefinedCircleRadius(evaluateDocument(docRec), 'compassC')).toBeCloseTo(3, 9);

    // C. Angle with Given Size across 0, 45, 90, 180, 210 degrees
    const testAngles = [0, 45, 90, 180, 210];
    for (const deg of testAngles) {
      const docAng = setSlider(doc, 'sl_alpha', deg);
      const evAng = evaluateDocument(docAng);
      expectNoNaNInEvaluations(evAng);
      const uRot = expectDefinedCoords(evAng, 'pU_rot');
      const vCoords = expectDefinedCoords(evAng, 'pV');
      // Distance |VU'| = |VU| = 3
      expect(Math.hypot(uRot[0] - vCoords[0], uRot[1] - vCoords[1])).toBeCloseTo(3, 9);
      const measuredRad = expectDefinedNumeric(evAng, 'angAlpha');
      expect(measuredRad).toBeCloseTo((deg * Math.PI) / 180, 9);
      expect(shouldRenderRightAngleSquare(docAng.objects['angAlpha'], measuredRad)).toBe(
        deg === 90
      );
    }

    // Round-trip & export smoke
    roundTripAndExportSmoke(doc, 'Demo #82 Parameter Constructions');
  });
});

describe('Phase A8.3b — Compatibility with Existing A8.3a Safe Example Launcher', () => {
  beforeEach(() => {
    resetExampleLauncherForTests();
    const empty = createEmptyDocument('en');
    useDocumentStore.setState({
      document: empty,
      undoStack: [],
      redoStack: [],
    });
    useProjectStore.setState({
      projectId: 'proj_a83b_test',
      title: 'Untitled',
      description: '',
      createdAt: '2026-12-27T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
      currentRevision: 0,
      lastSavedRevision: 0,
      dbRevision: 0,
      saveStatus: 'saved',
      saveError: null,
      lastSavedAt: null,
      conflict: null,
    });
    useUIStore.setState({
      activeWorkspace: 'geometry',
      presentationMode: false,
      autosaveSuspended: false,
      pendingGuardAction: null,
    });
  });

  it('loads all 3 new demos cleanly via requestExampleLaunch when clean, and guards when dirty', () => {
    const newIds = [
      'demo-v13-arc-sector-angles',
      'demo-v13-polygon-edge-ops',
      'demo-v13-parameter-constructions',
    ];
    for (const id of newIds) {
      const res = requestExampleLaunch(id, { source: 'tutorial' });
      expect(res.status).toBe('loaded');
      expect(useDocumentStore.getState().document.schemaVersion).toBe(10);
      // Clean example baseline: saveStatus='saved', dbRevision=0, lastSavedAt=null (displays Example badge)
      expect(useProjectStore.getState().saveStatus).toBe('saved');
      expect(useProjectStore.getState().dbRevision).toBe(0);
      expect(useProjectStore.getState().lastSavedAt).toBeNull();
    }

    // Dirty the active geometry board and verify Unsaved Changes Guard opens
    const current = useDocumentStore.getState().document;
    useDocumentStore.setState({
      document: {
        ...current,
        objects: {
          ...current.objects,
          dirty_pt: {
            id: 'dirty_pt',
            name: 'Z',
            kind: 'free_point',
            parents: [],
            x: 1,
            y: 1,
            visible: true,
            auxiliary: false,
            locked: false,
            style: { ...DEFAULT_POINT_STYLE },
          },
        },
        constructionOrder: [...current.constructionOrder, 'dirty_pt'],
      },
    });
    useProjectStore.setState({ currentRevision: 1, saveStatus: 'unsaved' });

    const guarded = requestExampleLaunch('demo-v13-arc-sector-angles', { source: 'tutorial' });
    expect(guarded.status).toBe('guard_opened');
    expect(useUIStore.getState().pendingGuardAction).not.toBeNull();
  });
});
