import { describe, expect, it } from 'vitest';
import {
  createEmptyDocument,
  DEFAULT_LINE_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_POLYGON_STYLE,
  type GeoObjectDefinition,
} from '../../src/geometry/model/document';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  formatDynamicValueLatex,
  getAvailableDynamicValueKinds,
  resolveLeaderLineGeometry,
  resolveObjectLabelColor,
  resolveObjectLabelContent,
} from '../../src/geometry/labels/labelEngine';
import { buildExportScene, DEFAULT_EXPORT_OPTIONS } from '../../src/export/exportScene';
import { exportSceneToSvgAsync } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import { exportSceneToVectorPdfAsync } from '../../src/export/pdfExporter';
import { renderLatexToMathSvg } from '../../src/export/mathSvgRenderer';

const REQUIRED_OWNER_FORMULAS: Array<{
  id: string;
  caption: string;
  mode: 'caption_latex' | 'caption_mixed';
  expectThai?: string;
}> = [
  { id: 'f1', caption: '$a_1$', mode: 'caption_latex' },
  { id: 'f2', caption: '$\\frac{D}{DD}$', mode: 'caption_latex' },
  { id: 'f3', caption: '$\\frac{x^2+1}{\\sqrt{x^2+y^2}}$', mode: 'caption_latex' },
  { id: 'f4', caption: '$\\frac{1+\\frac{a}{b}}{\\sqrt{1+x^2}}$', mode: 'caption_latex' },
  { id: 'f5', caption: '$\\alpha_{n+1}=\\frac{1}{n^2}$', mode: 'caption_latex' },
  { id: 'f6', caption: '$\\displaystyle\\int_0^1 x^2\\,dx=\\frac13$', mode: 'caption_latex' },
  { id: 'f7', caption: '$\\sum_{k=1}^{n} k=\\frac{n(n+1)}2$', mode: 'caption_latex' },
  { id: 'f8', caption: '$\\overrightarrow{AB}$', mode: 'caption_latex' },
  { id: 'f9', caption: 'พื้นที่ $A=\\pi r^2$', mode: 'caption_mixed', expectThai: 'พื้นที่' },
  { id: 'f10', caption: 'จุดศูนย์กลาง $O=(0,0)$', mode: 'caption_mixed', expectThai: 'จุดศูนย์กลาง' },
];

