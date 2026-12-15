# ThaiGeo Studio 2D — Phase A5.1 Verification Report

## Scope
Phase A5.1 implements five owner-requested improvements on branch `feat/v1.1-a5.1-user-feedback` (branched from verified Phase A5 commit `fba078a8fd31ccd9464324d81636a750d2d80f7f`):

1. **A5.1A — General Conic Through Five Points (`conic_five_points`, `ConicThrough5`)**: Hartley centroid/RMS normalization + rank-revealing Householder QR with column pivoting on the $5 \times 6$ design matrix (no $M^T M$, no $F=1$ assumption), residual verification, and full A1 `analyzeGeneralConic` classification.
2. **A5.1B — General Rotated Parabola Through Four Points (`parabola_four_points`, `ParabolaThrough4`)**: 2D nullspace conic pencil via Householder QR + projective $[s:t]$ parabolic discriminant solver ($B^2 - 4AC = 0$), strict filtering to nondegenerate parabolas (`classification === 'parabola'`), explicit `two_parabolas` / `one_parabola` / `degenerate_only` (parallelogram/rectangle) / `no_parabola` classification, and Inspector branch switcher (`branchIndex: 0 | 1`).
3. **A5.1C — Transformation Interoperability (Mandatory Release Blocker)**: Recursive `resolveEffectiveShapeKind` / `isEffectivePoint` / `isEffectiveLinear` / `isEffectiveCircle` / `isEffectivePolygon` wired through `toolController.ts` and `commandRegistry.ts`, enabling `Intersect` and geometric tools/commands on dilated, translated, rotated, reflected, and nested transformed objects, with explicit negative-scale and zero-scale (`zero_scale_dilation`) handling.
4. **A5.1D — Grouped Categorized Toolbar**: Compact single-row 12-category dropdown toolbar with last-used tool memory per group, Thai & English tool search, keyboard Escape dismissal, and ARIA menu semantics.
5. **A5.1E — Square Cartesian Grid Correction (Mandatory Release Blocker)**: Unified `computeSharedSquareGridStep` (`{1, 2, 5} × 10^k`) applied identically to X and Y axis ticks (`insertTicks: false, ticksDistance: step, minorTicks: 0`) and JSXGraph `majorStep: [step, step]` across mount, zoom, pan, reset, resize, and sidebar collapse/expand, plus matching square-grid export in SVG, PDF, and TikZ.

## Quantitative Verification Summary (Local Gate)
- **Schema / Format**: `GeometryDocument` schema `v10` (deterministic migration `v1–v9 → v10`), `.thaigeo` `fileFormatVersion 1`, IndexedDB `schemaVersion 1`.
- **Capabilities**: `52` active object kinds, `55` mathematical commands (`+ConicThrough5`, `+ParabolaThrough4`), `79` interactive demos (`+3`: Demos 77–79), `0` new npm dependencies.
- **TypeScript (`npm.cmd run typecheck`)**: PASS (0 errors).
- **ESLint (`npm.cmd run lint`)**: PASS (0 errors, 0 warnings).
- **Production Build (`npm.cmd run build`)**: PASS.
- **Dependency Audit (`npm.cmd audit --audit-level=moderate`)**: PASS (`0` vulnerabilities).
- **Vitest (`npm.cmd run test`)**: **32/32 test files, 132/132 tests PASS** (including 1,960 seeded mathematical/metamorphic scenarios across Phases 3–A5.1, with 60 new 5-point conic rigid/scale invariance cases).
- **Playwright Chromium E2E**: **38/38 tests PASS** (all 35 historical E2E tests exercising the new grouped toolbar + 3 new Phase A5.1 E2E tests verifying grouped toolbar/search, strictly square Cartesian grid across zoom/reset/sidebar collapse, and `ConicThrough5` / `ParabolaThrough4` / dilated-circle `Intersect`).
- **Real XeLaTeX Compilation (`xelatex.exe -no-shell-escape`)**: **3/3 new figures compiled cleanly**:
  - `demo-conic-5-points.pdf` (4,666 bytes)
  - `demo-parabola-4-points.pdf` (3,806 bytes)
  - `demo-dilated-circle-intersect.pdf` (4,909 bytes)
