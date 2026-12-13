# Changelog

All notable changes to **ThaiGeo Studio** are documented in this file.

## [1.0.0] — 2026-12-13 (Final Release Preparation)

### Added
- **Dynamic 2D Geometry Engine (Phases 0–3)**: 46 interactive tools, 41 object kinds, unified DAG dependency graph, pure topological evaluator, fixed-slot intersection branch identity, tangents, triangle centers ($G, O, I, H$), Euler line, Nine-Point Circle, and derived polygon vertices.
- **Advanced Mathematics & Algebra (Phase 4)**: First-class measurements (`Distance`, `Length`, `Angle`, `Area`, `Perimeter`, `Slope`), geometric transformations (`Translate`, `Reflect`, `Rotate`, `Dilate`), sliders with animation, safe recursive-descent AST expression engine (zero `eval`/`Function`), function plotting with discontinuity splitting, parametric curves, conics, and 36-command Command Bar.
- **Persistence & Project Management (Phase 5)**: Versioned `.thaigeo` v1 file format with hardened untrusted-import validation, Dexie IndexedDB project library, debounced autosave, crash recovery drafts, multi-tab conflict detection, object grouping, subgraph cloning, and transactional Undo/Redo.
- **Academic Typography & Vector Export (Phases 6–7)**: Safe KaTeX rendering (`trust: false`, explicit command/environment allowlist), 4 academic geometry markers, non-destructive Construction Protocol playback, Presentation Mode, Standalone SVG, High-DPI PNG (`pHYs` DPI metadata), Pure Vector ASCII PDF (with honest pre-export warnings), Hybrid Publication PDF (100% vector geometry + 300 DPI transparent Thai/LaTeX label patches), and TikZ/PGFPlots (`standalone_xelatex`, verified 8/8 with `xelatex -no-shell-escape`).
- **Release Readiness (Phase 8)**: Single-source version `1.0.0`, Quick Help & About dialog, original SVG favicon and Open Graph metadata, Cross-Browser Playwright & GitHub Actions CI matrix (Chromium 24/24, Firefox 24/24, WebKit 24/24), live browser `requestAnimationFrame` benchmark (`16.7 ms` median / `0` dropped frames > 50 ms), and comprehensive Thai/English user manuals and release plans.

### Changed
- Optimized bundle via React lazy-loading, dynamic `jspdf` import, and Vite 8 Rolldown vendor chunking (`index-*.js` reduced -87.4% raw / -89.1% gzip).
- Replaced internal `Phase 6` header badge with `v1.0.0`.
- Fixed WebKit `ResizeObserver loop completed with undelivered notifications.` by deferring board resize via `requestAnimationFrame` with cleanup in `JSXGraphAdapter`.

### Fixed
- Atomic remapping of `{{expr}}` dynamic text annotations when referenced numeric objects are renamed (`BatchUpdateObjectsCommand`).
- Single-pass `escapePlainTextForLatex` preventing double-escaped braces in TikZ export.
- In-flight IndexedDB autosave guard on rapid project switching.

### Security
- Zero npm vulnerabilities (`npm audit`).
- Explicit LaTeX command & environment allowlist enforced across editing, `.thaigeo` import, KaTeX, SVG, PDF, and TikZ.
- Production HTTP security headers configured in `vercel.json`.

### Known Limitations
- Hybrid Publication PDF rasterizes only non-ASCII/Thai/LaTeX labels (non-searchable); use TikZ/XeLaTeX for fully vector searchable Thai/LaTeX PDFs.
- Client-side 2D only (no 3D geometry, symbolic CAS, or cloud sync).
- Project-owned code has no open-source license granted (owner decision); all third-party notices are preserved in `THIRD_PARTY_NOTICES.md`.
