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
  type ImplicitCurveObject,
} from '../../src/geometry/model/document';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import {
  parseAndValidateProjectFile,
  serializeProjectFile,
} from '../../src/persistence/projectFileFormat';
import { useDocumentStore } from '../../src/stores/documentStore';

describe('Phase A3K–A3S: Implicit Commands, Slider Topology, Persistence, Migrations & Academic Export', () => {
  it('supports Implicit command, slider-driven Cassini topology transitions, atomic rename, Undo/Redo, and rejects inequalities', () => {
    const store = useDocumentStore.getState();
    store.resetDocument('en');

    const sA = parseAndCompileCommand('a = Slider(1, 3, 0.25, 2)', useDocumentStore.getState().document);
    const sB = parseAndCompileCommand('b = Slider(1, 3, 0.1, 1.6)', useDocumentStore.getState().document);
    expect(sA.ok && sB.ok).toBe(true);
    if (!sA.ok || !sB.ok) return;
    useDocumentStore.getState().commitBatchCreate([...sA.created!, ...sB.created!], 'Create sliders');
    const bId = sB.selectId!;

    const impCmd = parseAndCompileCommand(
      'cas = Implicit("(x^2 + y^2 + a^2)^2 - 4*a^2*x^2 = b^4", "high")',
      useDocumentStore.getState().document
    );
    expect(impCmd.ok).toBe(true);
    if (!impCmd.ok) return;
    useDocumentStore.getState().commitBatchCreate(impCmd.created!, 'Create Cassini oval');
    const casId = impCmd.selectId!;

    // b = 1.6 < a = 2 -> 2 disconnected closed loops
    let evals = evaluateDocument(useDocumentStore.getState().document);
    const ev2 = evals.get(casId);
    expect(ev2?.status === 'defined' && ev2.kind === 'implicit_curve' && ev2.stats?.closedLoopCount).toBe(2);

    // Move slider b -> 2.5 > a = 2 -> merges into 1 closed loop with same stable ID
    useDocumentStore.getState().commitSliderValue(bId, 1.6, 2.5);
    evals = evaluateDocument(useDocumentStore.getState().document);
    const ev1 = evals.get(casId);
    expect(ev1?.status === 'defined' && ev1.kind === 'implicit_curve' && ev1.stats?.closedLoopCount).toBe(1);

    // Atomic slider rename: b -> beta
    expect(useDocumentStore.getState().renameObject(bId, 'beta')).toBe(true);
    expect((useDocumentStore.getState().document.objects[casId] as ImplicitCurveObject).equation).toContain('beta');
    expect(validateDocumentGraph(useDocumentStore.getState().document).valid).toBe(true);

    // Undo / Redo
    expect(useDocumentStore.getState().undo()).toBe(true);
    expect((useDocumentStore.getState().document.objects[casId] as ImplicitCurveObject).equation).toContain('b^4');
    expect(useDocumentStore.getState().redo()).toBe(true);
    expect((useDocumentStore.getState().document.objects[casId] as ImplicitCurveObject).equation).toContain('beta');

    // Reject inequalities cleanly
    const ineqCmd = parseAndCompileCommand('Implicit("x^2 + y^2 <= 4")', useDocumentStore.getState().document);
    expect(ineqCmd.ok).toBe(false);
  });

  it('migrates v6 documents to v7, round-trips all 12 Phase A3 demos via .thaigeo, and rejects v99 or inequality imports', () => {
    const base = createEmptyDocument('th');
    const v6Raw = JSON.stringify({ ...base, schemaVersion: 6 });
    const migrated = parseDocument(v6Raw);
    expect(migrated.schemaVersion).toBe(10);

    const a3Demos = DEMO_PROJECTS.filter((d) => d.id.startsWith('demo-a3-'));
    expect(a3Demos).toHaveLength(12);
    for (const demo of a3Demos) {
      const doc = demo.build();
      const raw = serializeProjectFile(doc, {
        projectId: doc.id,
        title: demo.titleEn,
        description: demo.titleTh,
        createdAt: '2026-12-14T00:00:00.000Z',
        updatedAt: '2026-12-14T00:00:00.000Z',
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
      createdAt: '2026-12-14T00:00:00.000Z',
      updatedAt: '2026-12-14T00:00:00.000Z',
      viewSettings: base.viewport,
      document: { ...base, schemaVersion: 99 },
    });
    expect(parseAndValidateProjectFile(futureEnv).ok).toBe(false);
  });

  it('exports 4 diverse Phase A3 implicit demos (Folium, Cassini, Cusp, Disconnected Elliptic) to SVG, Vector PDF & XeLaTeX TikZ', () => {
    const targetIds = [
      'demo-a3-folium',
      'demo-a3-cassini',
      'demo-a3-cusp',
      'demo-a3-disconnected',
    ];
    const outTexDir = process.env.THAIGEO_WRITE_A3_TEX_DIR;

    for (const id of targetIds) {
      const demo = DEMO_PROJECTS.find((d) => d.id === id);
      expect(demo).toBeDefined();
      const doc = demo!.build();
      const scene = buildExportScene(doc, { showAxes: true, showGrid: true });
      expect(scene.curves.some((c) => c.kind === 'implicit_curve')).toBe(true);

      const svg = exportSceneToSvg(scene);
      expect(svg).toContain('<svg');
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
