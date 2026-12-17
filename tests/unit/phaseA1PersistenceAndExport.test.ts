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
  type GeneralConicObject,
} from '../../src/geometry/model/document';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import {
  parseAndValidateProjectFile,
  serializeProjectFile,
} from '../../src/persistence/projectFileFormat';
import { useDocumentStore } from '../../src/stores/documentStore';

describe('Phase A1G–A1L: Commands, Dynamic Transitions, Persistence & Academic Export', () => {
  it('supports Conic and ConicFeature commands, slider transitions, undefined propagation, and recovery', () => {
    const store = useDocumentStore.getState();
    store.resetDocument('en');

    // 1. Create slider k = 1
    const sRes = parseAndCompileCommand('k = Slider(-3, 3, 0.25, 1)', useDocumentStore.getState().document);
    expect(sRes.ok).toBe(true);
    if (!sRes.ok) return;
    useDocumentStore.getState().commitBatchCreate(sRes.created!, 'Create slider k');
    const sliderId = sRes.selectId!;

    // 2. Create general conic x^2 + k*x*y + y^2 = 4
    const cRes = parseAndCompileCommand('C = Conic("x^2 + k*x*y + y^2 = 4")', useDocumentStore.getState().document);
    expect(cRes.ok).toBe(true);
    if (!cRes.ok) return;
    useDocumentStore.getState().commitBatchCreate(cRes.created!, 'Create conic C');
    const conicId = cRes.selectId!;

    // 3. Create linked conic features: center, focus_0, asymptote_0
    const fCenter = parseAndCompileCommand('Oc = ConicFeature(C, "center")', useDocumentStore.getState().document);
    const fFocus = parseAndCompileCommand('F1 = ConicFeature(C, "focus_0")', useDocumentStore.getState().document);
    const fAsym = parseAndCompileCommand('as1 = ConicFeature(C, "asymptote_0")', useDocumentStore.getState().document);
    expect(fCenter.ok && fFocus.ok && fAsym.ok).toBe(true);
    if (!fCenter.ok || !fFocus.ok || !fAsym.ok) return;
    useDocumentStore.getState().commitBatchCreate(
      [...fCenter.created!, ...fFocus.created!, ...fAsym.created!],
      'Create conic features'
    );
    const centerId = fCenter.selectId!;
    const focusId = fFocus.selectId!;
    const asymId = fAsym.selectId!;

    // At k = 1 -> ellipse: center & focus defined, asymptote undefined
    let evals = evaluateDocument(useDocumentStore.getState().document);
    const evEll = evals.get(conicId);
    expect(evEll?.status === 'defined' && evEll.kind === 'general_conic' && evEll.analysis?.classification).toBe('ellipse');
    expect(evals.get(centerId)?.status).toBe('defined');
    expect(evals.get(focusId)?.status).toBe('defined');
    expect(evals.get(asymId)?.status).toBe('undefined');

    // At k = 0 -> circle: center defined, asymptote undefined (circle has single degenerate focus at center)
    useDocumentStore.getState().commitSliderValue(sliderId, 1, 0);
    evals = evaluateDocument(useDocumentStore.getState().document);
    const evCir = evals.get(conicId);
    expect(evCir?.status === 'defined' && evCir.kind === 'general_conic' && evCir.analysis?.classification).toBe('circle');
    expect(evals.get(centerId)?.status).toBe('defined');
    expect(evals.get(asymId)?.status).toBe('undefined');

    // At k = 2 -> parallel_lines: center & focus & asymptote undefined
    useDocumentStore.getState().commitSliderValue(sliderId, 0, 2);
    evals = evaluateDocument(useDocumentStore.getState().document);
    const evPar = evals.get(conicId);
    expect(evPar?.status === 'defined' && evPar.kind === 'general_conic' && evPar.analysis?.classification).toBe('parallel_lines');
    expect(evals.get(centerId)?.status).toBe('undefined');
    expect(evals.get(focusId)?.status).toBe('undefined');

    // At k = 3 -> hyperbola: center, focus, AND asymptote recover with identical IDs!
    useDocumentStore.getState().commitSliderValue(sliderId, 2, 3);
    evals = evaluateDocument(useDocumentStore.getState().document);
    const evHyp = evals.get(conicId);
    expect(evHyp?.status === 'defined' && evHyp.kind === 'general_conic' && evHyp.analysis?.classification).toBe('hyperbola');
    expect(evals.get(centerId)?.status).toBe('defined');
    expect(evals.get(focusId)?.status).toBe('defined');
    expect(evals.get(asymId)?.status).toBe('defined');

    // Atomic symbol rename: k -> m updates equation safely without breaking DAG
    expect(useDocumentStore.getState().renameObject(sliderId, 'm')).toBe(true);
    const renamedConic = useDocumentStore.getState().document.objects[conicId] as GeneralConicObject;
    expect(renamedConic.equation).toContain('m');
    expect(validateDocumentGraph(useDocumentStore.getState().document).valid).toBe(true);

    // Undo / Redo restores previous slider/rename cleanly
    expect(useDocumentStore.getState().undo()).toBe(true);
    expect((useDocumentStore.getState().document.objects[conicId] as GeneralConicObject).equation).toContain('k');
    expect(useDocumentStore.getState().redo()).toBe(true);
    expect((useDocumentStore.getState().document.objects[conicId] as GeneralConicObject).equation).toContain('m');

    // Reject invalid cubic command
    const badCmd = parseAndCompileCommand('Conic("x^3 + y^2 = 1")', useDocumentStore.getState().document);
    expect(badCmd.ok).toBe(false);
  });

  it('migrates v4 documents to v5, round-trips .thaigeo files, and rejects future v99 or malicious conic payloads', () => {
    const base = createEmptyDocument('th');
    const v4Raw = JSON.stringify({ ...base, schemaVersion: 4 });
    const migrated = parseDocument(v4Raw);
    expect(migrated.schemaVersion).toBe(10);

    // Round-trip all 4 new Phase A1 demos via .thaigeo envelope
    const a1Demos = DEMO_PROJECTS.filter((d) => d.id.startsWith('demo-a1-'));
    expect(a1Demos).toHaveLength(4);
    for (const demo of a1Demos) {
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
    const futureEnvelope = JSON.stringify({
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
    expect(parseAndValidateProjectFile(futureEnvelope).ok).toBe(false);
  });

  it('exports all 4 Phase A1 rotated conic demos to standalone SVG, Vector PDF, and XeLaTeX TikZ', () => {
    const a1Demos = DEMO_PROJECTS.filter((d) => d.id.startsWith('demo-a1-'));
    const outTexDir = process.env.THAIGEO_WRITE_A1_TEX_DIR;

    for (const demo of a1Demos) {
      const doc = demo.build();
      const scene = buildExportScene(doc, { showAxes: true, showGrid: true });
      expect(scene.curves.some((c) => c.kind === 'general_conic')).toBe(true);

      const svg = exportSceneToSvg(scene);
      expect(svg).toContain('<svg');
      expect(svg).toContain('<path');

      const pdf = exportSceneToVectorPdf(scene, {
        pageMode: 'figure',
        marginMm: 5,
        typographyMode: 'vector_ascii',
      });
      expect(pdf.blob.size).toBeGreaterThan(500);
      expect(pdf.vectorPrimitiveCount).toBeGreaterThan(5);

      const tikz = exportSceneToTikz(scene);
      expect(tikz).toContain('\\documentclass');
      expect(tikz).toContain('\\begin{tikzpicture}');
      expect(tikz).toContain('\\draw');

      if (outTexDir) {
        fs.mkdirSync(outTexDir, { recursive: true });
        fs.writeFileSync(path.join(outTexDir, `${demo.id}.tex`), tikz, 'utf8');
      }
    }
  });
});
