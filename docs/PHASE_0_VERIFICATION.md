# PHASE_0_VERIFICATION.md — Independent Phase 0 Verification Report

**Branch**: `phase-0-architecture`  
**Baseline Commit**: `02a6934`  
**Verification Date**: 2026-12-09  
**Environment**: Windows 11, Node.js `v22.20.0`, Chromium (via Antigravity Browser Agent), JSXGraph `1.14.4`

---

## 1. Repository & Dependency Audit Findings (A1–A2)
- **Git Baseline**: Clean working tree on `phase-0-architecture` at commit `02a6934`; all 10 required docs and `poc/index.html` present.
- **High-Severity Dependency Findings Resolved**:
  1. `typescript@7.0.2` (initial Phase 0 audit) conflicts with `typescript-eslint@8.75.0` peer requirement (`>=4.8.4 <6.1.0`). **Fix**: Pinned `typescript@5.9.3` in `docs/ENGINE_DECISIONS.md` and `docs/LICENSE_AUDIT.md`.
  2. `jsdom@31.0.1` requires Node `^22.22.2`, exceeding local Node `22.20.0`. **Fix**: Selected `happy-dom@21.0.4` (`node >=20.0.0`).
  3. Added `THIRD_PARTY_NOTICES.md` preserving JSXGraph's MIT copyright notice and all core dependency notices.

---

## 2. Numerical Tolerance & Dynamic Identity Hardening (A3–A4)
- Replaced single fixed `EPS_DET = 1e-8` with a layered, scale-aware tolerance model (`EPS_ABS = 1e-12`, `EPS_REL = 1e-9`, `EPS_LEN(L)`, `EPS_ANG = 1e-8 rad`, `EPS_DEG(L)`, and screen-space `HIT_PX`) in `docs/GEOMETRY_MODEL.md`.
- Explicitly documented zero-length vector guards, degenerate case behaviors (coincident points, collinear/near-collinear, parallel/near-parallel, tangent/disjoint/coincident/zero-radius circles, extreme `1e-5` / `1e6` scales), and the mathematical limitation that `branchIndex` alone does not guarantee continuous intersection identity through tangency.

---

## 3. Independent Proof of Concept Verification (`poc/index.html`, A5)

All checks ran against `http://127.0.0.1:4174/` with **0 console errors** and **0 uncaught page errors**. Independent reference values (`ΔO_ref`, `ΔD_ref`, `d(D, BC)`) were computed using pure analytical formulas separate from JSXGraph.

### 3.1 Initial Configuration
- `A = (-3, -1)`, `B = (4, -2)`, `C = (1, 3)`
- Circumcenter `O = (0.625, -0.625)` → `|OA| = |OB| = |OC| = 3.644344934`, `maxΔR = 4.44e-16`, `ΔO_ref = 0.00e+0` (**PASS**)
- Altitude Foot `D = (1.7058823529411762, 1.8235294117647063)` → `|û·v̂| = 1.52e-16`, `∠(p, BC) = 90.000000°`, `d(D, BC) = 0.00e+0`, `ΔD_ref = 4.97e-16` (**PASS**)

### 3.2 Real Mouse Drag on Vertex `A`
- Dragged vertex `A` in viewport from `(287.5, 490)` to `(367.5, 400)`:
- `A = (-1.608695652173913, 0.5652173913043478)`, `B = (4, -2)`, `C = (1, 3)`
- `O = (1.4697138610182086, -0.11817168338907486)` → `|OA| = |OB| = |OC| = 3.153351512`, `maxΔR = 0.00e+0`, `ΔO_ref = 2.86e-16` (**PASS**)
- `D = (1.383631713554987, 2.3606138107416883)` → `|û·v̂| = 0.00e+0`, `∠(p, BC) = 90.000000°`, `d(D, BC) = 3.05e-16`, `ΔD_ref = 4.44e-16` (**PASS**)

### 3.3 Exact Collinear & Near-Collinear Degeneracy Tests
- **Exact Collinear** (`A = (2.5, 0.5)` on midpoint of `BC`): `sinθ = 0.000e+0` → `STATE: DEGENERATE (SAFE)`, `circumcircle` and `O` safely hidden; altitude foot `D = (2.4999999999999996, 0.5000000000000007)` remained valid (`∠(p, BC) = 90.000000°`, `d(D, BC) = 1.52e-16`).
- **Near-Collinear** (`A = (2.5, 0.5000000001)`): `sinθ = 3.529e-11 <= EPS_ANG` → `STATE: DEGENERATE (SAFE)`.
- **Key Empirical Finding**: Under exact and near-collinear inputs, raw JSXGraph `circumcenter` returned a spurious finite coordinate `(21.25, 12.75)` rather than `NaN`. Our independent scale-aware predicate caught both cases cleanly—confirming the architectural requirement to validate degeneracies independently of raw JSXGraph outputs.

### 3.4 Recovery After Degeneracy (`Reset △ABC`)
- Restored `A = (-3, -1)`, `O = (0.625, -0.625)` (`maxΔR = 4.44e-16`, `ΔO_ref = 0.00e+0`), `D = (1.7058823529411762, 1.8235294117647063)` (`d(D, BC) = 0.00e+0`), `#overall-status = INVARIANTS: PASS` (**PASS**).

---

## 4. Phase 0 Exit Gate Verdict
**PASS** — Zero Critical or High unresolved issues. Ready to branch `phase-1-foundation` from hardened `phase-0-architecture`.
