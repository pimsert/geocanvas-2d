# Academic Export Verification (v1.1.0-rc.1)

## Verified Export Pipeline
All export formats consume the unified pure-math `ExportScene` (`src/export/exportScene.ts`) built directly from `evaluateDocument(doc, {}, bounds)` with equal-aspect `fitBoundsToAspect` bounds and shared square grid step `computeSharedSquareGridStep`.

## Format Verification Matrix
| Format | Module | Verified Characteristics |
| --- | --- | --- |
| **Standalone SVG** | `src/export/svgExporter.ts` | Self-contained XML, zero JS/event handlers, square Cartesian grid (`layer-grid`), vector regions/hatches, mathematical labels, 5-pt conic & 4-pt parabola polylines |
| **High-DPI PNG** | `src/export/pngExporter.ts` | 150 / 300 / 600 / 1200 DPI within canvas pixel budget, embedded PNG `pHYs` physical DPI chunk, transparent or solid background |
| **Pure Vector ASCII PDF** | `src/export/pdfExporter.ts` | Direct jsPDF vector drawing commands (`vectorPrimitiveCount > 0`), zero `/Subtype /Image`, shared square grid, explicit count & warning for omitted non-ASCII labels |
| **Hybrid Publication PDF** | `src/export/pdfExporter.ts` | 100% vector geometry + 300 DPI transparent label-only patches for Thai/LaTeX labels |
| **Native TikZ / XeLaTeX** | `src/export/tikzExporter.ts` | Editable `\begin{tikzpicture}`, `grid[step=...]`, vector fills/hatches, native LaTeX math `$...$`, UTF-8 Thai fontspec preamble (zero proprietary fonts redistributed) |


## Phase A6.1 Export Fidelity Addendum (`v1.1.0-rc.2`)
- Unified point label resolution (`pushResolvedPoint`) ensures `transformed_object` points (e.g., `B'` displaying `$\frac{A}{B}$`) and `conic_feature` points preserve custom captions and manual offsets across TikZ, SVG, Hybrid PDF, and PNG.
- Hybrid Publication PDF `rasterizeLabelPatch` renders stacked mathematical fractions (`\frac{num}{den}`) at 300 DPI.
- TikZ curve export preserves up to 260 adaptively sampled vertices per segment with `line join=round`.
- Confirmed end-to-end UI TikZ export & XeLaTeX compilation (`uat_bprime_fraction_and_smooth_parabola.pdf`, 13,422 bytes).


## Phase A6.2 (`1.1.0-rc.3`) — MathJax SVG Export Fidelity, Dynamic Labels, Leader Lines & Thai TikZ Fallback
- **Lazy-Loaded MathJax SVG Renderer** (`mathjax-full@3.2.2`, Apache-2.0, `base` + `ams`, `fontCache: 'none'`): All 10 mandatory owner formulas (including nested fractions, radicals, integrals, summations, vectors, and mixed Thai+LaTeX) export to self-contained SVG `<path>` glyphs with zero raw LaTeX commands and zero `<foreignObject>`.
- **High-DPI PNG & Hybrid Publication PDF**: Reuse the MathJax SVG glyph pipeline natively (no handwritten single-fraction renderer; no low-res upscaling).
- **TikZ / XeLaTeX**: Cross-platform chained `\IfFontExistsTF` Thai font fallback (`TH Sarabun New` → `Sarabun` → `Noto Sans Thai` → `Leelawadee UI` → `Tahoma` → `Angsana New` → `Loma` → `Garuda` → `Norasi`) verified visually with Thai words visible before math formulas.
