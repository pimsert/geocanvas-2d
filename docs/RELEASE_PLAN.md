# ThaiGeo Studio — Release Plan (`1.0.0-rc.1` → `1.0.0`)

- **Stage A (Completed in Phase 8)**:
  - Subphase 8A hardening on `phase-7-quality-performance` (`71ba320`).
  - Cross-browser Playwright + GitHub Actions CI matrix (Chromium, Firefox, WebKit).
  - Live browser `requestAnimationFrame` performance benchmark & accessibility audit.
  - RC versioning (`1.0.0-rc.1`), branding, favicon, About dialog, Thai/English manuals, Command Reference, Example Gallery, and Release/Rollback plans.
  - Draft PR #9 (`phase-8-production-release` → `main`) with live Vercel RC Preview smoke test.
- **Stage B (Pending Explicit Owner Approval)**:
  - Owner selects & approves repository `LICENSE` (e.g., MIT or Apache-2.0) if publishing publicly.
  - Owner approves exact RC commit SHA for merge into `main`.
  - Execute `docs/PRODUCTION_DEPLOYMENT.md` (merge PR #9, verify Production Vercel deployment, bump `1.0.0-rc.1` → `1.0.0`, tag `v1.0.0`, publish GitHub Release).


## v1.1.0 Release Plan (`1.1.0-rc.1` → `1.1.0`)
1. **Stage RC (Complete on `feat/v1.1-a6-release-candidate`)**: Version `1.1.0-rc.1`, cumulative Draft PR targeting `main`, verified 4/4 cross-browser GitHub Actions CI, zero unresolved Critical/High blockers.
2. **Owner Acceptance Gate (Pending)**: Owner reviews the exact `1.1.0-rc.1` commit SHA, local/preview build, and acceptance checklist.
3. **Future Stable `1.1.0` Release (Only After Explicit Owner Approval)**:
   - Bump `package.json` & `package-lock.json` from `1.1.0-rc.1` → `1.1.0`, re-verify CI.
   - Mark cumulative PR ready and merge into `main` via Merge Commit (preserving full A1–A6 history; no squash, no force-push, preserve phase branches & PRs #10–#15).
   - Verify Vercel Production deployment, run Production smoke test, then tag `v1.1.0` and publish GitHub Release `v1.1.0`.
