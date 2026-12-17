# Full Requirements Traceability Audit (Phases 0–7)

| Phase | Core Requirement | Status | Verification Evidence |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Research, JSXGraph PoC, scale-aware tolerances, license audit | Implemented & Verified | `tests/mathematics/tolerances.test.ts`, `docs/PHASE_0_VERIFICATION.md`, `THIRD_PARTY_NOTICES.md` |
| **Phase 1** | React + TS + Vite + JSXGraphAdapter + Stores + Drag Transaction + CI/Vercel | Implemented & Verified | `tests/unit/documentAndStores.test.ts`, `tests/unit/boardLifecycle.test.tsx`, `tests/e2e/phase1.spec.ts` |
| **Phase 2** | 13 core object kinds, DAG dependency graph, multi-step ToolController, cascade delete | Implemented & Verified | `tests/unit/phase2GraphAndTools.test.ts`, `tests/mathematics/phase2Invariants.test.ts`, `tests/unit/phase2Hardening.test.ts`, `tests/e2e/phase2.spec.ts` |
| **Phase 3** | Intersections (fixed-slot branch identity), derived constructions, triangle centers, Euler/Nine-Point | Implemented & Verified | `tests/unit/phase3Constructions.test.ts`, `tests/mathematics/phase3Theorems.test.ts` (540 seeded scenarios), `tests/unit/phase3Hardening.test.ts`, `tests/e2e/phase3.spec.ts` |
| **Phase 4** | Measurements, transforms, sliders/animation, safe AST expression engine, functions/conics, Command Bar | Implemented & Verified | `tests/mathematics/phase4Math.test.ts` (520 seeded scenarios), `tests/unit/phase4ParserSecurity.test.ts`, `tests/unit/phase4Hardening.test.ts`, `tests/e2e/phase4.spec.ts` |
| **Phase 5** | `.thaigeo` v1 format, untrusted import validation, Dexie IndexedDB, autosave, recovery, conflict, groups/clone | Implemented & Verified | `tests/unit/phase5PersistenceSecurity.test.ts`, `tests/unit/phase5Hardening.test.ts`, `tests/e2e/phase5.spec.ts` |
| **Phase 6** | KaTeX typography, 4 academic markers, Construction Protocol playback, Presentation mode, SVG/PNG/PDF/TikZ | Implemented & Verified | `tests/unit/phase6AcademicExport.test.ts`, `tests/unit/phase6Hardening.test.ts`, `tests/e2e/phase6.spec.ts` |
| **Phase 7** | LaTeX allowlist, Hybrid PDF mode, 8-figure XeLaTeX suite, code splitting, 100–2,000 obj benchmarks, a11y/mobile QA | Implemented & Verified (Chromium; Firefox/WebKit unverified locally) | `tests/unit/phase7ExportTypography.test.ts`, `tests/mathematics/phase7Robustness.test.ts`, `tests/unit/phase7Benchmarks.test.ts`, `tests/e2e/phase7Quality.spec.ts` |

- **Active Tools**: 46
- **Object Kinds**: 41
- **Demonstration Projects**: 24 (all 24 verified through hardened `.thaigeo` round-trip & LaTeX allowlist)
- **Existing Test Assertions**: Zero assertions weakened across Phases 0–7.


## v1.1.0-rc.1 Requirements Audit Summary (Phases A1–A6)
- **A1 (General Conics)**: Implemented & verified (240 seeded metamorphic scenarios + 4 XeLaTeX figures).
- **A2 (Polar Graphing)**: Implemented & verified (200 seeded metamorphic scenarios + 4 XeLaTeX figures).
- **A3 (Implicit Curves)**: Implemented & verified (160 seeded metamorphic scenarios + 4 XeLaTeX figures).
- **A4 (Inequalities & Draggable LaTeX Labels)**: Implemented & verified (120 seeded scenarios + 6 XeLaTeX figures + owner examples `$a_1$`, `$f(x)=x^2+3x+5$`, `$\frac{ax+b}{\sin x}$`).
- **A5 (Numerical Calculus)**: Implemented & verified (120 seeded scaling scenarios + 0.03155% reference region error reproduced + 6 XeLaTeX figures).
- **A5.1 (Owner Feedback)**: All 5 items (5-pt conic, 4-pt rotated parabola, dilation/transform interoperability, 12-category grouped toolbar, square Cartesian grid) implemented, hardened in A6 (`ab7a1d4`), and independently verified across 8 viewports, 3 browsers, and 35/35 XeLaTeX figures.
