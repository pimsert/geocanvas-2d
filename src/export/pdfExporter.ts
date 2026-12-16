import { jsPDF } from 'jspdf';
import { containsThaiCharacters } from '../mathematics/latexSafety';
import type { ExportScene, SceneText } from './exportScene';
import { computeSharedSquareGridStep } from '../geometry/validation/gridMetrics';
import { formatReadableMathText } from './svgExporter';

export type PdfPageMode = 'figure' | 'a4_portrait' | 'a4_landscape';
export type PdfTypographyMode = 'vector_ascii' | 'hybrid_labels';

export interface PdfExportOptions {
  pageMode: PdfPageMode;
  marginMm: number;
  typographyMode?: PdfTypographyMode;
  hybridLabelDpi?: number;
}

export interface SceneTypographyAudit {
  totalTextLabels: number;
  asciiOnlyLabels: number;
  thaiLabels: number;
  mathOrUnicodeLabels: number;
  requiresHybridOrTikz: boolean;
}

export interface PdfExportResult {
  bytes: Uint8Array;
  blob: Blob;
  pageWidthMm: number;
  pageHeightMm: number;
  mode: PdfTypographyMode;
  vectorPrimitiveCount: number;
  embeddedAsciiTextCount: number;
  rasterizedLabelCount: number;
  omittedNonAsciiLabelCount: number;
  warnings: string[];
}

const ASCII_PRINTABLE_RE = /^[ -~]+$/;

/**
 * Inspect an ExportScene before PDF export to identify Thai, Unicode math, and LaTeX labels
 * that standard PDF built-in Helvetica cannot render natively.
 */
