# ThaiGeo Studio 2D v1.1.0 — Phase A4 Verification Report

- **Branch**: `feat/v1.1-a4-inequality-regions` (branched from Hardened A3 `7542a70f617fe9ae2cbb2220bc7cee1dea5b50b2`)
- **Schema**: `GeometryDocument` `schemaVersion: 8` (deterministic migrations `v1–v7 → v8`; `.thaigeo` `fileFormatVersion: 1` and IndexedDB `schemaVersion: 1` unchanged)
- **Dependencies**: Zero new npm dependencies added; `npm audit` = 0 vulnerabilities.
- **Counts**: 50 active tools, 47 object kinds, 44 mathematical commands, 66 interactive demos (14 new Phase A4 demos).

## Automated Verification Summary

| Gate | Scope | Result |
| --- | --- | --- |
| TypeScript (`npm run typecheck`) | Full codebase + tests | PASS (0 errors) |
| ESLint (`npm run lint`) | Full codebase | PASS (0 errors, 0 warnings) |
| Vitest (`npm run test`) | 28 test files, 107 tests (incl. 120 new Phase A4 seeded metamorphic cases; 1,780 total seeded scenarios) | PASS (107/107) |
| Production Build (`npm run build`) | Vite 8 bundle | PASS |
| Playwright Chromium E2E | 33/33 tests (31 historical + 2 new Phase A4 workflows) | PASS (33/33) |
| Real XeLaTeX (`xelatex -no-shell-escape`) | 6 diverse Phase A4 `.tex` figures (annulus, mixed solid/dashed crosshatch, disconnected union, LP grid, chained parabola, owner LaTeX+Thai draggable-label figure) | PASS (6/6 PDFs compiled) |
| Security (`npm audit`) | All dependencies | PASS (0 vulnerabilities) |

## XeLaTeX Compilation Evidence (`xelatex.exe -no-shell-escape`)

1. `a4_fig1_annulus_hatch.tex` — exit `0`, PDF `17,464` bytes (hole + diagonal hatch + Thai/LaTeX label)
2. `a4_fig2_mixed_boundary_crosshatch.tex` — exit `0`, PDF `6,386` bytes (solid + dashed boundary + crosshatch)
3. `a4_fig3_disconnected_union.tex` — exit `0`, PDF `4,656` bytes (disconnected OR union + horizontal hatch)
4. `a4_fig4_lp_feasible_grid.tex` — exit `0`, PDF `14,148` bytes (4-constraint LP system + grid hatch + Thai label)
5. `a4_fig5_parabola_chained.tex` — exit `0`, PDF `4,105` bytes (`x^2 <= y <= 4` + vertical hatch)
6. `a4_fig6_publication_latex_labels.tex` — exit `0`, PDF `23,241` bytes (`$a_1$`, `$f(x)=x^2+3x+5$`, `$\frac{ax+b}{\sin x}$`, `จุดศูนย์กลาง $O=(0,0)$`, `พื้นที่ $A=\pi r^2$`, manual `shift={...}`)

## Known Limitations

- Marching Squares region extraction is finite-grid numerical sampling; zero-area sets (e.g., $x^2+y^2 \le 0$) and sub-grid slivers are explicitly disclosed via warnings rather than claimed as symbolic proofs.
- Pure Vector ASCII PDF mode continues to omit non-ASCII Thai/math labels with explicit warnings; Hybrid Publication PDF or XeLaTeX/TikZ is recommended for Thai + LaTeX publication output.
