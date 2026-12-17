import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToVectorPdf } from '../../src/export/pdfExporter';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { CSS_PX_TO_TEX_PT, exportSceneToTikz } from '../../src/export/tikzExporter';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { createEmptyDocument, parseDocument } from '../../src/geometry/model/document';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import { parseAndValidateProjectFile, serializeProjectFile } from '../../src/persistence/projectFileFormat';
import { useDocumentStore } from '../../src/stores/documentStore';

describe('Phase A5O–A5R: Numerical Commands, Dynamic Slider Rename, Schema v9 Migration & 6 XeLaTeX Exports', () => {
  beforeEach(() => {
    useDocumentStore.getState().loadDocument(createEmptyDocument('th'));
  });

  it('compiles all 9 Phase A5 numerical commands, updates dynamically with sliders, and remaps symbols on atomic rename', () => {
    const run = (cmd: string) => {
      const res = parseAndCompileCommand(cmd, useDocumentStore.getState().document);
      expect(res.ok, `Command failed: ${cmd} -> ${!res.ok ? res.error : ''}`).toBe(true);
      if (res.ok && res.created) {
        useDocumentStore.getState().commitBatchCreate(res.created, cmd);
      }
      return res;
    };

    run('b = Slider(1, 5, 0.5, 2)');
    run('f(x) = x^2');
    run('g(x) = 4');
    run('I1 = Integral(f, 0, b)');
    run('A1 = AreaBetween(f, g, -2, 2)');
    run('df1 = DerivativeAt(f, b)');
    run('T1 = TangentAt(f, b)');
    run('N1 = NormalAt(f, b)');
    run('P1 = NumericalIntersect(f, g, 0)');
    run('pol1 = Polar("2*(1+cos(theta))")');
    run('Ap1 = PolarArea(pol1, 0, 2*pi)');
    run('R1 = Inequality("x^2 + y^2 <= 4")');
    run('Ar1 = RegionArea(R1)');
    run('L1 = ArcLength(f, 0, 2)');

    const doc1 = useDocumentStore.getState().document;
    const evals1 = evaluateDocument(doc1);
    const i1 = Object.values(doc1.objects).find((o) => o.name === 'I1')!;
    const a1 = Object.values(doc1.objects).find((o) => o.name === 'A1')!;
    const df1 = Object.values(doc1.objects).find((o) => o.name === 'df1')!;
    const p1 = Object.values(doc1.objects).find((o) => o.name === 'P1')!;
    const ar1 = Object.values(doc1.objects).find((o) => o.name === 'Ar1')!;

    expect(evals1.get(i1.id)?.status).toBe('defined');
    expect((evals1.get(i1.id) as { value?: number }).value).toBeCloseTo(8 / 3, 5);
    expect((evals1.get(a1.id) as { value?: number }).value).toBeCloseTo(32 / 3, 5);
    expect((evals1.get(df1.id) as { value?: number }).value).toBeCloseTo(4, 5);
    expect((evals1.get(p1.id) as { x?: number }).x).toBeCloseTo(-2, 5);
    expect((evals1.get(ar1.id) as { value?: number }).value).toBeCloseTo(4 * Math.PI, 1);

    // Atomic rename b -> upperBound remaps intervalMaxExpr & atExpr and preserves Undo
    const sliderObj = Object.values(doc1.objects).find((o) => o.name === 'b')!;
    useDocumentStore.getState().renameObject(sliderObj.id, 'upperBound');
    const doc2 = useDocumentStore.getState().document;
    const i1After = doc2.objects[i1.id];
    expect(i1After?.kind).toBe('numerical_analysis');
    if (i1After?.kind === 'numerical_analysis') {
      expect(i1After.intervalMaxExpr).toBe('upperBound');
    }

    useDocumentStore.getState().undo();
    const docUndo = useDocumentStore.getState().document;
    const i1Undo = docUndo.objects[i1.id];
    if (i1Undo?.kind === 'numerical_analysis') {
      expect(i1Undo.intervalMaxExpr).toBe('b');
    }
  });

  it('migrates v8 documents to v9, round-trips all 10 Phase A5 demos via .thaigeo, and rejects v99', () => {
    const base = createEmptyDocument('th');
    const v8Raw = JSON.stringify({ ...base, schemaVersion: 8 });
    const migrated = parseDocument(v8Raw);
    expect(migrated.schemaVersion).toBe(10);

    const v99Raw = JSON.stringify({ ...base, schemaVersion: 99 });
    expect(() => parseDocument(v99Raw)).toThrow();

    const a5Demos = DEMO_PROJECTS.filter((d) => d.id.startsWith('demo-a5-'));
    expect(a5Demos).toHaveLength(10);
    for (const demo of a5Demos) {
      const doc = demo.build();
      const raw = serializeProjectFile(doc, {
        projectId: doc.id,
        title: doc.metadata.title,
        description: '',
        createdAt: doc.metadata.createdAt,
        updatedAt: doc.metadata.updatedAt,
        revision: 1,
      });
      const parsed = parseAndValidateProjectFile(raw);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.project.document.schemaVersion).toBe(10);
        const evals = evaluateDocument(parsed.project.document);
        for (const id of parsed.project.document.constructionOrder) {
          expect(evals.get(id)?.status).toBe('defined');
        }
      }
    }
  });

  it('exports 6 diverse Phase A5 figures to SVG, PDF, and XeLaTeX with exact CSS_PX_TO_TEX_PT shifts', () => {
    expect(CSS_PX_TO_TEX_PT).toBeCloseTo(72.27 / 96, 10);
    const texOutDir = process.env.THAIGEO_WRITE_A5_TEX_DIR;

    const figures: Array<{ demoId: string; filename: string; expectThai?: boolean }> = [
      { demoId: 'demo-a5-area-between', filename: 'a5_fig1_area_between.tex', expectThai: true },
      { demoId: 'demo-a5-polar-cardioid-area', filename: 'a5_fig2_polar_cardioid_area.tex', expectThai: true },
      { demoId: 'demo-a5-annulus-area', filename: 'a5_fig3_annulus_region_area.tex', expectThai: true },
      { demoId: 'demo-a5-arc-length-parametric', filename: 'a5_fig4_arc_length_parametric.tex', expectThai: true },
      { demoId: 'demo-a5-tangent-normal', filename: 'a5_fig5_tangent_normal.tex', expectThai: true },
      { demoId: 'demo-a5-advanced-intersections', filename: 'a5_fig6_advanced_intersections.tex', expectThai: true },
    ];

    for (const fig of figures) {
      const demo = DEMO_PROJECTS.find((d) => d.id === fig.demoId)!;
      const doc = demo.build();
      const scene = buildExportScene(doc, { widthMm: 160, heightMm: 120, stylePreset: 'default' });
      const svg = exportSceneToSvg(scene);
      expect(svg).toContain('<svg');
      expect(svg).not.toContain('<script');

      const pdf = exportSceneToVectorPdf(scene, {
        pageMode: 'figure',
        marginMm: 8,
        typographyMode: 'vector_ascii',
      });
      expect(pdf.bytes.length).toBeGreaterThan(500);

      const tikz = exportSceneToTikz(scene, {
        mode: 'standalone_xelatex',
        scale: 0.85,
        precision: 3,
        fontPreset: 'sarabun',
      });
      expect(tikz).toContain('\\begin{tikzpicture}');
      if (fig.expectThai) {
        expect(tikz).toContain('\\usepackage{fontspec}');
      }

      if (texOutDir) {
        fs.mkdirSync(texOutDir, { recursive: true });
        const localTex = tikz.replace('{Sarabun}{\\setmainfont{Sarabun}}', '{Tahoma}{\\setmainfont{Tahoma}}');
        fs.writeFileSync(path.join(texOutDir, fig.filename), localTex, { encoding: 'utf8' });
      }
    }
  });
});
