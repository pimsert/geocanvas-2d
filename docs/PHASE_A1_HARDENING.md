# ThaiGeo Studio 2D — Phase A1 Independent Audit & Hardening (`Subphase A2A`)

## 1. Audited Baseline
- **Branch**: `feat/v1.1-a1-general-conics`
- **Audited Commit**: `d9bf6dc061814faad5fd335db0b349bc057ba482` (1 commit ahead of `main` `ee9c8badbbd990b628f470d832d313384ec9f9d8`)
- **Draft PR**: https://github.com/pimsert/geocanvas-2d/pull/10
- **Remote CI**: https://github.com/pimsert/geocanvas-2d/actions/runs/49113549657 (4/4 jobs green: verify, chromium, firefox, webkit)
- **Private Reference (`quadric-surfaces-3d`)**: Confirmed untouched (`a8f42c3ff24d40a8ba2548194a99949eb468fe9d`).

## 2. Independent Audit Findings
- **Historical test integrity**: Reviewed all 4 modified legacy unit test files (`phase2GraphAndTools.test.ts`, `phase3Constructions.test.ts`, `phase4Hardening.test.ts`, `phase4ParserSecurity.test.ts`). Only expected migration target `schemaVersion` (`4 -> 5`) and `DEMO_PROJECTS` count (`24 -> 28`) were updated; zero mathematical or security assertions were weakened.
- **Numerical documentation precision (Medium — Fixed)**: Clarified in `docs/GENERAL_CONIC_ENGINE.md` that while `eigenSymmetric2x2` avoids dominant-eigenvalue and trace-vs-radical cancellation, IEEE-754 evaluation of `det(Q) = a*c - (B/2)^2` can still lose relative precision for near-rank-1 matrices where `a*c ≈ (B/2)^2`; such cases are surfaced via `conditionNumber` and `confidence: 'uncertain_near_degenerate'`.
- **Extreme representable scales & continuous rotation coverage (Medium — Added)**: Added independent tests in `tests/mathematics/phaseA1GeneralConics.test.ts` verifying uniform extreme scales (`1e-100`, `1e100`), mixed-magnitude anisotropy (`1e4` well-conditioned vs `1e7` near-rank-deficient), circle repeated-eigenvalue non-unique basis disclosure (`principalDirections.length === 0`), and continuous rotation invariance (`0 -> π/2`).
- **Remaining Critical/High Defects**: **0**.
