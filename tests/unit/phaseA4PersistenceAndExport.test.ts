import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToVectorPdf } from '../../src/export/pdfExporter';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { createEmptyDocument, parseDocument } from '../../src/geometry/model/document';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import { parseAndValidateProjectFile, serializeProjectFile } from '../../src/persistence/projectFileFormat';
import { useDocumentStore } from '../../src/stores/documentStore';

describe('Phase A4.4: Commands, Dynamic Slider Rename, Migrations, Persistence & Academic Export', () => {
  beforeEach(() => {
    useDocumentStore.getState().loadDocument(createEmptyDocument('th'));
  });

  it('compiles Inequality and Region commands, updates dynamically with sliders, and remaps symbols on atomic rename', () => {
    const store = useDocumentStore.getState();

    // Create slider r = 2
    const slRes = parseAndCompileCommand('r = Slider(0.5, 5, 0.5, 2)', store.document);
    expect(slRes.ok).toBe(true);
    if (slRes.ok && slRes.created) {
      store.commitBatchCreate(slRes.created, 'Create slider r');
    }

    // Create Inequality("x^2 + y^2 <= r^2")
    const ineqRes = parseAndCompileCommand('Inequality("x^2 + y^2 <= r^2")', useDocumentStore.getState().document);
    expect(ineqRes.ok).toBe(true);
    if (ineqRes.ok && ineqRes.created) {
      store.commitBatchCreate(ineqRes.created, 'Create disk inequality');
    }

    // Create Region("union", "(x+2)^2+y^2 <= 1", "(x-2)^2+y^2 <= 1")
    const unionRes = parseAndCompileCommand(
      'Region("union", "(x+2)^2+y^2 <= 1", "(x-2)^2+y^2 <= 1")',
      useDocumentStore.getState().document
    );
    expect(unionRes.ok).toBe(true);
    if (unionRes.ok && unionRes.created) {
      store.commitBatchCreate(unionRes.created, 'Create union region');
    }

    const doc1 = useDocumentStore.getState().document;
    const sliderObj = Object.values(doc1.objects).find((o) => o.kind === 'numeric_slider')!;
    const regObj = Object.values(doc1.objects).find(
      (o) => o.kind === 'inequality_region' && o.combineMode === 'intersection'
    )!;
    expect(regObj.parents).toContain(sliderObj.id);

    // Atomic rename r -> rad must remap constraints in inequality_region!
    useDocumentStore.getState().renameObject(sliderObj.id, 'rad');
    const doc2 = useDocumentStore.getState().document;
    const updatedReg = doc2.objects[regObj.id];
    expect(updatedReg?.kind).toBe('inequality_region');
    if (updatedReg?.kind === 'inequality_region') {
      expect(updatedReg.constraints[0]).toContain('rad^2');
    }

    // Undo restores 'r'
    useDocumentStore.getState().undo();
    const docUndo = useDocumentStore.getState().document;
    const restoredReg = docUndo.objects[regObj.id];
    if (restoredReg?.kind === 'inequality_region') {
      expect(restoredReg.constraints[0]).toContain('r^2');
    }
  });

  it('migrates v7 documents to v8, round-trips all 14 Phase A4 demos via .thaigeo, and rejects v99 or unsafe LaTeX captions', () => {
    const base = createEmptyDocument('th');
    const v7Raw = JSON.stringify({ ...base, schemaVersion: 7 });
    const migrated = parseDocument(v7Raw);
    expect(migrated.schemaVersion).toBe(10);

    // Reject future v99
    const v99Raw = JSON.stringify({ ...base, schemaVersion: 99 });
    expect(() => parseDocument(v99Raw)).toThrow();

    // Round-trip all 14 Phase A4 demos
    const a4Demos = DEMO_PROJECTS.filter((d) => d.id.startsWith('demo-a4-'));
    expect(a4Demos).toHaveLength(14);
    for (const demo of a4Demos) {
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

    // Reject unsafe LaTeX caption on import
    const pubDemo = DEMO_PROJECTS.find((d) => d.id === 'demo-a4-publication-latex-labels')!.build();
    const tampered = structuredClone(pubDemo);
    tampered.objects.p_a1!.style.labelCaption = '\\write18{rm -rf /}';
    const badRaw = serializeProjectFile(tampered, {
      projectId: tampered.id,
      title: tampered.metadata.title,
      description: '',
      createdAt: tampered.metadata.createdAt,
      updatedAt: tampered.metadata.updatedAt,
      revision: 1,
    });
    const badParsed = parseAndValidateProjectFile(badRaw);
    expect(badParsed.ok).toBe(false);
  });

  it('exports vector regions, hatches, and manually positioned LaTeX labels to SVG, PDF, and 6 diverse XeLaTeX TikZ figures', () => {
    const texOutDir = process.env.THAIGEO_WRITE_A4_TEX_DIR;
    const figureDemos: Array<{ demoId: string; filename: string; expectThai?: boolean }> = [
      { demoId: 'demo-a4-annulus', filename: 'a4_fig1_annulus_hatch.tex', expectThai: true },
      { demoId: 'demo-a4-crosshatch-mixed-boundary', filename: 'a4_fig2_mixed_boundary_crosshatch.tex' },
      { demoId: 'demo-a4-union-disconnected', filename: 'a4_fig3_disconnected_union.tex' },
      { demoId: 'demo-a4-feasible-lp', filename: 'a4_fig4_lp_feasible_grid.tex', expectThai: true },
      { demoId: 'demo-a4-parabola-line', filename: 'a4_fig5_parabola_chained.tex' },
      { demoId: 'demo-a4-publication-latex-labels', filename: 'a4_fig6_publication_latex_labels.tex', expectThai: true },
    ];

    for (const fig of figureDemos) {
      const demo = DEMO_PROJECTS.find((d) => d.id === fig.demoId)!;
      const doc = demo.build();
      const scene = buildExportScene(doc, { widthMm: 160, heightMm: 120, stylePreset: 'default' });
      expect(scene.regions.length).toBeGreaterThan(0);

      const svg = exportSceneToSvg(scene);
      expect(svg).toContain('layer-regions');
      expect(svg).not.toContain('<script');

      const pdf = exportSceneToVectorPdf(scene, {
        pageMode: 'figure',
        marginMm: 8,
        typographyMode: 'vector_ascii',
      });
      expect(pdf.bytes.length).toBeGreaterThan(500);
      expect(pdf.vectorPrimitiveCount).toBeGreaterThan(0);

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
      if (fig.demoId === 'demo-a4-publication-latex-labels') {
        expect(tikz).toContain('$a_1$');
        expect(tikz).toContain('f(x)=x^2+3x+5');
        expect(tikz).toContain('\\frac{ax+b}{\\sin x}');
        expect(tikz).toContain('shift={(');
      }

      if (texOutDir) {
        fs.mkdirSync(texOutDir, { recursive: true });
        // Use Tahoma fallback on Windows MiKTeX while keeping Sarabun as primary in exported source
        const localTex = tikz.replace('{Sarabun}{\\setmainfont{Sarabun}}', '{Tahoma}{\\setmainfont{Tahoma}}');
        fs.writeFileSync(path.join(texOutDir, fig.filename), localTex, { encoding: 'utf8' });
      }
    }
  });
});
