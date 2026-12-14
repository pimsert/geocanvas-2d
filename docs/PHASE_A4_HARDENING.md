# ThaiGeo Studio 2D v1.1.0 — Phase A4 Independent Audit & Hardening (A5A)

## 1. Baseline Verified
- **Branch**: `feat/v1.1-a4-inequality-regions` (pre-hardening SHA `3d2b296a36f95c74ba87f02d34477891356c4341`)
- **Stacked Draft PRs #10–#13**: All open, properly chained, zero conflicts.
- **Private Reference (`quadric-surfaces-3d`)**: Verified untouched at `a8f42c3ff24d40a8ba2548194a99949eb468fe9d`.

## 2. Label & Free Mathematical Text Audit (A5A.1)
- Verified `labelEngine.ts`, `DraggableLabelsOverlay.tsx`, `MathematicalLabelEditor.tsx`, `latexSafety.ts`, and `text_annotation` (`tool-text`).
- Confirmed Free Mathematical Text workflow (`text_annotation` with `plain` / `latex` / `mixed` modes, safe KaTeX `trust: false`, and inspector editing) is present and uses the single unified annotation pipeline.
- Confirmed owner examples (`$a_1$`, `$f(x)=x^2+3x+5$`, `$\frac{ax+b}{\sin x}$`, `จุดศูนย์กลาง $O=(0,0)$`, `พื้นที่ $A=\pi r^2$`) render safely and never alter internal object `id` or `name`.

## 3. TikZ Label Offset Physical Unit Hardening (A5A.2)
- **Finding**: Phase A4 used `0.75` (`72 / 96`, PDF big points `bp`) while emitting TeX `pt` (`1/72.27 in`), introducing a `0.375%` systematic unit mismatch.
- **Fix**: Exported exact `CSS_PX_TO_TEX_PT = 72.27 / 96` (`0.7528125`) in `src/export/tikzExporter.ts` and formatted shifts to 2 decimal places (`shift={(oxPt pt, oyPt pt)}`), preserving `+Y` up orientation consistently between screen overlay (`labelOffsetY`) and TikZ.

## 4. Region Correctness & 5.10% Area Error Investigation (A5A.3–A5A.4)
- **Root Cause of `maxRelAreaErr = 0.0510`**: The 120-case seeded disk suite in `phaseA4RegionsAndLabels.test.ts` evaluated `quality: 'draft'` (`32×32` grid over `[-6, 6]×[-6, 6]`, cell width `h = 0.375`) on disks with radius down to `r = 1.0`. Polygonal chord discretization error scales as $O((h/r)^2)$, producing up to ~5% error at draft resolution.
- **Resolution Architecture (Phase A5F)**: Keep interactive rendering fast (`32×32` / `48×48` / `72×72`), and introduce a separate **measurement-quality adaptive boundary-cell subdivision** estimator (`measureInequalityRegionArea`) in Phase A5F that subdivides mixed boundary cells to reduce reference disk/ellipse/annulus/lens relative error below `0.1%` without slowing down interactive dragging.
- **Domain Semantics**: Confirmed `intersection` (`AND`) never shades cells where any constraint is undefined, `union` (`OR`) evaluates over defined constraints, and active boundaries exclude artificial viewport clip edges.
