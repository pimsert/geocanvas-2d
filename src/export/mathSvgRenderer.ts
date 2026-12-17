import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import 'mathjax-full/js/input/tex/base/BaseConfiguration.js';
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js';
import { validateLatexInput } from '../mathematics/latexSafety';

export interface RenderedMathSvg {
  ok: true;
  latex: string;
  display: boolean;
  /** Sanitized inner SVG glyph markup (self-contained paths, zero <defs>/<use> IDs, zero foreignObject) */
  innerSvg: string;
  /** Full standalone <svg> element string for rasterization / inspection */
  standaloneSvg: string;
  viewBox: readonly [number, number, number, number];
  widthEx: number;
  heightEx: number;
  verticalAlignEx: number;
}

export interface RenderedMathSvgError {
  ok: false;
  latex: string;
  message: string;
}

export type MathSvgResult = RenderedMathSvg | RenderedMathSvgError;

const ALLOWED_TEX_PACKAGES = ['base', 'ams'];
const MAX_CACHE_ENTRIES = 256;

let cachedDocument: ReturnType<typeof mathjax.document> | null = null;
let cachedAdaptor: ReturnType<typeof liteAdaptor> | null = null;
const renderCache = new Map<string, MathSvgResult>();

function getMathJaxInstance() {
  if (!cachedDocument || !cachedAdaptor) {
    cachedAdaptor = liteAdaptor();
    RegisterHTMLHandler(cachedAdaptor);
    const tex = new TeX({
      packages: ALLOWED_TEX_PACKAGES,
      maxMacros: 128,
      maxBuffer: 4 * 1024,
    });
    // fontCache: 'none' produces 100% self-contained inline <path d="..."/> elements
    // with zero <defs>/<use> ID collisions and zero external font references!
    const svg = new SVG({
      fontCache: 'none',
    });
    cachedDocument = mathjax.document('', { InputJax: tex, OutputJax: svg });
  }
  return { doc: cachedDocument, adaptor: cachedAdaptor };
}

function parseExAttr(raw: string | null | undefined, fallback: number): number {
  if (!raw) return fallback;
  const m = /(-?\d+(?:\.\d+)?)\s*ex/i.exec(raw);
  return m ? Number(m[1]) : fallback;
}

/**
 * Strictly sanitize MathJax SVG output to ensure zero scripts, zero event handlers,
 * zero foreignObject, and zero external URLs.
 */
