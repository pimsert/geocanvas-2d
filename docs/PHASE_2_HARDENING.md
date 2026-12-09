# PHASE_2_HARDENING.md — Subphase 3A Independent Audit & Hardening Report

**Audited Baseline**: Branch `phase-2-core-geometry`, Commit `c6f45299a955ad51b4a1215beb5f242fc1f6c4a8`  
**Audit Date**: 2026-12-09

---

## 1. Baseline Verification (A1)
- Working tree clean on `phase-2-core-geometry` with intact ancestry (`c205094` → `4b7d04b` → `e8203a5` → `35f126c` → `c6f4529`).
- `npm run lint`: **PASS** (0 errors, 0 warnings)
- `npm run typecheck`: **PASS** (0 errors)
- `npm run test`: **PASS** (23/23 → expanded to 25/25 with hardening tests)
- `npm run build`: **PASS**

## 2. Dependency Graph & WeakMap Cache Audit (A2)
- **Audit Result**: Every mutation in `documentStore` returns a brand-new immutable `GeometryDocument` object via `Command.apply`/`Command.revert`, guaranteeing that `WeakMap<GeometryDocument, DependencyGraph>` entries never become stale during creation, movement, cascade deletion, undo, or redo.
- **Hardening Added**: Exported `invalidateDependencyGraph(doc)` and added regression tests in `tests/unit/phase2Hardening.test.ts` verifying cache invalidation across create, undo, redo, and explicit invalidation.

## 3. Mathematical Authority & Evaluator-Renderer Parity (A3)
- **Authority Policy**: Pure TypeScript `evaluateDocument()` (`src/geometry/evaluation/evaluator.ts`) is the **sole authoritative mathematical evaluator** for validity, degeneracy classification, and derived numerical values.
- **Renderer Parity**: `JSXGraphAdapter` binds every derived runtime element directly to `this.latestEvals` closures so rendered coordinates cannot diverge from evaluator outputs.
- **Hit-Testing Safety**: Verified in `tests/unit/phase2Hardening.test.ts` that degenerate (`status !== 'defined'`) and hidden (`visible: false`) objects cannot be selected via `hitTestWorld`.

## 4. Generated Polygon Vertices Audit (A4 — Fixed in Phase 3)
- **Finding**: In Phase 2, generated vertices `V_2..V_{n-1}` of `regular_polygon` were rendered as internal JSXGraph auxiliaries and could not be selected or referenced as parents by subsequent constructions.
- **Resolution (Implemented in Schema v3 / Subphase 3B)**: Introduced first-class `polygon_vertex` (`{ kind: 'polygon_vertex', parents: [polygonId], polygonId, vertexIndex }`) objects created atomically with `regular_polygon`. Each generated vertex has a stable document ID, is selectable and usable as a parent for any Phase 2/3 construction, updates dynamically when `p1`/`p2` move, cascade-deletes cleanly with its owning polygon, and round-trips through serialization and undo/redo.

## 5. Security & Lifecycle Regression (A5)
- Confirmed zero reachable user-input paths to JSXGraph `jessiecode.js` (`eval`), `parse: false` + `escapeHtml` on all text annotations, strict Zod numeric/length bounds, full `freeBoard` + listener cleanup under React StrictMode, and zero orphan previews on `Escape`.

## 6. Remote GitHub / Vercel Gate (A6)
- `gh auth status` reports `pimsert` with scopes `gist, read:org, repo` (missing `workflow` scope).
- Per gate policy, no repeated unauthorized pushes were attempted; remote CI and Vercel Preview remain explicitly **PENDING** until the user authorizes `gh auth refresh -s workflow`.
