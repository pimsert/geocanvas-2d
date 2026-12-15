# XeLaTeX Full Recompilation & Visual Verification (v1.1.0-rc.1)

## Compilation Command
All 35 representative standalone `.tex` figures across `v1.0.0` and Phases A1–A5.1 were emitted directly from the production TikZ exporter and compiled locally with MiKTeX XeLaTeX:

```bash
xelatex -no-shell-escape -halt-on-error -interaction=nonstopmode <figure>.tex
```

*(Note: Local Windows MiKTeX substitutes `Tahoma` for `Sarabun` when `Sarabun` is not installed system-wide; no proprietary fonts are redistributed in the repository.)*

## Recompilation Results: **35 / 35 PASSED (0 Failed)**

| Phase | Figures | Status | Representative Sizes |
| --- | --- | --- | --- |
| `v1.0.0` (Phase 7) | 8 figures (`01_right_triangle_markers` .. `08_thai_math_typography`) | **8/8 PASS** | 4,259 – 26,277 bytes |
| Phase A1 (General Conics) | 4 figures (`demo-a1-dynamic-conic`, `rotated-ellipse`, `rotated-hyperbola`, `rotated-parabola`) | **4/4 PASS** | 17,853 – 20,437 bytes |
| Phase A2 (Polar Curves) | 4 figures (`demo-a2-cardioid`, `lemniscate`, `rose-odd`, `slider-rose`) | **4/4 PASS** | 20,535 – 22,280 bytes |
| Phase A3 (Implicit Curves) | 4 figures (`demo-a3-cassini`, `cusp`, `disconnected`, `folium`) | **4/4 PASS** | 16,677 – 17,103 bytes |
| Phase A4 (Regions & Labels) | 6 figures (`a4_fig1_annulus_hatch` .. `a4_fig6_publication_latex_labels`) | **6/6 PASS** | 3,976 – 21,856 bytes |
| Phase A5 (Numerical Calculus) | 6 figures (`a5_fig1_area_between` .. `a5_fig6_advanced_intersections`) | **6/6 PASS** | 13,742 – 21,316 bytes |
| Phase A5.1 (Conic-Through-Points & Dilated Intersect) | 3 figures (`demo-conic-5-points`, `demo-parabola-4-points`, `demo-dilated-circle-intersect`) | **3/3 PASS** | 3,805 – 4,910 bytes |

## Visual Inspection Notes
- `demo-parabola-4-points.pdf`: Visually confirmed square grid, rotated parabola passing cleanly through $A, B, C, D$.
- `demo-dilated-circle-intersect.pdf`: Visually confirmed square grid, concentric dashed/solid dilated circles remaining circular, and intersection points $I_1, I_2$ accurately placed on the dilated circle.
- `a4_fig6_publication_latex_labels.pdf`: Visually confirmed crisp LaTeX rendering of `$a_1$`, `$f(x) = x^2 + 3x + 5$`, and `$\frac{ax+b}{\sin x}$` with hatched disk and square grid.
