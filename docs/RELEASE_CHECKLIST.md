# ThaiGeo Studio — Release Acceptance Checklist (`1.1.0-rc.2`)

- [x] `npm ci`, `npm run lint`, `npm run typecheck`, `npm run build` pass cleanly
- [x] `npm audit` and `npm audit --omit=dev` report `0` vulnerabilities (`0` new dependencies)
- [x] Vitest suite passes (`34/34` files, `139/139` tests, `1,960+` seeded mathematical/metamorphic scenarios)
- [x] Smooth analytic conics verified (`< 0.5 px` screen-space chord error near parabola vertices via viewport-aware adaptive subdivision; visually verified on board and compiled XeLaTeX PDF)
- [x] Simplified single-field GeoGebra-style **Displayed label** (`ป้ายชื่อที่แสดงบนกราฟ`) with automatic `$...$` LaTeX detection and separate Reference Name (`B'`) verified
- [x] Transformed point `B'` custom fraction `$\frac{A}{B}$` and manual offset verified end-to-end across board, TikZ, compiled XeLaTeX PDF, Hybrid PDF, and SVG
- [x] Square Cartesian grid verified across all 8 viewports (`1920×1080` through `360×800`), zoom, reset, sidebar collapse, and exports
- [x] Cross-browser GitHub Actions CI matrix verified (`Chromium 41/41`, `Firefox 41/41`, `WebKit 41/41`)
- [x] Single authoritative version `1.1.0-rc.2` synchronized (`package.json` → `src/version.ts`)
- [x] **Owner Policy Preserved**: No open-source license added; repository visibility unchanged; `THIRD_PARTY_NOTICES.md` preserved; `main`, Production, and `quadric-surfaces-3d` untouched
- [ ] **Owner Approval**: Explicit approval of exact `1.1.0-rc.2` commit SHA before preparing stable `1.1.0`, merging to `main`, or deploying to Production


## Phase A6.2 (`1.1.0-rc.3`) Checklist Additions
- [x] All 10 required owner formulas verified in Standalone SVG (self-contained MathJax `<path>` glyphs, zero raw LaTeX, zero `foreignObject`).
- [x] High-DPI PNG (300 DPI) & Hybrid Publication PDF visually inspected with stacked nested fractions, integrals, Thai text, inherited colors, and leader lines.
- [x] TikZ/XeLaTeX chained Thai font fallback compiled & visually inspected (`พื้นที่ A = \pi r^2` visibly rendered).
- [x] Dynamic object label values, object-color inheritance, optional leader lines, geometry stroke styles, and Save vs `.thaigeo` menu clarity verified.
- [x] Owner manual acceptance of `1.1.0-rc.3` (`ee821fbf852945f36ee55ea33c1ea74b0f6b4a57`) completed (13/13 UAT items passed) and approved for stable `v1.1.0` release.


## Phase A6.3 (`1.2.0-rc.1`) — Interactive Lesson Decks Checklist
- [x] Non-destructive IndexedDB v1 → v2 upgrade (`decks`, `deckRecoveryDrafts`) preserving all existing standalone projects.
- [x] Portable `.thaigeodeck` v1 format with prototype-pollution, future-version, graph, AST, and resource-limit validation.
- [x] 5-slide interactive deck editor, slide independence, Classroom Presentation Mode (Reset Slide + explicit Save State), and 5-page Multipage Hybrid Publication PDF visually verified.
- [x] Owner manual acceptance of `1.2.0-rc.1` (`0e3f86916b9246ef557befb0ab7528aef49092a2`) completed (17/17 UAT items passed) and approved for stable `v1.2.0` release.


## Phase A6 (`1.3.0-rc.1`) — GeoGebra Import, Dual Workspaces & Native Construction Checklist
- [x] `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build` pass cleanly (`0` errors)
- [x] `npm.cmd audit` and `npm.cmd audit --omit=dev` report `0` vulnerabilities across 289 total / 24 prod dependencies
- [x] Full Vitest suite passes (`51/51` files, `210/210` tests, including `phaseA6ReleaseAuditV13.test.ts` and `phase7Benchmarks.test.ts`)
- [x] Core GeoGebra corpus verified: `6/6` files, `338/338` objects, `0` omissions
- [x] Extended private GeoGebra corpus verified: `27/27` files, `1,059/1,059` source objects, `0` omissions, `0` notes (zero private fixtures committed)
- [x] Cross-Browser Playwright E2E verified on Chromium, Firefox, and WebKit via GitHub Actions CI + local Chromium full regression (`57/57`)
- [x] Security & Privacy Audit passed: `.ggb` bounded ZIP extraction & script isolation, `.thaigeodeck` thumbnail SVG regeneration against XSS, zero `eval`/`new Function` in app code, zero secrets/fixtures in Git
- [x] Single authoritative version `1.3.0` synchronized (`package.json`, `package-lock.json` → `src/version.ts`)
- [x] **Owner Policy Preserved**: No open-source license added; repository visibility unchanged; `THIRD_PARTY_NOTICES.md` preserved; 3D project untouched
- [x] **Owner Final Manual UAT (`1.3.0-rc.1` `f1ff2e3`)**: **10/10 PASS, 0 FAIL** (Geometry & GeoGebra, Save & Recovery, Lesson Deck, Hybrid Publication PDF & Multipage Deck PDF) — **GO Approved by Product Owner** for official `v1.3.0` release