export function analyzeSceneTypography(scene: ExportScene): SceneTypographyAudit {
  let asciiOnlyLabels = 0;
  let thaiLabels = 0;
  let mathOrUnicodeLabels = 0;

  for (const txt of scene.texts) {
    const isThai = containsThaiCharacters(txt.text);
    const isLatex = txt.contentType !== 'plain';
    const isAscii = ASCII_PRINTABLE_RE.test(txt.text);
    if (isThai) thaiLabels++;
    if (isLatex || !isAscii) mathOrUnicodeLabels++;
    if (!isThai && !isLatex && isAscii) asciiOnlyLabels++;
  }

  for (const pt of scene.points) {
    if (!pt.labelVisible) continue;
    const raw = pt.labelText ?? pt.name;
    if (containsThaiCharacters(raw)) thaiLabels++;
    else if ((pt.labelContentType && pt.labelContentType !== 'plain') || !ASCII_PRINTABLE_RE.test(raw)) {
      mathOrUnicodeLabels++;
    }
  }

  return {
    totalTextLabels: scene.texts.length,
    asciiOnlyLabels,
    thaiLabels,
    mathOrUnicodeLabels,
    requiresHybridOrTikz: thaiLabels > 0 || mathOrUnicodeLabels > 0,
  };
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
 * Rasterize a single Thai/Unicode/Math label onto a tight transparent PNG patch using the
 * browser's native text shaper (HarfBuzz/DirectWrite/CoreText) for Hybrid Publication PDF.
 * Geometry paths remain 100% vector; only the individual label patch is rasterized.
 */
function rasterizeLabelPatch(
  txt: SceneText,
  fontScale: number,
  dpi = 300
): { dataUrl: string; widthMm: number; heightMm: number } | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const pxPerMm = dpi / 25.4;
    const fontSizePt = Math.max(8, txt.fontSize * 0.72 * fontScale);
    const fontSizePx = Math.round((fontSizePt / 72) * dpi);
    const fontFamily =
      '"Sarabun", "TH Sarabun New", "Noto Sans Thai", "Segoe UI", "DejaVu Sans", sans-serif';
    const mathFontFamily = '"Cambria Math", "Times New Roman", Georgia, serif';

    // Render pure LaTeX fractions (e.g. \frac{A}{B}) as genuine stacked visual fractions
    const fracMatch =
      txt.contentType === 'latex'
        ? /^\s*\$?\s*\\d?frac\{([^{}]+)\}\{([^{}]+)\}\s*\$?\s*$/.exec(txt.text)
        : null;

    if (fracMatch) {
      const numText = formatReadableMathText(fracMatch[1]!, 'latex');
      const denText = formatReadableMathText(fracMatch[2]!, 'latex');
      const subFontPx = Math.max(10, Math.round(fontSizePx * 0.82));
      ctx.font = `italic ${subFontPx}px ${mathFontFamily}`;
      const numW = ctx.measureText(numText).width;
      const denW = ctx.measureText(denText).width;
      const barW = Math.ceil(Math.max(numW, denW) + subFontPx * 0.4);
      const padPx = Math.ceil(fontSizePx * 0.25);
      const widthPx = Math.max(12, barW + padPx * 2);
      const heightPx = Math.max(18, Math.ceil(subFontPx * 2.55) + padPx * 2);

      canvas.width = widthPx;
      canvas.height = heightPx;
      const ctx2 = canvas.getContext('2d');
      if (!ctx2) return null;
      ctx2.clearRect(0, 0, widthPx, heightPx);
      ctx2.fillStyle = txt.color || '#0f172a';
      ctx2.strokeStyle = txt.color || '#0f172a';
      ctx2.font = `italic ${subFontPx}px ${mathFontFamily}`;
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'alphabetic';
      const midX = widthPx / 2;
      const barY = Math.round(heightPx * 0.52);
      ctx2.fillText(numText, midX, barY - Math.round(subFontPx * 0.22));
      ctx2.lineWidth = Math.max(1.5, subFontPx * 0.065);
      ctx2.beginPath();
      ctx2.moveTo(padPx, barY);
      ctx2.lineTo(widthPx - padPx, barY);
      ctx2.stroke();
      ctx2.fillText(denText, midX, barY + Math.round(subFontPx * 0.96));

      const dataUrl = canvas.toDataURL('image/png');
      if (!dataUrl.startsWith('data:image/png')) return null;
      return {
        dataUrl,
        widthMm: widthPx / pxPerMm,
        heightMm: heightPx / pxPerMm,
      };
    }

    const displayText = formatReadableMathText(txt.text, txt.contentType);
    ctx.font = `${fontSizePx}px ${fontFamily}`;

    const metrics = ctx.measureText(displayText);
    const padPx = Math.ceil(fontSizePx * 0.35);
    const widthPx = Math.max(8, Math.ceil(metrics.width) + padPx * 2);
    // Extra vertical headroom for Thai above-line vowels & tone marks (Sara I, Mai Ek, etc.)
    const heightPx = Math.max(12, Math.ceil(fontSizePx * 1.9) + padPx);

    canvas.width = widthPx;
    canvas.height = heightPx;

    const ctx2 = canvas.getContext('2d');
    if (!ctx2) return null;
    ctx2.clearRect(0, 0, widthPx, heightPx);
    ctx2.font = `${fontSizePx}px ${fontFamily}`;
    ctx2.fillStyle = txt.color || '#0f172a';
    ctx2.textBaseline = 'alphabetic';
    ctx2.fillText(displayText, padPx, Math.round(heightPx * 0.68));

    const dataUrl = canvas.toDataURL('image/png');
    if (!dataUrl.startsWith('data:image/png')) return null;

    return {
      dataUrl,
      widthMm: widthPx / pxPerMm,
      heightMm: heightPx / pxPerMm,
    };
  } catch {
    return null;
  }
}

/**
 * Generate a Vector PDF (or explicit Hybrid Publication PDF) directly from ExportScene primitives.
 * - `vector_ascii`: 100% vector geometry + native Helvetica ASCII labels (zero /Subtype /Image).
 *   Non-ASCII/Thai/LaTeX labels are explicitly counted in `omittedNonAsciiLabelCount` and reported in `warnings`.
 * - `hybrid_labels`: 100% vector geometry + native Helvetica ASCII labels + high-DPI transparent
 *   label-only PNG patches for Thai/LaTeX labels (never rasterizes the whole figure).
 */
