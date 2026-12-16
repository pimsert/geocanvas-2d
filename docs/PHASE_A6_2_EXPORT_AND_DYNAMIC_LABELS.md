# Phase A6.2 — Mathematical Export Fidelity, Dynamic Object Labels, Leader Lines & Save Workflow Clarity (`v1.1.0-rc.3`)

## 1. Root Causes of RC.2 Owner UAT Export Failures
1. **SVG & PNG (`svgExporter.ts` / `pngExporter.ts`)**: Previously passed LaTeX labels through regex `formatReadableMathText(...)`, flattening fractions to `(a)/(b)` and leaving raw commands (`\displaystyle`, `\int_0^1`, `\sum`, nested `\frac`). PNG inherited all SVG flaws because it rasterized the SVG directly.
2. **Hybrid Publication PDF (`pdfExporter.ts`)**: Previously used a handwritten Canvas 2D renderer supporting only single non-nested `\frac{num}{den}`. Complex formulas fell back to `formatReadableMathText`.
3. **TikZ Missing Thai Text (`tikzExporter.ts`)**: Previously emitted only `\IfFontExistsTF{Sarabun}{\setmainfont{Sarabun}}{}`. On systems without `Sarabun` installed (such as standard Windows installations), XeLaTeX silently fell back to Latin Modern Roman (which lacks Thai glyphs), causing Thai text before math formulas to vanish.

## 2. Architecture Implemented in `1.1.0-rc.3`
- **Lazy-Loaded MathJax SVG Export Renderer** (`src/export/mathSvgRenderer.ts` + `src/export/mathSvgLoader.ts`):
  - Pinned `mathjax-full@3.2.2` (Apache-2.0), restricted strictly to `['base', 'ams']` packages (`BaseConfiguration`, `AmsConfiguration`), `SVG({ fontCache: 'none' })`, `liteAdaptor`, and `validateLatexInput` allowlist/denylist.
  - Strictly sanitized output: zero `<foreignObject>`, zero `<script>`, zero event handlers, zero external font URLs, zero `<use>` ID collisions.
  - Lazy-loaded via dynamic `import()` (`dist/assets/mathSvgRenderer-*.js` = 570.52 kB gzip, 0 kB added to initial startup transfer).
- **Standalone SVG & High-DPI PNG**: Embeds self-contained MathJax `<path>` glyph groups baseline-aligned alongside native shaped Thai `<text>` runs. PNG rasterizes at native target DPI (150/300/600/1200 DPI) with `pHYs` metadata.
- **Hybrid Publication PDF**: Retires the handwritten single-fraction renderer; embeds 300/600 DPI transparent label patches rasterized directly from the MathJax SVG markup while keeping all geometry 100% native PDF vectors. Pure Vector ASCII PDF explicitly reports omitted non-ASCII/LaTeX labels with warnings.
- **TikZ / XeLaTeX**: Cross-platform chained `\IfFontExistsTF` Thai font fallback (`TH Sarabun New` → `Sarabun` → `Noto Sans Thai` → `Leelawadee UI` → `Tahoma` → `Angsana New` → `Loma` → `Garuda` → `Norasi`) with `\XeTeXlinebreaklocale "th"`, `inner sep=1.5pt`, `font=\small`, leader lines, and editable raw LaTeX.
- **Object-Color Inheritance, Leader Lines & Dynamic Values**: Implemented in `src/geometry/labels/labelEngine.ts`, `DraggableLabelsOverlay.tsx`, `MathematicalLabelEditor.tsx`, `PropertiesInspector.tsx`, and `exportScene.ts`.
- **Save vs Portable `.thaigeo` UX Clarity**: Updated File menu labels and origin-specific IndexedDB tooltips in `src/components/Header.tsx`.
