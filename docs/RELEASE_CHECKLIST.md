# ThaiGeo Studio — Release Acceptance Checklist (`1.0.0`)

- [x] `npm ci`, `npm run lint`, `npm run typecheck`, `npm run build` pass cleanly
- [x] `npm audit` reports `0` vulnerabilities
- [x] Vitest suite passes (`20/20` files, `71/71` tests, `1,060` seeded math scenarios, 100–2,000 obj benchmarks)
- [x] Dynamic `{{expr}}` annotation rename, undo/redo, and recovery verified
- [x] Real browser `requestAnimationFrame` drag/slider benchmark executed (`16.7 ms` median / `0` dropped frames > 50 ms on Chromium)
- [x] Real XeLaTeX compilation suite verified (`8/8` figures compiled with `-no-shell-escape`)
- [x] Cross-browser GitHub Actions CI matrix verified (`Chromium 24/24`, `Firefox 24/24`, `WebKit 24/24`)
- [x] Single-source version `1.0.0` displayed (outdated `Phase 6` badge removed)
- [x] Thai & English user manuals, Quick Start guides, Command Reference, and 24-demo gallery finalized
- [x] Integration, Production Deployment, and Rollback plans documented
- [x] **Owner License Decision Applied**: No open-source license added; repository visibility preserved; `THIRD_PARTY_NOTICES.md` preserved
- [ ] **Owner Approval**: Explicit approval of final `1.0.0` commit SHA to execute Stage B2 (merge PR #9 to `main`, Production deploy, `v1.0.0` tag & GitHub Release)
