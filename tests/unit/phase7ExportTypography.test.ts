import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { buildExportScene, DEFAULT_EXPORT_OPTIONS } from '../../src/export/exportScene';
import { analyzeSceneTypography, exportSceneToVectorPdf } from '../../src/export/pdfExporter';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import {
  DEFAULT_POINT_STYLE,
  createEmptyDocument,
  type TextAnnotationObject,
} from '../../src/geometry/model/document';

function getDemo(id: string) {
  const d = DEMO_PROJECTS.find((item) => item.id === id);
  if (!d) throw new Error(`Missing demo ${id}`);
  return d.build();
}

function buildThaiMathTypographyDoc() {
  const base = getDemo('demo-p6-pythagorean');
  const labels: Array<{
    id: string;
    name: string;
    x: number;
    y: number;
    text: string;
    contentType: 'plain' | 'latex' | 'mixed';
  }> = [
    {
      id: 'txt_thai_tones',
      name: 'T_thai',
      x: -5,
      y: 4.5,
      text: 'ทฤษฎีบทพีทาโกรัส: รูปสามเหลี่ยมมุมฉาก (พื้นที่ทั้งหมด)',
      contentType: 'plain',
    },
    {
      id: 'txt_latex_frac',
      name: 'T_frac',
      x: -5,
      y: 3.2,
      text: '\\frac{a^2 + b^2}{c^2} = 1, \\quad c = \\sqrt{a^2 + b^2}',
      contentType: 'latex',
    },
    {
      id: 'txt_mixed_greek',
      name: 'T_greek',
      x: -5,
      y: 2.0,
      text: 'มุม $\\angle ABC = 90^\\circ$, เวกเตอร์ $\\overrightarrow{AB}$, $\\alpha + \\beta = \\frac{\\pi}{2}$',
      contentType: 'mixed',
    },
  ];
  for (const lbl of labels) {
    const obj: TextAnnotationObject = {
      id: lbl.id,
      name: lbl.name,
      kind: 'text_annotation',
      parents: [],
      x: lbl.x,
      y: lbl.y,
      offsetX: 0,
      offsetY: 0,
      text: lbl.text,
      contentType: lbl.contentType,
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_POINT_STYLE, fontSize: 13 },
    };
    base.objects[obj.id] = obj;
    base.constructionOrder.push(obj.id);
  }
  return base;
}

describe('Subphase 7B: Thai & Mathematical Export Hardening (SVG, Vector/Hybrid PDF, TikZ/XeLaTeX)', () => {
  it('audits typography accurately and warns honestly when Thai/LaTeX labels are omitted in Pure Vector ASCII PDF', () => {
    const doc = buildThaiMathTypographyDoc();
    const scene = buildExportScene(doc, { ...DEFAULT_EXPORT_OPTIONS, boundsMode: 'content' });

    const audit = analyzeSceneTypography(scene);
    expect(audit.thaiLabels).toBeGreaterThanOrEqual(2);
    expect(audit.mathOrUnicodeLabels).toBeGreaterThanOrEqual(2);
    expect(audit.requiresHybridOrTikz).toBe(true);

    // Pure Vector ASCII PDF: zero raster images, explicit omittedNonAsciiLabelCount + warning
    const vecPdf = exportSceneToVectorPdf(scene, {
      pageMode: 'figure',
      marginMm: 0,
      typographyMode: 'vector_ascii',
    });
    const pdfStr = new TextDecoder('latin1').decode(vecPdf.bytes);
    expect(pdfStr.startsWith('%PDF-')).toBe(true);
    expect(pdfStr).not.toContain('/Subtype /Image');
    expect(vecPdf.mode).toBe('vector_ascii');
    expect(vecPdf.vectorPrimitiveCount).toBeGreaterThan(5);
    expect(vecPdf.omittedNonAsciiLabelCount).toBeGreaterThanOrEqual(2);
    expect(vecPdf.warnings.length).toBeGreaterThan(0);

    // Standalone SVG preserves NFC Thai text & readable Unicode math symbols
    const svg = exportSceneToSvg(scene);
    expect(svg).toContain('ทฤษฎีบทพีทาโกรัส');
    expect(svg).toContain('∠');
    expect(svg).toContain('√(');
    expect(svg).not.toContain('<script');
  });

  it('generates valid standalone XeLaTeX/TikZ documents for all 8 representative academic figures', () => {
    const suite: Array<{ filename: string; doc: ReturnType<typeof createEmptyDocument> }> = [
      { filename: '01_right_triangle_markers.tex', doc: getDemo('demo-p6-pythagorean') },
      { filename: '02_isosceles_equal_markers.tex', doc: getDemo('demo-p6-isosceles') },
      { filename: '03_parallel_markers.tex', doc: getDemo('demo-p6-parallel') },
      { filename: '04_euler_line.tex', doc: getDemo('demo-euler-line') },
      { filename: '05_nine_point_circle.tex', doc: getDemo('demo-nine-point-circle') },
      { filename: '06_quadratic_discontinuous.tex', doc: getDemo('demo-p4-discontinuities') },
      { filename: '07_conics_ellipse_hyperbola.tex', doc: getDemo('demo-p4-conics') },
      { filename: '08_thai_math_typography.tex', doc: buildThaiMathTypographyDoc() },
    ];

    const outDir = process.env.THAIGEO_WRITE_TEX_DIR;
    if (outDir) {
      mkdirSync(outDir, { recursive: true });
    }

    for (const item of suite) {
      const scene = buildExportScene(item.doc, {
        ...DEFAULT_EXPORT_OPTIONS,
        boundsMode: 'content',
        stylePreset: 'default',
      });
      const tex = exportSceneToTikz(scene, {
        mode: 'standalone_xelatex',
        precision: 3,
        fontPreset: 'sarabun',
      });
      expect(tex).toContain('\\documentclass');
      expect(tex).toContain('\\begin{tikzpicture}');
      expect(tex).toContain('\\end{tikzpicture}');
      expect(tex).not.toContain('\\write18');
      expect(tex).not.toContain('\\input{');

      if (outDir) {
        writeFileSync(join(outDir, item.filename), tex, 'utf8');
      }
    }
  });
});
