# PHASE_3_HARDENING.md — Subphase 4A Independent Audit & Hardening Report

**Audited Baseline**: Branch `phase-3-dynamic-construction`, Commit `ab73fd03185b1c04c8b0f8c2c83f3d7734973680`  
**Audit Date**: 2026-12-10

---

## 1. Repository Baseline & Regression Audit (A1)
- Clean working tree on `phase-3-dynamic-construction`; full ancestry intact from Phase 0 (`c205094`) through Phase 3 (`ab73fd0`).
- All 29 active tools verified in `Toolbar.tsx` and `ToolController.ts`.
- Verified previous-phase test diffs (`phase1.spec.ts`, `phase2.spec.ts`, `phase2GraphAndTools.test.ts`): only updated expected enabled state for tools activated in Phase 3 (`tool-perpendicular`) and updated object counts for regular pentagon's new first-class `polygon_vertex` children (3 → 6); **zero mathematical assertions weakened**.

## 2. Critical Fix — Intersection Branch Identity Before Domain Filtering (A2)
- **Defect Identified**: In `intersectLinearCircle`, roots `s1 < s2` were previously pushed into a compacted `valid[]` array after segment/ray domain filtering, so if root 0 exited the segment domain while root 1 stayed inside, `branchIndex: 0` inherited root 1's position.
- **Fix Applied**: Added fixed-slot `branches: [Vec2 | null, Vec2 | null]` to `IntersectionResult` (`src/geometry/constructions/intersections.ts`), assigning `s1` strictly to slot `0` and `s2` strictly to slot `1` **before** domain filtering, and updated `evaluator.ts` to read `res.branches[def.branchIndex]` directly.
- **Verification**: Added independent regression tests in `tests/unit/phase3Hardening.test.ts` proving `ix0` becomes `undefined` while `ix1` keeps its identity at `(3, 0)` when `A` moves from `(-5, 0)` to `(0, 0)`, and `ix0` recovers cleanly at `(-3, 0)` when `A` returns.

## 3. Exact 540 Phase 3 Randomized Scenario Statistics (A3)
- Seed `2026120903`, `total = 540`, `failed = 0`, `excluded = 0`:
  - **Triangle Centers & Euler Line (180)**: `168` valid, `12` near-collinear degenerate (`i % 15 === 0`), `0` invalid, max normalized Euler residual `< 1e-6`.
  - **Intersections (180)**: line-line (60: `50` intersecting, `10` exact parallel), line-circle (60), circle-circle (60) — all valid points satisfied line/circle equations within `< 1e-8`; all non-intersecting/parallel cases classified cleanly.
  - **Tangents / Perp / Parallel / Projection (180)**: `180` valid, `0` degenerate, max normalized orthogonality/parallelism residual `< 1e-8`.

## 4. Evaluator-vs-Renderer Parity (A4)
- Verified in `tests/unit/phase3Hardening.test.ts` that rendered `JSXGraphAdapter` hit-test positions for `O`, `G`, `H` match pure `evaluateDocument()` coordinates before and after theme switches without recreating the board.

## 5. GitHub & Vercel Status (A5)
- `gh auth status` still shows scopes `gist, read:org, repo` (missing `workflow`).
- Exact user command required: `gh auth refresh -h github.com -s workflow` followed by pushing `phase-1-foundation`, `phase-2-core-geometry`, `phase-3-dynamic-construction`.
- Remote verification remains explicitly **PENDING**.
