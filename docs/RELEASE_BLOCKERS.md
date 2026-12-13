# Release Blockers Assessment (End of Phase 7)

## Critical Blockers
- **None (0 Critical)**

## High Blockers
- **None (0 High)** — Both High security findings from Subphase 7A (LaTeX command allowlist & untrusted `.thaigeo` `text_annotation` validation) were resolved and verified on `phase-6-academic-export` (`b9f717b`).

## Pre-Release Recommendations for Phase 8 (Before v1.0 Production Merge)
1. **Cross-Browser Matrix**: Run Playwright E2E on Firefox and WebKit (in addition to Chromium) in CI before tagging v1.0.
2. **Stacked PR Merge Strategy**: Consolidate or sequentially merge Draft PRs #1–#8 into `main` only after explicit human approval in Phase 8.
3. **Thai Font Packaging (Optional)**: Evaluate bundling WOFF2 open-source `Sarabun` locally if offline Thai typography consistency is required on systems without Thai system fonts.