describe('Phase A6.2 — MathJax SVG Export Fidelity, Dynamic Labels, Color Inheritance & Leader Lines', () => {
  it('renders all 10 required owner formulas to self-contained MathJax SVG glyph paths with zero raw LaTeX or foreignObject', async () => {
    const doc = createEmptyDocument('th');
    const colors = ['#dc2626', '#2563eb', '#16a34a', '#9333ea', '#ea580c'];

    REQUIRED_OWNER_FORMULAS.forEach((item, idx) => {
      const col = colors[idx % colors.length]!;
      const x = -7 + (idx % 5) * 3.4;
      const y = idx < 5 ? 3.2 : -2.5;
      doc.objects[item.id] = {
        id: item.id,
        name: `P${idx + 1}`,
        kind: 'free_point',
        parents: [],
        visible: true,
        auxiliary: false,
        locked: false,
        x,
        y,
        style: {
          ...DEFAULT_POINT_STYLE,
          fillColor: col,
          strokeColor: col,
          labelVisible: true,
          labelMode: item.mode,
          labelCaption: item.caption,
          labelColorMode: 'inherit_object',
          labelPlacementMode: 'manual',
          labelOffsetX: 36,
          labelOffsetY: 28,
          labelLeaderMode: 'auto',
          labelLeaderStyle: 'dashed',
        },
      };
      doc.constructionOrder.push(item.id);
    });

    const scene = buildExportScene(doc, { ...DEFAULT_EXPORT_OPTIONS, stylePreset: 'default' });
    expect(scene.leaders.length).toBe(10);

    const svg = await exportSceneToSvgAsync(scene);

    // Must contain genuine vector glyph paths, zero foreignObject, zero scripts, zero raw LaTeX commands
    expect(svg).toContain('<g id="layer-leaders"');
    expect(svg).toContain('class="tg-math-label"');
    expect(svg).toContain('<path ');
    expect(svg).not.toContain('<foreignObject');
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('\\frac');
    expect(svg).not.toContain('\\sqrt');
    expect(svg).not.toContain('\\int_0^1');
    expect(svg).not.toContain('\\sum_{k=1}');
    expect(svg).not.toContain('\\alpha_{n+1}');
    expect(svg).not.toContain('\\overrightarrow');
    expect(svg).not.toContain('\\displaystyle');

    // Mixed Thai text must be preserved alongside vector math glyphs
    expect(svg).toContain('พื้นที่');
    expect(svg).toContain('จุดศูนย์กลาง');

    // Inherited object colors must appear on labels and leader lines
    expect(svg).toContain('fill="#dc2626"');
    expect(svg).toContain('stroke="#dc2626"');

    // TikZ must emit chained Thai font fallback cascade + leader lines + editable raw LaTeX
    const tikz = exportSceneToTikz(scene, { mode: 'standalone_xelatex', fontPreset: 'sarabun' });
    expect(tikz).toContain('\\usepackage{fontspec}');
    expect(tikz).toContain('\\XeTeXlinebreaklocale "th"');
    expect(tikz).toContain('\\IfFontExistsTF{Leelawadee UI}');
    expect(tikz).toContain('\\frac{1+\\frac{a}{b}}{\\sqrt{1+x^2}}');
    expect(tikz).toContain('พื้นที่ $A=\\pi r^2$');
    expect(tikz).toContain('จุดศูนย์กลาง $O=(0,0)$');
    expect(tikz).toContain('dashed, line cap=round');

    // Pure Vector ASCII PDF must honestly report omitted Thai/LaTeX labels (never silently lie)
    const vecPdf = await exportSceneToVectorPdfAsync(scene, {
      pageMode: 'figure',
      marginMm: 0,
      typographyMode: 'vector_ascii',
    });
    expect(vecPdf.omittedNonAsciiLabelCount).toBe(10);
    expect(vecPdf.warnings.length).toBeGreaterThan(0);
  });

  it('rejects forbidden LaTeX commands inside the MathJax SVG renderer', () => {
    const bad = renderLatexToMathSvg('\\write18{calc}');
    expect(bad.ok).toBe(false);
    const badHtml = renderLatexToMathSvg('<script>alert(1)</script>');
    expect(badHtml.ok).toBe(false);
  });

  it('verifies dynamic mathematical label values, precision, undefined handling and object-specific capabilities', () => {
    const doc = createEmptyDocument('en');

    const pO: GeoObjectDefinition = {
      id: 'p_o',
      name: 'O',
      kind: 'free_point',
      parents: [],
      visible: true,
      auxiliary: false,
      locked: false,
      x: 0,
      y: 0,
      style: { ...DEFAULT_POINT_STYLE },
    };
    const pA: GeoObjectDefinition = {
      id: 'p_a',
      name: 'A',
      kind: 'free_point',
      parents: [],
      visible: true,
      auxiliary: false,
      locked: false,
      x: 3,
      y: 0,
      style: {
        ...DEFAULT_POINT_STYLE,
        fillColor: '#dc2626',
        labelColorMode: 'inherit_object',
        labelValueDisplayMode: 'label_and_value',
        labelValueKind: 'coords_cartesian',
        labelValuePrecision: 2,
      },
    };
    const pB: GeoObjectDefinition = {
      id: 'p_b',
      name: 'B',
      kind: 'free_point',
      parents: [],
      visible: true,
      auxiliary: false,
      locked: false,
      x: 3,
      y: 4,
      style: {
        ...DEFAULT_POINT_STYLE,
        labelValueDisplayMode: 'value_only',
        labelValueKind: 'coords_polar',
        labelValuePrecision: 2,
      },
    };
    const segOB: GeoObjectDefinition = {
      id: 'seg_ob',
      name: 'OB',
      kind: 'segment_two_points',
      parents: ['p_o', 'p_b'],
      p1: 'p_o',
      p2: 'p_b',
      visible: true,
      auxiliary: false,
      locked: false,
      style: {
        ...DEFAULT_LINE_STYLE,
        labelValueDisplayMode: 'label_and_value',
        labelValueKind: 'length',
        labelValuePrecision: 2,
      },
    };
    const lineVert: GeoObjectDefinition = {
      id: 'line_ab',
      name: 'l',
      kind: 'line_two_points',
      parents: ['p_a', 'p_b'],
      p1: 'p_a',
      p2: 'p_b',
      visible: true,
      auxiliary: false,
      locked: false,
      style: {
        ...DEFAULT_LINE_STYLE,
        labelValueDisplayMode: 'value_only',
        labelValueKind: 'slope',
      },
    };
    const rayOA: GeoObjectDefinition = {
      id: 'ray_oa',
      name: 'r1',
      kind: 'ray_two_points',
      parents: ['p_o', 'p_a'],
      origin: 'p_o',
      through: 'p_a',
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_LINE_STYLE },
    };
    const vecOB: GeoObjectDefinition = {
      id: 'vec_ob',
      name: 'v',
      kind: 'vector_two_points',
      parents: ['p_o', 'p_b'],
      from: 'p_o',
      to: 'p_b',
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_LINE_STYLE, labelValueKind: 'magnitude' },
    };
    const triOAB: GeoObjectDefinition = {
      id: 'tri_oab',
      name: 'T',
      kind: 'triangle',
      parents: ['p_o', 'p_a', 'p_b'],
      vertices: ['p_o', 'p_a', 'p_b'],
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_POLYGON_STYLE, labelValueKind: 'area', labelValuePrecision: 2 },
    };
    const cirO: GeoObjectDefinition = {
      id: 'cir_o',
      name: 'c',
      kind: 'circle_center_point',
      parents: ['p_o', 'p_a'],
      center: 'p_o',
      through: 'p_a',
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_LINE_STYLE, labelValueKind: 'area', labelValuePrecision: 2 },
    };

    for (const obj of [pO, pA, pB, segOB, lineVert, rayOA, vecOB, triOAB, cirO]) {
      doc.objects[obj.id] = obj;
      doc.constructionOrder.push(obj.id);
    }

    const evals = evaluateDocument(doc);

    // 1. Point Cartesian & Polar
    const lblA = resolveObjectLabelContent(pA, evals.get('p_a'));
    expect(lblA.text).toBe('A = (3.00,\\, 0.00)');
    expect(lblA.contentType).toBe('latex');

    const lblB = resolveObjectLabelContent(pB, evals.get('p_b'));
    expect(lblB.text).toBe('(5.00,\\, 53.13^\\circ)');

    // 2. Segment length (3-4-5 right triangle -> 5.00)
    const lblSeg = resolveObjectLabelContent(segOB, evals.get('seg_ob'));
    expect(lblSeg.text).toBe('OB = 5.00');

    // 3. Infinite line & ray must NEVER expose finite length; vertical line slope -> undefined (never 0!)
    expect(getAvailableDynamicValueKinds(lineVert, evals.get('line_ab'))).not.toContain('length');
    expect(getAvailableDynamicValueKinds(rayOA, evals.get('ray_oa'))).not.toContain('length');
    const vertSlope = formatDynamicValueLatex(lineVert, evals.get('line_ab'));
    expect(vertSlope.defined).toBe(false);
    expect(vertSlope.latex).toBe('\\text{undefined}');

    // 4. Vector magnitude = 5.00
    expect(formatDynamicValueLatex(vecOB, evals.get('vec_ob')).latex).toBe('5.00');

    // 5. Triangle 3-4-5 area = 6.00 & perimeter = 12.00
    expect(formatDynamicValueLatex(triOAB, evals.get('tri_oab')).latex).toBe('6.00');
    const triPerim = formatDynamicValueLatex(
      { ...triOAB, style: { ...triOAB.style, labelValueKind: 'perimeter' } },
      evals.get('tri_oab')
    );
    expect(triPerim.latex).toBe('12.00');

    // 6. Circle r=3 area = 9*pi ≈ 28.27, circumference = 6*pi ≈ 18.85
    expect(formatDynamicValueLatex(cirO, evals.get('cir_o')).latex).toBe((9 * Math.PI).toFixed(2));
    const cirCirc = formatDynamicValueLatex(
      { ...cirO, style: { ...cirO.style, labelValueKind: 'circumference' } },
      evals.get('cir_o')
    );
    expect(cirCirc.latex).toBe((6 * Math.PI).toFixed(2));

    // 7. Object-color inheritance updates dynamically & never overwrites custom color
    expect(resolveObjectLabelColor(pA)).toBe('#dc2626');
    const pAGreen: GeoObjectDefinition = {
      ...pA,
      style: { ...pA.style, fillColor: '#16a34a' },
    };
    expect(resolveObjectLabelColor(pAGreen)).toBe('#16a34a');
    const pACustom: GeoObjectDefinition = {
      ...pAGreen,
      style: { ...pAGreen.style, labelColorMode: 'custom', labelColor: '#9333ea' },
    };
    expect(resolveObjectLabelColor(pACustom)).toBe('#9333ea');

    // 8. Leader line geometry: auto hides near anchor (<28px), shows & clips cleanly to label box edge when far
    const nearLeader = resolveLeaderLineGeometry({
      def: { ...pA, style: { ...pA.style, labelLeaderMode: 'auto' } },
      anchorX: 100,
      anchorY: 100,
      labelBox: { left: 108, top: 92, width: 30, height: 18 },
      labelColor: '#dc2626',
    });
    expect(nearLeader).toBeNull();

    const farLeader = resolveLeaderLineGeometry({
      def: { ...pA, style: { ...pA.style, labelLeaderMode: 'auto', labelLeaderStyle: 'dashed' } },
      anchorX: 100,
      anchorY: 100,
      labelBox: { left: 180, top: 40, width: 60, height: 24 },
      labelColor: '#dc2626',
    });
    expect(farLeader).not.toBeNull();
    // Endpoint must stop at or before the label box padded boundary (left - 3 = 177), never inside the text!
    expect(farLeader!.x2).toBeLessThanOrEqual(177.5);
    expect(farLeader!.style).toBe('dashed');
  });
});
