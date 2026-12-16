import type { ExportScene } from './exportScene';
import type { CompiledExportLabel } from './mathSvgRenderer';

export type MathSvgRendererModule = typeof import('./mathSvgRenderer');

let loaderPromise: Promise<MathSvgRendererModule> | null = null;

/**
 * Lazy-load the MathJax SVG export renderer only when an export is requested,
 * keeping initial application startup JS transfer unchanged (0 kB added to initial chunk).
 */
export function loadMathSvgRenderer(): Promise<MathSvgRendererModule> {
  if (!loaderPromise) {
    loaderPromise = import('./mathSvgRenderer');
  }
  return loaderPromise;
}

export function makeMathLabelCacheKey(
  raw: string,
  contentType: 'plain' | 'latex' | 'mixed',
  fontSizePx: number
): string {
  return `${contentType}|${fontSizePx.toFixed(2)}|${raw}`;
}

/**
 * Pre-compile every LaTeX and mixed Thai/LaTeX label in an ExportScene using the lazy-loaded
 * MathJax SVG glyph renderer, storing the compiled vector glyphs on `scene.compiledLabels`.
 */
export async function prepareSceneMathLabels(scene: ExportScene): Promise<{
  preparedCount: number;
  warnings: string[];
  loadAndRenderMs: number;
}> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const labelRequests: Array<{ raw: string; contentType: 'plain' | 'latex' | 'mixed'; fontSizePx: number }> = [];

  for (const pt of scene.points) {
    if (!pt.labelVisible) continue;
    const contentType = pt.labelContentType ?? 'plain';
    if (contentType === 'plain') continue;
    const raw = pt.labelText ?? pt.name;
    const fontSizePx = pt.labelFontSize ?? 13 * scene.preset.fontSizeScale;
    labelRequests.push({ raw, contentType, fontSizePx });
  }

  for (const txt of scene.texts) {
    if (txt.contentType === 'plain') continue;
    labelRequests.push({ raw: txt.text, contentType: txt.contentType, fontSizePx: txt.fontSize });
  }

  if (labelRequests.length === 0) {
    return { preparedCount: 0, warnings: [], loadAndRenderMs: 0 };
  }

  const mod = await loadMathSvgRenderer();
  const compiledMap: Record<string, CompiledExportLabel> = scene.compiledLabels ?? {};
  const warnings: string[] = [];

  for (const req of labelRequests) {
    const key = makeMathLabelCacheKey(req.raw, req.contentType, req.fontSizePx);
    if (compiledMap[key]) continue;
    const compiled = mod.compileExportLabel(req.raw, req.contentType, req.fontSizePx);
    compiledMap[key] = compiled;
    if (compiled.warnings.length > 0) {
      warnings.push(...compiled.warnings);
    }
  }

  scene.compiledLabels = compiledMap;
  if (warnings.length > 0) {
    scene.warnings = [...(scene.warnings ?? []), ...warnings];
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    preparedCount: labelRequests.length,
    warnings,
    loadAndRenderMs: Number((t1 - t0).toFixed(2)),
  };
}
