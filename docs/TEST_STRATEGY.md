# TEST_STRATEGY.md — Testing & Mathematical Verification Strategy

## 1. Testing Pyramid for Dynamic Geometry
Dynamic geometry software fails in two distinct ways: **UI/state regressions** and **silent mathematical inaccuracies**. ThaiGeo Studio tests both at every phase.

| Layer | Tool | Scope | Run Frequency |
| --- | --- | --- | --- |
| **Static Analysis** | TypeScript (`strict`), ESLint | Type safety, unused vars, hook rules, no `any` leaks | Every commit & CI |
| **Unit Tests** | Vitest | DAG topological sort, cycle detection, Undo/Redo stack, Zod schemas, migrations, safe math parser | Every commit & CI |
| **Mathematical Invariant Tests** | Vitest | Deterministic & seeded-random tests over valid and near-degenerate Euclidean constructions | Every commit & CI (Phase 2+) |
| **E2E Browser Tests** | Playwright | Real pointer clicks, dragging parent points, verifying live coordinate/measurement updates, reload recovery, exports | Every PR & CI |
| **Visual & Manual Audit** | Browser Agent / Manual | Responsive layout, Thai typography, dark/light themes, exported file inspection | End of every Phase |

---

## 2. Mathematical Invariants to Verify (Phases 2–4)
All randomized mathematical tests MUST use a **deterministic PRNG seed** so failures are 100% reproducible in CI.

- **Perpendicularity**: Normalized dot product `|(u · v) / (|u||v|)| < 1e-8`.
- **Parallelism**: Normalized 2D cross product `|(u × v) / (|u||v|)| < 1e-8`.
- **Circumcenter `O` & Circumcircle**: `|OA - OB| < 1e-7` and `|OB - OC| < 1e-7` across non-degenerate triangles.
- **Incenter `I` & Incircle**: Equal perpendicular distances `d(I, AB) = d(I, BC) = d(I, CA)` within `1e-7`.
- **Centroid `G`**: `G = ((A + B + C) / 3)` within `1e-9`.
- **Orthocenter `H`**: Concurrency of all three altitudes (`AH ⊥ BC`, `BH ⊥ AC`, `CH ⊥ AB`).
- **Euler Line**: Collinearity of `O, G, H` and division ratio `|GH| / |OG| = 2.0` (within `1e-6`) for non-equilateral, non-degenerate triangles.
- **Nine-Point Circle**: Midpoints of sides, feet of altitudes, and midpoints from vertices to `H` all lie equidistant from the nine-point center `N = (O + H)/2`.
- **Degeneracy Recovery**: Moving `A, B, C` to collinear positions produces `undefined`/`degenerate` without exceptions, and moving `A` away restores all valid invariants.

---

## 3. Playwright E2E Verification Rules
- Never rely solely on static screenshots or DOM existence checks.
- Every geometry phase MUST include Playwright tests that:
  1. Construct shapes via actual toolbar clicks and canvas clicks.
  2. Drag a parent point across the canvas using mouse events.
  3. Assert that dependent measurements in the UI update numerically and match expected geometric values.
  4. Assert zero `pageerror` / uncaught console errors.

---

## 4. Non-Negotiable Test Policy
- Never weaken or delete an assertion to make a failing test pass.
- Report exact command outputs and pass/fail counts at the end of every phase.
