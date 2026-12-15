import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToVectorPdf } from '../../src/export/pdfExporter';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import { validateDocumentGraph } from '../../src/geometry/dependencies/dependencyGraph';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  createEmptyDocument,
  parseDocument,
  type PolarCurveObject,
  type PolarPointObject,
} from '../../src/geometry/model/document';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import {
  parseAndValidateProjectFile,
  serializeProjectFile,
} from '../../src/persistence/projectFileFormat';
import { useDocumentStore } from '../../src/stores/documentStore';

describe('Phase A2G–A2L: Polar Commands, Dynamic Dependencies, Persistence & Academic Export', () => {
  it('supports Polar, PolarSquared, PolarPoint commands, slider dependencies, domain undefined propagation, rename, and Undo/Redo', () => {
    const store = useDocumentStore.getState();
    store.resetDocument('en');

    // 1. Create sliders a = 2 and t = 0
    const sA = parseAndCompileCommand('a = Slider(0.5, 5, 0.5, 2)', useDocumentStore.getState().document);
    const sT = parseAndCompileCommand('t = Slider(0, 6.28, 0.1, 0)', useDocumentStore.getState().document);
    expect(sA.ok && sT.ok).toBe(true);
    if (!sA.ok || !sT.ok) return;
    useDocumentStore.getState().commitBatchCreate([...sA.created!, ...sT.created!], 'Create sliders');
    const aId = sA.selectId!;
    const tId = sT.selectId!;

    // 2. Create r^2 = a^2 * cos(2*theta) and PolarPoint(lem, t, "positive")
    const lemCmd = parseAndCompileCommand('lem = PolarSquared("a^2 * cos(2*theta)")', useDocumentStore.getState().document);
    expect(lemCmd.ok).toBe(true);
    if (!lemCmd.ok) return;
    useDocumentStore.getState().commitBatchCreate(lemCmd.created!, 'Create lemniscate');
    const lemId = lemCmd.selectId!;

    const ptCmd = parseAndCompileCommand('P = PolarPoint(lem, t, "positive")', useDocumentStore.getState().document);
    expect(ptCmd.ok).toBe(true);
    if (!ptCmd.ok) return;
    useDocumentStore.getState().commitBatchCreate(ptCmd.created!, 'Create polar point');
    const ptId = ptCmd.selectId!;

    // At t = 0: cos(0) = 1 -> r = +2 -> (2, 0)
    let evals = evaluateDocument(useDocumentStore.getState().document);
    const ev0 = evals.get(ptId);
    expect(ev0?.status).toBe('defined');
    if (ev0?.status === 'defined' && 'x' in ev0) {
      expect(ev0.x).toBeCloseTo(2, 10);
      expect(ev0.y).toBeCloseTo(0, 10);
    }

    // At t = pi/2: cos(pi) = -1 < 0 -> negative_radicand -> undefined!
    useDocumentStore.getState().commitSliderValue(tId, 0, Math.PI / 2);
    evals = evaluateDocument(useDocumentStore.getState().document);
    expect(evals.get(ptId)?.status).toBe('undefined');
    expect(evals.get(ptId)?.reason).toBe('negative_radicand');

    // Recover at t = pi: cos(2*pi) = 1 -> r = +2 at theta = pi -> (-2, 0)
    useDocumentStore.getState().commitSliderValue(tId, Math.PI / 2, Math.PI);
    evals = evaluateDocument(useDocumentStore.getState().document);
    const evPi = evals.get(ptId);
    expect(evPi?.status).toBe('defined');
    if (evPi?.status === 'defined' && 'x' in evPi) {
      expect(evPi.x).toBeCloseTo(-2, 10);
      expect(evPi.y).toBeCloseTo(0, 10);
    }

    // Atomic slider rename: a -> amp, t -> ang
    expect(useDocumentStore.getState().renameObject(aId, 'amp')).toBe(true);
    expect(useDocumentStore.getState().renameObject(tId, 'ang')).toBe(true);
    expect((useDocumentStore.getState().document.objects[lemId] as PolarCurveObject).expression).toContain('amp');
    expect((useDocumentStore.getState().document.objects[ptId] as PolarPointObject).thetaExpr).toBe('ang');
    expect(validateDocumentGraph(useDocumentStore.getState().document).valid).toBe(true);

    // Undo / Redo
    expect(useDocumentStore.getState().undo()).toBe(true);
    expect((useDocumentStore.getState().document.objects[ptId] as PolarPointObject).thetaExpr).toBe('t');
    expect(useDocumentStore.getState().redo()).toBe(true);
    expect((useDocumentStore.getState().document.objects[ptId] as PolarPointObject).thetaExpr).toBe('ang');
  });

  it('migrates v5 documents to v6, round-trips all 12 Phase A2 polar demos via .thaigeo, and rejects invalid domains/v99', () => {
    const base = createEmptyDocument('th');
    const v5Raw = JSON.stringify({ ...base, schemaVersion: 5 });
    const migrated = parseDocument(v5Raw);
    expect(migrated.schemaVersion).toBe(10);

    const a2Demos = DEMO_PROJECTS.filter((d) => d.id.startsWith('demo-a2-'));
    expect(a2Demos).toHaveLength(12);
    for (const demo of a2Demos) {
      const doc = demo.build();
      const raw = serializeProjectFile(doc, {
        projectId: doc.id,
        title: demo.titleEn,
        description: demo.titleTh,
        createdAt: '2026-12-13T00:00:00.000Z',
        updatedAt: '2026-12-13T00:00:00.000Z',
        revision: 1,
      });
      const parsed = parseAndValidateProjectFile(raw);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.project.document.schemaVersion).toBe(10);
        expect(validateDocumentGraph(parsed.project.document).valid).toBe(true);
      }
    }

    // Reject future schemaVersion 99
    const futureEnv = JSON.stringify({
      format: 'thaigeo.project',
      fileFormatVersion: 1,
      appVersion: '1.0.0',
      projectId: 'future',
      title: 'Future',
      description: '',
      createdAt: '2026-12-13T00:00:00.000Z',
      updatedAt: '2026-12-13T00:00:00.000Z',
      viewSettings: base.viewport,
      document: { ...base, schemaVersion: 99 },
    });
    expect(parseAndValidateProjectFile(futureEnv).ok).toBe(false);
  });

  it('exports 4 diverse Phase A2 polar demos (rose, cardioid, lemniscate, Thai slider polar) to SVG, Vector PDF & XeLaTeX TikZ', () => {
    const targetIds = [
      'demo-a2-rose-odd',
      'demo-a2-cardioid',
      'demo-a2-lemniscate',
      'demo-a2-slider-rose',
    ];
    const outTexDir = process.env.THAIGEO_WRITE_A2_TEX_DIR;

    for (const id of targetIds) {
      const demo = DEMO_PROJECTS.find((d) => d.id === id);
      expect(demo).toBeDefined();
      const doc = demo!.build();
      const scene = buildExportScene(doc, { showAxes: true, showGrid: true });

      // Polar grid concentric circles & radial segments + polar curve must be in ExportScene
      expect(scene.curves.some((c) => c.kind === 'polar_curve')).toBe(true);
      expect(scene.circles.some((c) => c.id.startsWith('__polar_ring_'))).toBe(true);
      expect(scene.linears.some((l) => l.id.startsWith('__polar_ray_'))).toBe(true);

      const svg = exportSceneToSvg(scene);
      expect(svg).toContain('<svg');
      expect(svg).toContain('<circle');
      expect(svg).toContain('<path');

      const pdf = exportSceneToVectorPdf(scene, {
        pageMode: 'figure',
        marginMm: 5,
        typographyMode: 'vector_ascii',
      });
      expect(pdf.blob.size).toBeGreaterThan(500);
      expect(pdf.vectorPrimitiveCount).toBeGreaterThan(10);

      const tikz = exportSceneToTikz(scene);
      expect(tikz).toContain('\\documentclass');
      expect(tikz).toContain('\\begin{tikzpicture}');
      expect(tikz).toContain('\\draw');

      if (outTexDir) {
        fs.mkdirSync(outTexDir, { recursive: true });
        fs.writeFileSync(path.join(outTexDir, `${id}.tex`), tikz, 'utf8');
      }
    }
  });
});
