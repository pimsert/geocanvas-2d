# TEST_STRATEGY.md — Testing & Independent Mathematical Verification Strategy

## 1. Testing Pyramid
| Layer | Tool | Scope | Frequency |
| --- | --- | --- | --- |
| **Static Analysis** | TypeScript (`strict: true`), ESLint | Strict types, hook rules, zero unused/unsafe code | Every commit & CI |
| **Unit Tests** | Vitest (`happy-dom`) | Document serialization, stable IDs, stores, single-transaction drag commands, Undo/Redo, StrictMode lifecycle, DAG, parser | Every commit & CI |
| **Independent Mathematical Tests** | Vitest | Pure TypeScript reference formulas cross-checking geometric invariants, scale-aware tolerances, degenerate & recovery cases | Every commit & CI |
| **E2E Browser Tests** | Playwright (Chromium) | Real pointer clicks/drags, coordinate sync, single-transaction drag, undo/redo, viewport/grid/axes/theme/i18n, responsive viewports | Every PR & CI |
| **Visual Inspection** | Browser Agent / Manual | Desktop (`1440×900`), Laptop (`1280×720`), Tablet (`768×1024`), Mobile (`390×844`) | End of every Phase |

---

## 2. Independent Mathematical Verification Policy
- **Never trust engine-displayed labels alone.** Tests compute independent expected values directly from parent coordinates (e.g., exact circumcenter via perpendicular bisector intersection, projection foot `D = B + ((A-B)·u)u`, normalized dot product `(u·v)/(|u||v|)` with zero-vector guards).
- **Scale-Aware Tolerances**: Apply `EPS_ABS`, `EPS_REL`, `EPS_LEN(L)`, and `EPS_ANG` from `docs/GEOMETRY_MODEL.md` rather than a single fixed epsilon.
- **Degeneracy & Recovery Coverage**: Every dynamic construction suite must test:
  1. Valid non-degenerate configurations (including deterministic seeded random sets).
  2. Collinear / near-collinear / coincident / zero-radius / parallel configurations (must transition to `degenerate`/`undefined` without uncaught exceptions or `NaN` propagation).
  3. Automatic recovery when parent points return to valid configurations.

---

## 3. Playwright Viewport Matrix
Every phase E2E suite verifies usability and layout integrity across:
- **Desktop**: `1440 × 900`
- **Laptop**: `1280 × 720`
- **Tablet**: `768 × 1024`
- **Mobile**: `390 × 844`

---

- **Phase 2 Core Geometry Coverage**: `tests/mathematics/phase2Invariants.test.ts` (C1–C4, C6 seeded randomized scales `1e-4`, `1`, `1e4`, `1e5` offset), `tests/unit/phase2GraphAndTools.test.ts` (C5 DAG, migration, cascade delete + undo, atomic tool FSM), and `tests/e2e/phase2.spec.ts` (17 real browser workflows including touch tap on `390×844`).

---

## 4. Non-Negotiable QA Rules
- Never relax assertions to hide a real defect.
- Report measured performance timings separately from target goals, alongside exact test environment specs.
- Report all actual command outputs, pass/fail counts, and known limitations honestly.