function sanitizeMathJaxSvg(svgStr: string): { ok: true; svg: string } | { ok: false; message: string } {
  if (/<script\b/i.test(svgStr) || /<foreignObject\b/i.test(svgStr) || /\son[a-z]+\s*=/i.test(svgStr)) {
    return { ok: false, message: 'Unsafe markup detected in rendered SVG.' };
  }
  if (/(?:href|src)\s*=\s*["']\s*(?:https?:|javascript:|data:text\/html)/i.test(svgStr)) {
    return { ok: false, message: 'External or executable resource reference rejected.' };
  }
  // Remove data-mml-node / role / focusable metadata if desired, keeping clean vector attributes
  const cleaned = svgStr
    .replace(/\s+role="[^"]*"/g, '')
    .replace(/\s+focusable="[^"]*"/g, '')
    .replace(/\s+xmlns:xlink="[^"]*"/g, '');
  return { ok: true, svg: cleaned };
}

/**
 * Render a validated LaTeX mathematical expression to self-contained SVG vector glyph paths
 * using MathJax 3 (Apache-2.0, local-only, restricted packages: base + ams).
 */
export function renderLatexToMathSvg(rawLatex: string, display = false): MathSvgResult {
  const trimmed = rawLatex.trim();
  const cacheKey = `${display ? 'D' : 'I'}:${trimmed}`;
  const cached = renderCache.get(cacheKey);
  if (cached) return cached;

  const validation = validateLatexInput(trimmed);
  if (!validation.ok) {
    const err: RenderedMathSvgError = { ok: false, latex: trimmed, message: validation.message };
    return err;
  }

  try {
    const { doc, adaptor } = getMathJaxInstance();
    const node = doc.convert(validation.sanitized, { display });
    const outerHtml = adaptor.outerHTML(node);

    // Extract the <svg ...>...</svg> element inside <mjx-container>
    const svgMatch = /<svg\b[^>]*>[\s\S]*?<\/svg>/i.exec(outerHtml);
    if (!svgMatch) {
      return { ok: false, latex: trimmed, message: 'MathJax did not emit an SVG element.' };
    }

    const sanitized = sanitizeMathJaxSvg(svgMatch[0]);
    if (!sanitized.ok) {
      return { ok: false, latex: trimmed, message: sanitized.message };
    }

    const svgEl = sanitized.svg;
    // Detect MathJax internal TeX error nodes (data-mml-node="merror")
    if (/data-mml-node="merror"/i.test(svgEl)) {
      return { ok: false, latex: trimmed, message: 'LaTeX syntax error during MathJax typesetting.' };
    }

    const vbMatch = /viewBox="([^"]+)"/i.exec(svgEl);
    const vbParts = vbMatch ? vbMatch[1]!.trim().split(/\s+/).map(Number) : [0, -750, 1000, 1000];
    const viewBox: readonly [number, number, number, number] =
      vbParts.length === 4 && vbParts.every(Number.isFinite)
        ? [vbParts[0]!, vbParts[1]!, vbParts[2]!, vbParts[3]!]
        : [0, -750, 1000, 1000];

    const widthAttr = /\bwidth="([^"]+)"/i.exec(svgEl)?.[1];
    const heightAttr = /\bheight="([^"]+)"/i.exec(svgEl)?.[1];
    const styleAttr = /\bstyle="([^"]+)"/i.exec(svgEl)?.[1] ?? '';
    const vAlignMatch = /vertical-align:\s*([^;"]+)/i.exec(styleAttr);

    const widthEx = parseExAttr(widthAttr, Math.max(0.5, viewBox[2] / 500));
    const heightEx = parseExAttr(heightAttr, Math.max(1, viewBox[3] / 500));
    const verticalAlignEx = parseExAttr(vAlignMatch?.[1], 0);

    const openEnd = svgEl.indexOf('>');
    const closeStart = svgEl.lastIndexOf('</svg>');
    const innerSvg = openEnd >= 0 && closeStart > openEnd ? svgEl.slice(openEnd + 1, closeStart) : '';

    const result: RenderedMathSvg = {
      ok: true,
      latex: validation.sanitized,
      display,
      innerSvg,
      standaloneSvg: svgEl,
      viewBox,
      widthEx,
      heightEx,
      verticalAlignEx,
    };

    if (renderCache.size >= MAX_CACHE_ENTRIES) {
      const firstKey = renderCache.keys().next().value;
      if (firstKey !== undefined) renderCache.delete(firstKey);
    }
    renderCache.set(cacheKey, result);
    return result;
  } catch (err) {
    return {
      ok: false,
      latex: trimmed,
      message: err instanceof Error ? err.message : 'MathJax SVG rendering failed.',
    };
  }
}

export interface MixedSegment {
  kind: 'text' | 'math';
  raw: string;
  display?: boolean;
}

/**
 * Split a label string into alternating plain-text (Thai/English) and LaTeX math segments.
 * - contentType === 'plain' -> single text segment
 * - contentType === 'latex' -> single math segment (strips optional outer $...$ / $$...$$)
 * - contentType === 'mixed' -> splits on $$...$$ and $...$ delimiters
 */
