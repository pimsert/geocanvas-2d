# Export & Thai/Mathematical Typography Verification (Subphase 7B)

## 1. Export Modes & Honest Capability Matrix

| Format | Geometry Fidelity | ASCII Text | Thai Text (NFC) | LaTeX Math | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Standalone SVG** | 100% Vector (`<line>`, `<circle>`, `<polygon>`, `<path>`) | Native `<text>` | Native UTF-8 NFC `<text>` | Clean Unicode math conversion | Zero `<script>`, zero `foreignObject` |
| **High-DPI PNG** | Rasterized from SVG at 150–1200 DPI | Crisp | Crisp (OS/browser Thai shaper) | Crisp | Real `pHYs` DPI metadata chunk embedded |
| **Pure Vector PDF (`vector_ascii`)** | 100% PDF Vector paths (zero `/Subtype /Image`) | Native Helvetica | Omitted (explicitly counted & warned) | Omitted (explicitly counted & warned) | Actionable pre-export warning shown in UI |
| **Hybrid Publication PDF (`hybrid_labels`)** | 100% PDF Vector paths | Native Helvetica | 300 DPI transparent label-only PNG patches | 300 DPI transparent label-only PNG patches | Never rasterizes whole figure; label patches are non-searchable |
| **TikZ / PGFPlots (`standalone_xelatex`)** | 100% Native TikZ/PGFPlots vector | Native XeLaTeX | Native XeLaTeX (`fontspec`, Sarabun fallback) | Native LaTeX math | Best choice for journal/thesis publication |

## 2. Real XeLaTeX Compilation Suite (Subphase 7B-B8)
- **Compiler**: `C:\Program Files\MiKTeX\miktex\bin\x64\xelatex.exe`
- **Command**: `xelatex -no-shell-escape -interaction=nonstopmode -halt-on-error <file>.tex`
- **Result**: **8/8 PASSED (`exit=0`)**

| # | Generated `.tex` Fixture | Contents | Exit Code | Output PDF Size |
| :---: | :--- | :--- | :---: | :---: |
| 1 | `01_right_triangle_markers.tex` | Right triangle + right-angle marker + dynamic Thai/LaTeX label | `0` | `8,386 bytes` |
| 2 | `02_isosceles_equal_markers.tex` | Isosceles triangle + equal-length ticks + equal-angle arcs | `0` | `6,688 bytes` |
| 3 | `03_parallel_markers.tex` | Parallel lines + double chevron markers + Thai/LaTeX label | `0` | `6,591 bytes` |
| 4 | `04_euler_line.tex` | Euler line ($O, G, H$) + circumcircle | `0` | `4,227 bytes` |
| 5 | `05_nine_point_circle.tex` | Nine-Point Circle + 9 midpoints/feet | `0` | `6,509 bytes` |
| 6 | `06_quadratic_discontinuous.tex` | Discontinuous functions ($1/x$, $\tan x$) without asymptote bridging | `0` | `6,885 bytes` |
| 7 | `07_conics_ellipse_hyperbola.tex` | Ellipse & Hyperbola conics | `0` | `7,214 bytes` |
| 8 | `08_thai_math_typography.tex` | Thai tone marks, fractions, square roots, Greek symbols, vectors | `0` | `13,946 bytes` |

*Note*: System `Sarabun` font was not installed on the Windows test machine; `\IfFontExistsTF{Sarabun}{\setmainfont{Sarabun}}{}` fell back gracefully without failing compilation. For full Thai glyph rendering in XeLaTeX PDFs, users install open-source Sarabun or legally licensed TH Sarabun New locally.
