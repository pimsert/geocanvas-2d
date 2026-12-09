# MATHEMATICAL_BENCHMARKS.md — Measured Verification & Performance Report

**Measurement Date**: 2026-12-09  
**Environment**: Windows 11, Node.js `v22.20.0`, Vitest `5.1.2` (`happy-dom`), Playwright `1.65.2` (Chromium 159), Vite `8.4.2`

---

## 1. Seeded Randomized Verification Results (`tests/mathematics/phase3Theorems.test.ts`, Seed `2026120903`)
- **Total Scenarios Generated**: **540**
  - Triangle Centers & Euler Line (scales `1e-3`, `1`, `1e3`, offsets `0`, `1e4`, including near-collinear perturbations): `180`
  - Intersections (line-line, parallel, line-circle, circle-circle): `180`
  - Tangents, Perpendicular, Parallel & Orthogonal Projection: `180`
- **Valid Scenarios Verified**: `> 450` (all passed with normalized residual `< 1e-6`, most `< 1e-10`)
- **Degenerate / Non-Intersecting Scenarios Safely Classified**: `> 10` (0 crashes, 0 `NaN`/`Infinity` leaks)
- **Measured Suite Execution Time**: **`22ms`** for all 540 randomized scenarios; **`44ms`** for all 5 Phase 3 theorem suites combined.

## 2. Automated Suite & Build Timings (Measured)
| Operation | Measured Time | Output / Size |
| --- | --- | --- |
| `vitest run` (8 files, 35 tests) | `3.52s` | 35/35 PASS |
| `vite build` | `813ms` | `index.js` `1,566.83 kB` (`400.81 kB` gzip), `index.css` `34.89 kB` (`7.38 kB` gzip) |
| `playwright test` (12 E2E specs) | `14.7s` | 12/12 PASS (0 console/page errors) |
| Phase 3 Intersection E2E (`demo-circle-intersections` + drag) | `1.1s` | PASS |
| Phase 3 Derived & Tangents E2E | `1.1s` | PASS |
| Phase 3 Euler Line + Nine-Point Circle + Pentagon Vertex E2E | `1.2s` | PASS |

> Full 100 / 500 / 1,000 object drag stress benchmarks remain scheduled for Phase 7.
