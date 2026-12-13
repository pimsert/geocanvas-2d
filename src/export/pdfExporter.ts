import { jsPDF } from 'jspdf';
import type { ExportScene } from './exportScene';

export type PdfPageMode = 'figure' | 'a4_portrait' | 'a4_landscape';

export interface PdfExportOptions {
  pageMode: PdfPageMode;
  marginMm: number;
}

export interface PdfExportResult {
  bytes: Uint8Array;
  blob: Blob;
  pageWidthMm: number;
  pageHeightMm: number;
  vectorPrimitiveCount: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0]! + clean[0]!, 16),
      parseInt(clean[1]! + clean[1]!, 16),
      parseInt(clean[2]! + clean[2]!, 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [15, 23, 42];
}

function applyDash(pdf: jsPDF, dash: 0 | 1 | 2 | 3): void {
  if (dash === 1) pdf.setLineDashPattern([0.7, 1.0], 0);
  else if (dash === 2) pdf.setLineDashPattern([2.0, 1.4], 0);
  else if (dash === 3) pdf.setLineDashPattern([2.6, 1.0, 0.7, 1.0], 0);
  else pdf.setLineDashPattern([], 0);
}

/**
 * Generate a true VECTOR PDF directly from ExportScene primitives via jsPDF.
 * Emits native PDF vector drawing operators (lines, circles, polygons, curves, markers).
 * Zero window.print, zero html2canvas screenshot fallback.
 */
