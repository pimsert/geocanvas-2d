# Phase A6.1 — Owner UAT Corrections (`v1.1.0-rc.2`)

## Summary of Owner UAT Findings & Fixes

1. **A6.1A — Angular / Polygonal 4-Point Parabolas**:
   - *Root Cause*: `sampleGeneralConic` in `src/geometry/constructions/generalConic.ts` spread a fixed small uniform sample count over an oversized parameter range `uMax = max(sqrt(4p*maxDist), maxDist)`, leaving only ~9 points inside the visible viewport for narrow parabolas; `tikzExporter.ts` further subsampled curves to 80 points.
   - *Fix*: Replaced fixed uniform sampling with **viewport-aware adaptive chord-error recursive subdivision** (`adaptiveSampleParametric`) using tight viewport-projected local parameter intervals (anchored at the vertex $u=0$), target chord error `0.25 px` (`maxDepth = 11`, `maxPoints = 900` per branch), disjoint hyperbola branches, and raised TikZ curve vertex cap to `260` with `line join=round`.
   - *Verification*: Narrow parabola $y = 4x^2$ ($p = 0.0625$) and 4-point rotated parabolas achieve `< 0.5 px` screen-space chord error and $< 10^{-7}$ normalized equation residual; confirmed visually in live Chromium screenshot and compiled XeLaTeX PDF (`uat_bprime_fraction_and_smooth_parabola.pdf`, 13,422 bytes).

2. **A6.1B — Simplified GeoGebra-Style Mathematical Label UX**:
   - *Root Cause*: `PropertiesInspector.tsx` showed a top-level `ชื่อป้ายกำกับ` input that renamed `obj.name` alongside a separate `MathematicalLabelEditor` requiring manual 6-mode dropdown selection and an `Apply Label` click.
   - *Fix*: Replaced with **one unambiguous primary field** (`ป้ายชื่อที่แสดงบนกราฟ` / `Displayed label`, `label-caption-input`) that automatically infers plain text vs `$...$` LaTeX vs mixed Thai/LaTeX (`inferDisplayLabelMode`), renders live validated KaTeX preview, commits on `Enter` / `blur`, cancels on `Escape`, and preserves the mathematical reference name (`B'`) in a read-only header pill. Reference renaming (`inspector-name-input`) and advanced positioning/mode controls live in collapsible Advanced `<details>` sections.

3. **A6.1C–F — Unified Display-Label Resolution & Transformed `B'` → `$\frac{A}{B}$` Export Fix**:
   - *Root Cause*: `src/export/exportScene.ts` omitted `resolveObjectLabelContent` and `resolveEffectiveLabelOffset` when emitting `transformed_object` points (such as `B'`) and `conic_feature` points, causing `labelText` to be `undefined` and exporters to fall back to `pt.name` (`B'`).
   - *Fix*: Unified all point emission paths (`isPointKind`, `transformed_object` point, `conic_feature` point) through `pushResolvedPoint(...)`, deduplicated non-point custom label emission via `emittedCustomLabelIds`, and upgraded Hybrid Publication PDF `rasterizeLabelPatch` to draw genuine stacked fractions (`\frac{num}{den}`) on 300 DPI transparent label patches.
   - *Verification*: End-to-end Playwright UAT (`tests/e2e/phaseA61UatCorrections.spec.ts`) and unit/export regression (`tests/mathematics/phaseA61SmoothConicsAndLabels.test.ts`) confirm `B'` displays $\frac{A}{B}$ on the board, preserves reference name `B'`, exports `{$\\frac{A}{B}$}` with exact manual shift in TikZ, compiles cleanly with `xelatex -no-shell-escape -halt-on-error`, and renders visually in PDF/SVG.
