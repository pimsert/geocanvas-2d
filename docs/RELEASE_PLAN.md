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