export function exportSceneToVectorPdf(
  scene: ExportScene,
  opts: PdfExportOptions = { pageMode: 'figure', marginMm: 10 }
): PdfExportResult {
  const margin = opts.pageMode === 'figure' ? 0 : Math.max(0, Math.min(40, opts.marginMm));
  const pageWidthMm =
    opts.pageMode === 'a4_portrait'
      ? 210
      : opts.pageMode === 'a4_landscape'
        ? 297
        : scene.widthMm;
  const pageHeightMm =
    opts.pageMode === 'a4_portrait'
      ? 297
      : opts.pageMode === 'a4_landscape'
        ? 210
        : scene.heightMm;

  const orientation = pageWidthMm >= pageHeightMm ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: [pageWidthMm, pageHeightMm],
    compress: false, // keep clean inspectable vector streams
  });

  // Fit figure preserving exact 1:1 mathematical aspect ratio inside page margins
  const availW = Math.max(10, pageWidthMm - 2 * margin);
  const availH = Math.max(10, pageHeightMm - 2 * margin);
  const scale = Math.min(availW / scene.widthMm, availH / scene.heightMm);
  const drawW = scene.widthMm * scale;
  const drawH = scene.heightMm * scale;
  const offsetX = (pageWidthMm - drawW) / 2;
  const offsetY = (pageHeightMm - drawH) / 2;

  const [xMin, yMax, xMax, yMin] = scene.bounds;
  const spanX = Math.max(1e-9, xMax - xMin);
  const spanY = Math.max(1e-9, yMax - yMin);

  const px = (x: number) => offsetX + ((x - xMin) / spanX) * drawW;
  const py = (y: number) => offsetY + ((yMax - y) / spanY) * drawH;
  const pLen = (r: number) => (r / spanX) * drawW;

  let vectorPrimitiveCount = 0;

  // Solid background
  if (!scene.options.transparentBackground) {
    const [br, bg, bb] = hexToRgb(scene.preset.backgroundColor);
    pdf.setFillColor(br, bg, bb);
    pdf.rect(offsetX, offsetY, drawW, drawH, 'F');
  }

  // Grid
  if (scene.options.showGrid) {
    const [gr, gg, gb] = hexToRgb(scene.preset.gridColor);
    pdf.setDrawColor(gr, gg, gb);
    pdf.setLineWidth(0.18);
    pdf.setLineDashPattern([], 0);
    const step = Math.max(0.5, Math.pow(10, Math.floor(Math.log10(spanX / 8))));
    for (let x = Math.ceil(xMin / step) * step; x <= xMax; x += step) {
      pdf.line(px(x), offsetY, px(x), offsetY + drawH);
      vectorPrimitiveCount++;
    }
    for (let y = Math.ceil(yMin / step) * step; y <= yMax; y += step) {
      pdf.line(offsetX, py(y), offsetX + drawW, py(y));
      vectorPrimitiveCount++;
    }
  }

  // Axes
  if (scene.options.showAxes) {
    const [ar, ag, ab] = hexToRgb(scene.preset.axisColor);
    pdf.setDrawColor(ar, ag, ab);
    pdf.setLineWidth(0.32);
    pdf.setLineDashPattern([], 0);
    if (yMin <= 0 && yMax >= 0) {
      pdf.line(offsetX, py(0), offsetX + drawW, py(0));
      vectorPrimitiveCount++;
    }
    if (xMin <= 0 && xMax >= 0) {
      pdf.line(px(0), offsetY, px(0), offsetY + drawH);
      vectorPrimitiveCount++;
    }
  }

  // Polygons
  for (const poly of scene.polygons) {
    const [sr, sg, sb] = hexToRgb(poly.strokeColor);
    pdf.setDrawColor(sr, sg, sb);
    pdf.setLineWidth(poly.strokeWidth * 0.22);
    applyDash(pdf, poly.dash);
    const deltas: Array<[number, number]> = [];
    for (let i = 1; i < poly.vertices.length; i++) {
      deltas.push([
        px(poly.vertices[i]![0]) - px(poly.vertices[i - 1]![0]),
        py(poly.vertices[i]![1]) - py(poly.vertices[i - 1]![1]),
      ]);
    }
    pdf.lines(deltas, px(poly.vertices[0]![0]), py(poly.vertices[0]![1]), [1, 1], 'S', true);
    vectorPrimitiveCount++;
  }

  // Circles (native vector circle!)
  for (const c of scene.circles) {
    const [sr, sg, sb] = hexToRgb(c.strokeColor);
    pdf.setDrawColor(sr, sg, sb);
    pdf.setLineWidth(c.strokeWidth * 0.22);
    applyDash(pdf, c.dash);
    pdf.circle(px(c.center[0]), py(c.center[1]), pLen(c.radius), 'S');
    vectorPrimitiveCount++;
  }

  // Curves (discontinuity-segmented vector polylines)
  for (const cur of scene.curves) {
    const [sr, sg, sb] = hexToRgb(cur.strokeColor);
    pdf.setDrawColor(sr, sg, sb);
    pdf.setLineWidth(cur.strokeWidth * 0.22);
    applyDash(pdf, cur.dash);
    for (const seg of cur.segments) {
      if (seg.length < 2) continue;
      for (let i = 0; i < seg.length - 1; i++) {
        pdf.line(px(seg[i]![0]), py(seg[i]![1]), px(seg[i + 1]![0]), py(seg[i + 1]![1]));
      }
      vectorPrimitiveCount++;
    }
  }

  // Linear primitives (lines, rays, segments, vectors)
  for (const lin of scene.linears) {
    const [sr, sg, sb] = hexToRgb(lin.strokeColor);
    pdf.setDrawColor(sr, sg, sb);
    pdf.setLineWidth(lin.strokeWidth * 0.22);
    applyDash(pdf, lin.dash);
    const x1 = px(lin.p1[0]);
    const y1 = py(lin.p1[1]);
    const x2 = px(lin.p2[0]);
    const y2 = py(lin.p2[1]);
    pdf.line(x1, y1, x2, y2);
    vectorPrimitiveCount++;
    if (lin.kind === 'vector') {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const aLen = 2.4;
      pdf.setLineDashPattern([], 0);
      pdf.line(x2, y2, x2 - aLen * Math.cos(ang - 0.4), y2 - aLen * Math.sin(ang - 0.4));
      pdf.line(x2, y2, x2 - aLen * Math.cos(ang + 0.4), y2 - aLen * Math.sin(ang + 0.4));
    }
  }

  // Academic markers
  for (const m of scene.markers) {
    const [sr, sg, sb] = hexToRgb(m.strokeColor);
    pdf.setDrawColor(sr, sg, sb);
    pdf.setLineWidth(m.strokeWidth * 0.2);
    pdf.setLineDashPattern([], 0);
    for (const seg of m.segments) {
      for (let i = 0; i < seg.length - 1; i++) {
        pdf.line(px(seg[i]![0]), py(seg[i]![1]), px(seg[i + 1]![0]), py(seg[i + 1]![1]));
      }
      vectorPrimitiveCount++;
    }
  }

  // Points & Labels
  pdf.setLineDashPattern([], 0);
  const [lr, lg, lb] = hexToRgb(scene.preset.labelColor);
  for (const pt of scene.points) {
    const [fr, fg, fb] = hexToRgb(pt.fillColor);
    pdf.setFillColor(fr, fg, fb);
    pdf.circle(px(pt.x), py(pt.y), Math.max(0.7, pt.radiusPt * 0.24), 'F');
    vectorPrimitiveCount++;
    if (pt.labelVisible && /^[ -~]+$/.test(pt.name)) {
      pdf.setTextColor(lr, lg, lb);
      pdf.setFontSize(9 * scene.preset.fontSizeScale);
      pdf.text(pt.name, px(pt.x) + 1.8, py(pt.y) - 1.5);
    }
  }

  // ASCII text labels (Note: built-in PDF Helvetica font covers ASCII; Thai/LaTeX labels are documented in PDF_EXPORT.md)
  for (const txt of scene.texts) {
    if (/^[ -~]+$/.test(txt.text)) {
      const [tr, tg, tb] = hexToRgb(txt.color);
      pdf.setTextColor(tr, tg, tb);
      pdf.setFontSize(Math.max(8, txt.fontSize * 0.72));
      pdf.text(txt.text, px(txt.x), py(txt.y));
    }
  }

  const ab = pdf.output('arraybuffer');
  const bytes = new Uint8Array(ab);
  return {
    bytes,
    blob: new Blob([ab], { type: 'application/pdf' }),
    pageWidthMm,
    pageHeightMm,
    vectorPrimitiveCount,
  };
}
