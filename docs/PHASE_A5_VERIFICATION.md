# ThaiGeo Studio 2D v1.1.0 — Phase A5 Verification Report

- **Hardened A4 Baseline SHA**: `af32aafdb86bf9fe8320a375ada35237ac3a9c7a` (`feat/v1.1-a4-inequality-regions`, Draft PR #13)
- **Phase A5 Branch**: `feat/v1.1-a5-numerical-calculus`
- **Schema**: `GeometryDocument` `schemaVersion: 9` (deterministic migrations `v1–v8 → v9`; `.thaigeo` `fileFormatVersion: 1` and IndexedDB `schemaVersion: 1` unchanged)
- **Dependencies**: Zero new npm dependencies; `npm audit` = 0 vulnerabilities.
- **Counts**: 50 active tools, 50 object kinds (+`numerical_analysis`, `numerical_tangent`, `numerical_intersection`), 53 mathematical commands (+9 numerical commands), 76 interactive demos (+10 Phase A5 demos).

## Automated Verification Summary

| Gate | Scope | Result |
| --- | --- | --- |
| TypeScript (`npm run typecheck`) | Full codebase + tests | PASS (0 errors) |
| ESLint (`npm run lint`) | Full codebase | PASS (0 errors, 0 warnings) |
| Vitest (`npm run test`) | 30 test files, 118 tests (incl. 120 new Phase A5 seeded metamorphic scaling cases; **1,900 total seeded scenarios**) | PASS (118/118) |
| Production Build (`npm run build`) | Vite 8 bundle | PASS |
| Security (`npm audit`) | All dependencies | PASS (0 vulnerabilities) |
| Region Area Accuracy Improvement | Before (A4 draft `32×32`): `maxRelErr = 5.10%` → After (A5 adaptive boundary subdivision `48×48` + depth 3): **`maxRelErr = 0.03155%` (`3.155e-4`)** across Disk, Ellipse, Annulus, Disjoint Disks, Two-Disk Lens | PASS (>160× improvement) |
| Metamorphic Scaling (`seed=20261205`) | 120 seeded cases (`L ~ |s|`, `A ~ s²`) | `maxLenRelErr = 2.867e-12`, `maxAreaRelErr = 5.527e-10` |
| Playwright E2E | 35/35 per browser (33 historical + 2 new Phase A5 workflows) | PASS |
| Real XeLaTeX (`xelatex -no-shell-escape`) | 6 diverse Phase A5 `.tex` figures | PASS (6/6 PDFs compiled) |

## XeLaTeX Compilation Evidence (`xelatex.exe -no-shell-escape`)

1. `a5_fig1_area_between.tex` — exit `0`, PDF `16,863` bytes (Cartesian area between $y=x^2$ and $y=4$ + Thai LaTeX label)
2. `a5_fig2_polar_cardioid_area.tex` — exit `0`, PDF `21,597` bytes (Polar cardioid swept area + polar grid + Thai LaTeX label)
3. `a5_fig3_annulus_region_area.tex` — exit `0`, PDF `16,948` bytes (Annulus with hole + diagonal hatch + numerical area label)
4. `a5_fig4_arc_length_parametric.tex` — exit `0`, PDF `15,714` bytes (Parametric circle arc length + Thai LaTeX label)
5. `a5_fig5_tangent_normal.tex` — exit `0`, PDF `14,662` bytes (Tangent & normal lines to parabola + Thai LaTeX labels)
6. `a5_fig6_advanced_intersections.tex` — exit `0`, PDF `16,394` bytes (Circle & parabola 4 numerical intersections + Thai mixed annotation)

## Known Limitations

- Numerical quadrature, root finding, and adaptive region area are finite-budget floating-point approximations; empirical error estimates are NOT rigorous global symbolic error bounds.
- Improper infinite integrals and integrals across poles are refused with `invalid_domain` / `divergent_or_suspected_divergent` rather than approximated.
- Implicit curve arc length is explicitly disclosed as an approximate clipped polyline length.
- Numerical intersection search operates on the finite viewport domain and does not claim global completeness for arbitrary transcendental equations.
