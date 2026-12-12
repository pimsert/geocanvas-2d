import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToVectorPdf } from '../../src/export/pdfExporter';
import {
  computePngDimensions,
  exportSceneToPng,
  injectPngPhysChunk,
  readPngMetadata,
} from '../../src/export/pngExporter';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import {
  exportSceneToTikz,
  translateFunctionExprToPgfPlots,
} from '../../src/export/tikzExporter';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  renderAnnotationToSafeHtml,
  renderSafeLatexHtml,
  validateLatexInput,
} from '../../src/mathematics/latexSafety';
import {
  parseAndValidateProjectFile,
  serializeProjectFile,
} from '../../src/persistence/projectFileFormat';

// Minimal valid 1x1 PNG binary (8-byte sig + 25-byte IHDR + IDAT + IEND) for pure pHYs chunk tests
const MINIMAL_1X1_PNG = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, // PNG signature
  0, 0, 0, 13, 73, 72, 68, 82, // IHDR length & type
  0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, // 1x1 RGBA
  31, 21, 196, 137, // IHDR CRC
  0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130, // IEND
]);

describe('Subphases 6B, 6C, 6F, 6G, 6H & 6I: Academic Typography, Markers, ExportScene, SVG, PNG, Vector PDF & TikZ', () => {
  it('6B & I4: renders safe KaTeX & mixed Thai/LaTeX labels and rejects malicious TeX/HTML payloads', () => {
    const validCases = [
      'A_1',
      'x^2 + y^2 = r^2',
      '\\frac{GH}{OG} = 2',
      '\\angle ABC = 60^\\circ',
      '\\overrightarrow{AB}',
      '\\sqrt{a^2 + b^2}',
    ];
    for (const tex of validCases) {
      const res = renderSafeLatexHtml(tex);
      expect(res.ok, `Expected "${tex}" to render`).toBe(true);
      if (res.ok) expect(res.html).toContain('katex');
    }

    const mixed = renderAnnotationToSafeHtml('พื้นที่สามเหลี่ยม $= \\frac{1}{2}bh$', 'mixed');
    expect(mixed.ok).toBe(true);
    expect(mixed.html).toContain('พื้นที่สามเหลี่ยม');
    expect(mixed.html).toContain('katex');

    const malicious = [
      '\\input{/etc/passwd}',
      '\\write18{rm -rf /}',
      '\\def\\x{\\x}\\x',
      '\\catcode`\\@=11',
      '\\usepackage{shellesc}',
      '\\href{javascript:alert(1)}{click}',
      '<script>alert(1)</script>',
      'x'.repeat(600),
    ];
    for (const bad of malicious) {
      const check = validateLatexInput(bad);
      expect(check.ok, `Payload "${bad.slice(0, 30)}" must be rejected`).toBe(false);
    }
  });

  it('6C & I1: evaluates academic markers accurately, distinguishes verified perpendicularity, and round-trips through .thaigeo', () => {
    const pythDemo = DEMO_PROJECTS.find((d) => d.id === 'demo-p6-pythagorean')!;
    const doc = pythDemo.build();
    const evals = evaluateDocument(doc);

    // Right angle at A(-2,-2) between B(4,-2) and C(-2,2.5) is truly 90°
    const raEv = evals.get('ra');
    expect(raEv?.status).toBe('defined');
    expect(raEv?.kind === 'right_angle_marker' && raEv.verifiedPerpendicular).toBe(true);
    expect(raEv?.kind === 'right_angle_marker' && raEv.segments?.length).toBe(1);

    // Dynamic LaTeX label resolved {{c}} = sqrt(6^2 + 4.5^2) = 7.50
    const txtEv = evals.get('txtFormula');
    expect(txtEv?.kind === 'text_annotation' && txtEv.text).toContain('7.50');

    // Moving C so angle is no longer 90° sets verifiedPerpendicular = false (never falsely claims perpendicularity)
    const skewed = structuredClone(doc);
    if (skewed.objects.pC?.kind === 'free_point') skewed.objects.pC.x = 1;
    const skewedRa = evaluateDocument(skewed).get('ra');
    expect(skewedRa?.kind === 'right_angle_marker' && skewedRa.verifiedPerpendicular).toBe(false);

    // Round-trip through .thaigeo preserves markers & LaTeX contentType
    const json = serializeProjectFile(doc, {
      projectId: 'p6_test',
      title: 'Pythagorean',
      description: '',
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      revision: 1,
    });
    const parsed = parseAndValidateProjectFile(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.document.objects.ra?.kind).toBe('right_angle_marker');
      expect(
        parsed.project.document.objects.txtFormula?.kind === 'text_annotation' &&
          parsed.project.document.objects.txtFormula.contentType
      ).toBe('mixed');
    }
  });

  it('6F, 6G, 6H & I2: generates verified standalone SVG, PNG pHYs DPI metadata, Vector PDF, and Native TikZ/PGFPlots/XeLaTeX + measures perf', async () => {
    const eulerDoc = DEMO_PROJECTS.find((d) => d.id === 'demo-euler-line')!.build();
    const discDoc = DEMO_PROJECTS.find((d) => d.id === 'demo-p4-discontinuities')!.build();
    const thaiDoc = DEMO_PROJECTS.find((d) => d.id === 'demo-p6-thai-worksheet')!.build();

    const t0 = performance.now();
    const scene = buildExportScene(eulerDoc, {
      widthMm: 160,
      heightMm: 120,
      stylePreset: 'textbook_bw',
    });
    const tScene = performance.now() - t0;

    // 1. Standalone SVG verification
    const tSvg0 = performance.now();
    const svg = exportSceneToSvg(scene);
    const tSvg = performance.now() - tSvg0;
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('width="160mm" height="120mm"');
    expect(svg).toContain('<circle ');
    expect(svg).toContain('<polygon ');
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('onclick');

    // Discontinuity separation in SVG (1/x splits into multiple M subpaths)
    const discScene = buildExportScene(discDoc, { widthMm: 160, heightMm: 120 });
    const discSvg = exportSceneToSvg(discScene);
    const mCount = (discSvg.match(/\bM\s+-?\d/g) ?? []).length;
    expect(mCount).toBeGreaterThanOrEqual(7); // 1/x (2+) + tan(x) (5+) + sqrt(x) (1)

    // 2. PNG exact physical dimensions, pHYs DPI chunk injection & safety limit
    expect(computePngDimensions(160, 120, 300)).toEqual({ widthPx: 1890, heightPx: 1417 });
    expect(computePngDimensions(160, 120, 600)).toEqual({ widthPx: 3780, heightPx: 2835 });
    const png300 = injectPngPhysChunk(MINIMAL_1X1_PNG, 300);
    const meta300 = readPngMetadata(png300);
    expect(meta300.validSignature).toBe(true);
    expect(meta300.widthPx).toBe(1);
    expect(meta300.dpi).toBe(300);
    const png600 = injectPngPhysChunk(MINIMAL_1X1_PNG, 600);
    expect(readPngMetadata(png600).dpi).toBe(600);

    // Oversized PNG safety rejection (1000mm @ 1200 DPI = 47244px > 10000px limit)
    const oversizedScene = buildExportScene(eulerDoc, { widthMm: 1000, heightMm: 1000 });
    const oversizedRes = await exportSceneToPng(oversizedScene, 1200);
    expect(oversizedRes.ok).toBe(false);

    // 3. True Vector PDF (figure-sized & A4 portrait)
    const tPdf0 = performance.now();
    const pdfFig = exportSceneToVectorPdf(scene, { pageMode: 'figure', marginMm: 0 });
    const tPdf = performance.now() - tPdf0;
    const pdfText = new TextDecoder('latin1').decode(pdfFig.bytes);
    expect(pdfText.startsWith('%PDF-')).toBe(true);
    expect(pdfFig.pageWidthMm).toBe(160);
    expect(pdfFig.pageHeightMm).toBe(120);
    expect(pdfFig.vectorPrimitiveCount).toBeGreaterThan(10);
    expect(pdfText).not.toContain('/Subtype /Image'); // pure vector, zero raster screenshot!

    const pdfA4 = exportSceneToVectorPdf(scene, { pageMode: 'a4_portrait', marginMm: 12 });
    expect(pdfA4.pageWidthMm).toBe(210);
    expect(pdfA4.pageHeightMm).toBe(297);

    // 4. Native TikZ, AST-to-PGFPlots & Thai XeLaTeX
    const thaiScene = buildExportScene(thaiDoc, { widthMm: 160, heightMm: 120 });
    const tTikz0 = performance.now();
    const tex = exportSceneToTikz(thaiScene, {
      mode: 'standalone_xelatex',
      precision: 3,
      fontPreset: 'sarabun',
    });
    const tTikz = performance.now() - tTikz0;
    expect(tex).toContain('\\documentclass[tikz,border=4pt]{standalone}');
    expect(tex).toContain('\\usepackage{fontspec}');
    expect(tex).toContain('\\XeTeXlinebreaklocale "th"');
    expect(tex).toContain('\\coordinate (O) at (0.000,0.000);');
    expect(tex).toContain('circle (3.000);');
    expect(tex).not.toContain('\\write18');

    // Safe AST-to-PGFPlots translator
    expect(translateFunctionExprToPgfPlots('sin(x) + x^2', 'x')).toBe('(sin(deg(x))+(x^2))');
    expect(translateFunctionExprToPgfPlots('window.alert(1)', 'x')).toBeNull();

    console.info(
      `[Phase 6 Perf] scene=${tScene.toFixed(2)}ms svg=${tSvg.toFixed(2)}ms (${svg.length}B) pdf=${tPdf.toFixed(2)}ms (${pdfFig.bytes.length}B, ${pdfFig.vectorPrimitiveCount} vectors) tikz=${tTikz.toFixed(2)}ms (${tex.length} chars)`
    );
  });
});