export function exportSceneToVectorPdf(
  scene: ExportScene,
  opts: PdfExportOptions = { pageMode: 'figure', marginMm: 10, typographyMode: 'vector_ascii' }
): PdfExportResult {
  const typographyMode: PdfTypographyMode = opts.typographyMode ?? 'vector_ascii';
  const hybridDpi = opts.hybridLabelDpi ?? 300;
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
  let embeddedAsciiTextCount = 0;
  let rasterizedLabelCount = 0;
  let omittedNonAsciiLabelCount = 0;
  const warnings: string[] = [];

  // Solid background
  if (!scene.options.transparentBackground) {
    const [br, bg, bb] = hexToRgb(scene.preset.backgroundColor);
    pdf.setFillColor(br, bg, bb);
    pdf.rect(offsetX, offsetY, drawW, drawH, 'F');
  }

  // Grid (strictly square cells with shared X/Y step)
  if (scene.options.showGrid) {
    const [gr, gg, gb] = hexToRgb(scene.preset.gridColor);
    pdf.setDrawColor(gr, gg, gb);
    pdf.setLineWidth(0.18);
    pdf.setLineDashPattern([], 0);
    const step = computeSharedSquareGridStep(scene.bounds, drawW * (96 / 25.4), drawH * (96 / 25.4), 48);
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

  // Inequality & Boolean Vector Regions (Phase A4)
  for (const reg of scene.regions) {
    const [fr, fg, fb] = hexToRgb(reg.fillColor);
    const [sr, sg, sb] = hexToRgb(reg.strokeColor);
    if (reg.fillOpacity > 0 && reg.fillPolygons.length > 0) {
      // Blend toward background for pure vector fill without external alpha graphics state
      const a = Math.max(0.05, Math.min(0.6, reg.fillOpacity));
      const [br, bg, bb] = hexToRgb(scene.preset.backgroundColor);
      pdf.setFillColor(
        Math.round(br * (1 - a) + fr * a),
        Math.round(bg * (1 - a) + fg * a),
        Math.round(bb * (1 - a) + fb * a)
      );
      for (const poly of reg.fillPolygons) {
        if (poly.length < 3) continue;
        const deltas: Array<[number, number]> = [];
        for (let i = 1; i < poly.length; i++) {
          deltas.push([
            px(poly[i]![0]) - px(poly[i - 1]![0]),
            py(poly[i]![1]) - py(poly[i - 1]![1]),
          ]);
        }
        pdf.lines(deltas, px(poly[0]![0]), py(poly[0]![1]), [1, 1], 'F', true);
      }
      vectorPrimitiveCount++;
    }
    if (reg.hatchSegments.length > 0) {
      pdf.setDrawColor(sr, sg, sb);
      pdf.setLineWidth(0.18);
      pdf.setLineDashPattern([], 0);
      for (const [p1, p2] of reg.hatchSegments) {
        pdf.line(px(p1[0]), py(p1[1]), px(p2[0]), py(p2[1]));
      }
      vectorPrimitiveCount++;
    }
    if (reg.showBoundary && reg.solidBoundarySegments.length > 0) {
      pdf.setDrawColor(sr, sg, sb);
      pdf.setLineWidth(reg.strokeWidth * 0.22);
      pdf.setLineDashPattern([], 0);
      for (const [p1, p2] of reg.solidBoundarySegments) {
        pdf.line(px(p1[0]), py(p1[1]), px(p2[0]), py(p2[1]));
      }
      vectorPrimitiveCount++;
    }
    if (reg.showBoundary && reg.dashedBoundarySegments.length > 0) {
      pdf.setDrawColor(sr, sg, sb);
      pdf.setLineWidth(reg.strokeWidth * 0.22);
      applyDash(pdf, 2);
      for (const [p1, p2] of reg.dashedBoundarySegments) {
        pdf.line(px(p1[0]), py(p1[1]), px(p2[0]), py(p2[1]));
      }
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

  // Circles (native vector circle)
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
  for (const pt of scene.points) {
    const [fr, fg, fb] = hexToRgb(pt.fillColor);
    pdf.setFillColor(fr, fg, fb);
    pdf.circle(px(pt.x), py(pt.y), Math.max(0.7, pt.radiusPt * 0.24), 'F');
    vectorPrimitiveCount++;
    if (pt.labelVisible) {
      const rawLabel = pt.labelText ?? pt.name;
      const isPlainAscii =
        (!pt.labelContentType || pt.labelContentType === 'plain') &&
        ASCII_PRINTABLE_RE.test(rawLabel) &&
        !containsThaiCharacters(rawLabel);
      const oxMm = pt.labelOffsetX * 0.264583 * scale;
      const oyMm = pt.labelOffsetY * 0.264583 * scale;
      const lx = px(pt.x) + oxMm;
      const ly = py(pt.y) - oyMm;
      if (isPlainAscii) {
        const [clR, clG, clB] = hexToRgb(pt.labelColor ?? scene.preset.labelColor);
        pdf.setTextColor(clR, clG, clB);
        pdf.setFontSize(9 * scene.preset.fontSizeScale);
        pdf.text(rawLabel, lx, ly);
        embeddedAsciiTextCount++;
      } else if (typographyMode === 'hybrid_labels') {
        const patch = rasterizeLabelPatch(
          {
            id: `${pt.id}_lbl`,
            name: pt.name,
            x: pt.x,
            y: pt.y,
            text: rawLabel,
            contentType: pt.labelContentType ?? 'plain',
            displayMode: false,
            fontSize: pt.labelFontSize ?? 13,
            color: pt.labelColor ?? scene.preset.labelColor,
            fontFamily: scene.preset.fontFamily,
          },
          scene.preset.fontSizeScale,
          hybridDpi
        );
        if (patch) {
          pdf.addImage(patch.dataUrl, 'PNG', lx, ly - patch.heightMm * 0.72, patch.widthMm, patch.heightMm);
          rasterizedLabelCount++;
        } else {
          omittedNonAsciiLabelCount++;
        }
      } else {
        omittedNonAsciiLabelCount++;
      }
    }
  }

  // Text & Mathematical Labels
  for (const txt of scene.texts) {
    const isPureAsciiPlain = txt.contentType === 'plain' && ASCII_PRINTABLE_RE.test(txt.text);
    if (isPureAsciiPlain) {
      const [tr, tg, tb] = hexToRgb(txt.color);
      pdf.setTextColor(tr, tg, tb);
      pdf.setFontSize(Math.max(8, txt.fontSize * 0.72));
      pdf.text(txt.text, px(txt.x), py(txt.y));
      embeddedAsciiTextCount++;
      continue;
    }

    if (typographyMode === 'hybrid_labels') {
      const patch = rasterizeLabelPatch(txt, scene.preset.fontSizeScale, hybridDpi);
      if (patch) {
        pdf.addImage(
          patch.dataUrl,
          'PNG',
          px(txt.x),
          py(txt.y) - patch.heightMm * 0.68,
          patch.widthMm,
          patch.heightMm
        );
        rasterizedLabelCount++;
      } else {
        omittedNonAsciiLabelCount++;
      }
    } else {
      omittedNonAsciiLabelCount++;
    }
  }

  if (omittedNonAsciiLabelCount > 0) {
    warnings.push(
      typographyMode === 'vector_ascii'
        ? `${omittedNonAsciiLabelCount} Thai/LaTeX label(s) omitted in Pure Vector ASCII PDF mode. Switch to Hybrid Publication PDF or TikZ/XeLaTeX for full Thai & mathematical typography.`
        : `${omittedNonAsciiLabelCount} Thai/LaTeX label(s) could not be rasterized in the current environment; use TikZ/XeLaTeX for guaranteed publication typography.`
    );
  }
  if (rasterizedLabelCount > 0) {
    warnings.push(
      `Hybrid PDF: all ${vectorPrimitiveCount} geometry objects are true vector paths; ${rasterizedLabelCount} Thai/LaTeX label(s) are embedded as ${hybridDpi} DPI transparent label patches (not text-searchable).`
    );
  }

  const ab = pdf.output('arraybuffer');
  const bytes = new Uint8Array(ab);
  return {
    bytes,
    blob: new Blob([ab], { type: 'application/pdf' }),
    pageWidthMm,
    pageHeightMm,
    mode: typographyMode,
    vectorPrimitiveCount,
    embeddedAsciiTextCount,
    rasterizedLabelCount,
    omittedNonAsciiLabelCount,
    warnings,
  };
}
