# Mathematical Label Rendering Architecture

## Board Display vs Publication Export
- **Interactive Board (`DraggableLabelsOverlay.tsx`)**: Uses locally bundled KaTeX (`0.19.1`) with strict `validateAnnotationContent` allowlist/denylist for 60 FPS interactive dragging and live editing.
- **Standalone SVG, High-DPI PNG & Hybrid Publication PDF (`mathSvgRenderer.ts` / `mathSvgLoader.ts`)**: Uses lazy-loaded `mathjax-full@3.2.2` (`TeX({ packages: ['base', 'ams'] })` + `SVG({ fontCache: 'none' })`) to emit 100% self-contained SVG `<path>` glyph outlines aligned to the mathematical baseline alongside shaped Thai `<text>` elements.
- **TikZ / XeLaTeX (`tikzExporter.ts`)**: Preserves raw editable LaTeX formulas and emits a cross-platform chained `\IfFontExistsTF` Thai font fallback cascade so Thai annotations compile visibly on Windows, macOS, and Linux.

## Security Guarantees
- Input length capped at `MAX_LATEX_INPUT_LENGTH = 500`, validated through `ALLOWED_LATEX_COMMANDS` and `FORBIDDEN_LATEX_COMMANDS`.
- `maxMacros = 128`, `maxBuffer = 4096`.
- Output SVG is sanitized to reject `<script>`, `<foreignObject>`, `on*=`, and external `http(s):` / `javascript:` URIs.
- Local-only operation: zero external network requests.