export function splitLabelIntoSegments(
  raw: string,
  contentType: 'plain' | 'latex' | 'mixed'
): MixedSegment[] {
  const normalized = raw.normalize('NFC');
  if (contentType === 'plain') {
    return normalized.length > 0 ? [{ kind: 'text', raw: normalized }] : [];
  }
  if (contentType === 'latex') {
    const trimmed = normalized.trim();
    if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length >= 4) {
      return [{ kind: 'math', raw: trimmed.slice(2, -2).trim(), display: true }];
    }
    if (trimmed.startsWith('$') && trimmed.endsWith('$') && trimmed.length >= 2) {
      return [{ kind: 'math', raw: trimmed.slice(1, -1).trim(), display: false }];
    }
    return trimmed.length > 0 ? [{ kind: 'math', raw: trimmed, display: false }] : [];
  }

  const segments: MixedSegment[] = [];
  const regex = /(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', raw: normalized.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('$$')) {
      segments.push({ kind: 'math', raw: token.slice(2, -2).trim(), display: true });
    } else {
      segments.push({ kind: 'math', raw: token.slice(1, -1).trim(), display: false });
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < normalized.length) {
    segments.push({ kind: 'text', raw: normalized.slice(lastIndex) });
  }
  return segments;
}

export interface CompiledExportLabel {
  segments: Array<
    | { kind: 'text'; text: string; estWidthPx: number }
    | { kind: 'math'; glyph: RenderedMathSvg; widthPx: number; heightPx: number; baselineDropPx: number }
  >;
  totalWidthPx: number;
  totalHeightPx: number;
  ascentPx: number;
  descentPx: number;
  warnings: string[];
}

/**
 * Compile a complete plain / LaTeX / mixed label into measured text + MathJax SVG glyph runs
 * at a specified font size in CSS px.
 */
export function compileExportLabel(
  raw: string,
  contentType: 'plain' | 'latex' | 'mixed',
  fontSizePx: number
): CompiledExportLabel {
  const segs = splitLabelIntoSegments(raw, contentType);
  // Standard typography ratio: 1ex ≈ 0.50em (matches MathJax / KaTeX inline scaling)
  const pxPerEx = fontSizePx * 0.5;
  const compiled: CompiledExportLabel['segments'] = [];
  const warnings: string[] = [];

  let totalWidthPx = 0;
  let maxAscentPx = fontSizePx * 0.85;
  let maxDescentPx = fontSizePx * 0.25;

  for (const seg of segs) {
    if (seg.kind === 'text') {
      // Conservative character width estimation for Thai & Latin runs
      let estW = 0;
      for (const ch of seg.raw) {
        const cp = ch.codePointAt(0) ?? 0;
        // Thai combining marks (above/below vowels & tone marks) have zero advance width!
        if (
          (cp >= 0x0e31 && cp <= 0x0e3a) ||
          (cp >= 0x0e47 && cp <= 0x0e4e)
        ) {
          continue;
        }
        estW += ch === ' ' ? fontSizePx * 0.28 : fontSizePx * 0.56;
      }
      compiled.push({ kind: 'text', text: seg.raw, estWidthPx: estW });
      totalWidthPx += estW;
    } else {
      const res = renderLatexToMathSvg(seg.raw, Boolean(seg.display));
      if (!res.ok) {
        warnings.push(`Math typesetting failed for "${seg.raw}": ${res.message}`);
        continue;
      }
      const widthPx = res.widthEx * pxPerEx;
      const heightPx = res.heightEx * pxPerEx;
      // verticalAlignEx is negative for descenders below baseline (e.g. -1.2ex)
      const baselineDropPx = -res.verticalAlignEx * pxPerEx;
      const ascentPx = Math.max(fontSizePx * 0.5, heightPx - baselineDropPx);
      const descentPx = Math.max(0, baselineDropPx);
      compiled.push({
        kind: 'math',
        glyph: res,
        widthPx,
        heightPx,
        baselineDropPx,
      });
      totalWidthPx += widthPx;
      maxAscentPx = Math.max(maxAscentPx, ascentPx);
      maxDescentPx = Math.max(maxDescentPx, descentPx);
    }
  }

  return {
    segments: compiled,
    totalWidthPx: Math.max(8, totalWidthPx),
    totalHeightPx: Math.max(fontSizePx * 1.15, maxAscentPx + maxDescentPx),
    ascentPx: maxAscentPx,
    descentPx: maxDescentPx,
    warnings,
  };
}

export function clearMathSvgCache(): void {
  renderCache.clear();
}
