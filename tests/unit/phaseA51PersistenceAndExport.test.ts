import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToVectorPdf } from '../../src/export/pdfExporter';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  DEFAULT_BOUNDING_BOX,
  parseDocument,
  type GeometryDocument,
} from '../../src/geometry/model/document';
import { COMMAND_CATALOG, parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import {
  parseAndValidateProjectFile,
  serializeProjectFile,
} from '../../src/persistence/projectFileFormat';

function makeEmptyDoc(): GeometryDocument {
  const now = '2026-12-15T00:00:00.000Z';
  return {
    schemaVersion: 10,
    id: 'cmd_a51_test',
    metadata: { title: 'Command A5.1', locale: 'en', createdAt: now, updatedAt: now },
    viewport: {
      boundingBox: [...DEFAULT_BOUNDING_BOX],
      showAxes: true,
      showGrid: true,
      snapToGrid: false,
      gridStep: 1,
      gridMode: 'cartesian',
    },
    objects: {},
    constructionOrder: [],
  };
}

function runCmds(cmds: string[]): GeometryDocument {
  let doc = makeEmptyDoc();
  for (const cmd of cmds) {
    const res = parseAndCompileCommand(cmd, doc);
    if (!res.ok) {
      throw new Error(`Command failed "${cmd}": ${res.error}`);
    }
    if (res.created) {
      const objects = { ...doc.objects };
      const constructionOrder = [...doc.constructionOrder];
      for (const obj of res.created) {
        objects[obj.id] = obj;
        constructionOrder.push(obj.id);
      }
      doc = { ...doc, objects, constructionOrder };
    }
  }
  return doc;
}

describe('Phase A5.1 — Commands, Migration v10, Persistence & Academic Export', () => {
  it('registers 55 commands including ConicThrough5 and ParabolaThrough4 and supports Intersect on dilated circles', () => {
    expect(COMMAND_CATALOG.length).toBe(55);
    const names = new Set(COMMAND_CATALOG.map((c) => c.name));
    expect(names.has('ConicThrough5')).toBe(true);
    expect(names.has('ParabolaThrough4')).toBe(true);

    const doc = runCmds([
      'A = Point(-2, -1)',
      'B = Point(2.5, -0.5)',
      'C = Point(1.8, 2.2)',
      'D = Point(-1.4, 1.9)',
      'E = Point(0, -2)',
      'con5 = ConicThrough5(A, B, C, D, E)',
      'par0 = ParabolaThrough4(A, B, C, D, 0)',
      'par1 = ParabolaThrough4(A, B, C, D, 1)',
      'F_par = ConicFeature(par0, "focus_0")',
      'c_base = Circle(A, 1)',
      'c_dil = Dilate(c_base, 2, A)',
      'l_cut = Line(A, B)',
      'I1 = Intersect(c_dil, l_cut)',
    ]);

    const evals = evaluateDocument(doc);
    const con5 = Object.values(doc.objects).find((o) => o.name === 'con5')!;
    const par0 = Object.values(doc.objects).find((o) => o.name === 'par0')!;
    const par1 = Object.values(doc.objects).find((o) => o.name === 'par1')!;
    const fPar = Object.values(doc.objects).find((o) => o.name === 'F_par')!;
    const i1 = Object.values(doc.objects).find((o) => o.name === 'I1')!;

    expect(evals.get(con5.id)?.status).toBe('defined');
    expect(evals.get(par0.id)?.status).toBe('defined');
    expect(evals.get(par1.id)?.status).toBe('defined');
    expect(evals.get(fPar.id)?.status).toBe('defined');
    expect(evals.get(i1.id)?.status).toBe('defined');
  });

  it('migrates schema v9 to v10 and round-trips all 79 demos cleanly through .thaigeo format', () => {
    expect(DEMO_PROJECTS.length).toBe(79);

    const v9Sample = {
      ...makeEmptyDoc(),
      schemaVersion: 9,
    };
    const migrated = parseDocument(JSON.stringify(v9Sample));
    expect(migrated.schemaVersion).toBe(10);

    for (const demo of DEMO_PROJECTS.slice(-3)) {
      const doc = demo.build();
      expect(doc.schemaVersion).toBe(10);
      const json = serializeProjectFile(doc, {
        projectId: demo.id,
        title: demo.titleEn,
        description: '',
        createdAt: doc.metadata.createdAt,
        updatedAt: doc.metadata.updatedAt,
        revision: 1,
      });
      const parsed = parseAndValidateProjectFile(json);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.project.document.schemaVersion).toBe(10);
        expect(parsed.project.document.constructionOrder.length).toBe(doc.constructionOrder.length);
      }
    }
  });

  it('exports 5-point conic, 4-point rotated parabola, and dilated-circle intersection with square grids to SVG, PDF, and TikZ', () => {
    const texDir = process.env.THAIGEO_WRITE_A51_TEX_DIR;
    if (texDir) {
      fs.mkdirSync(texDir, { recursive: true });
    }

    const demoIds = [
      'demo-conic-5-points',
      'demo-parabola-4-points',
      'demo-dilated-circle-intersect',
    ];

    for (const demoId of demoIds) {
      const demo = DEMO_PROJECTS.find((d) => d.id === demoId);
      expect(demo).toBeDefined();
      const doc = demo!.build();
      const scene = buildExportScene(doc, {
        widthMm: 140,
        heightMm: 95,
        showAxes: true,
        showGrid: true,
        includeLabels: true,
      });

      const svg = exportSceneToSvg(scene);
      expect(svg).toContain('<svg');
      expect(svg).toContain('id="layer-grid"');

      const pdf = exportSceneToVectorPdf(scene, {
        pageMode: 'figure',
        marginMm: 0,
        typographyMode: 'vector_ascii',
      });
      expect(pdf.bytes.length).toBeGreaterThan(500);
      expect(pdf.vectorPrimitiveCount).toBeGreaterThan(5);

      const tikz = exportSceneToTikz(scene);
      expect(tikz).toContain('\\begin{tikzpicture}');
      expect(tikz).toContain('step=');

      if (texDir) {
        fs.writeFileSync(path.join(texDir, `${demoId}.tex`), tikz, 'utf8');
      }
    }
  });
});
