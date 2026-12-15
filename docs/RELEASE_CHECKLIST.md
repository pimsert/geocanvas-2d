# ThaiGeo Studio — Release Acceptance Checklist (`1.1.0-rc.1`)

- [x] `npm ci`, `npm run lint`, `npm run typecheck`, `npm run build` pass cleanly
- [x] `npm audit` and `npm audit --omit=dev` report `0` vulnerabilities (`0` new dependencies)
- [x] Vitest suite passes (`33/33` files, `136/136` tests, `1,960+` seeded mathematical/metamorphic scenarios)
- [x] 5-point general conic & 4-point rotated parabola independently verified (including $10^{-4}$ to $10^5$ scale invariance, parallelogram degenerate-only rejection, and Inspector branch switcher)
- [x] Transformation interoperability verified (dilated/rotated/reflected/translated/nested circles, lines, segments, rays, negative & zero-scale dilation)
- [x] Actual rendered SVG Cartesian grid cells verified square (`renderedGapX === renderedGapY`, `unitX === unitY`) across all 8 viewports (`1920×1080` through `360×800`), zoom, reset, sidebar collapse, and exports
- [x] Categorized 12-group toolbar, Thai/English search, last-used memory, Escape focus restoration, and non-overflowing right-side menus verified
- [x] Owner LaTeX label examples (`$a_1$`, `$f(x)=x^2+3x+5$`, `$\frac{ax+b}{\sin x}$`) verified live and in academic export
- [x] Real XeLaTeX recompilation verified (`35/35` figures from `v1.0.0` through `A5.1` compiled with `-no-shell-escape -halt-on-error`) + visual PDF inspection
- [x] Cross-browser GitHub Actions CI matrix verified (`Chromium 40/40`, `Firefox 40/40`, `WebKit 40/40`)
- [x] Single authoritative version `1.1.0-rc.1` synchronized (`package.json` → `src/version.ts`)
- [x] Historical `v1–v9 → v10` migrations, `.thaigeo` v1 format, and IndexedDB compatibility preserved
- [x] **Owner Policy Preserved**: No open-source license added; repository visibility unchanged; `THIRD_PARTY_NOTICES.md` preserved; `main`, Production, and `quadric-surfaces-3d` untouched
- [ ] **Owner Approval**: Explicit approval of exact `1.1.0-rc.1` commit SHA before preparing stable `1.1.0`, merging to `main`, or deploying to Production
