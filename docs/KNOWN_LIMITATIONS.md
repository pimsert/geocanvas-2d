# Known Limitations (Phase 7)

1. **Direct PDF Searchable Thai/LaTeX Text**:
   - `Pure Vector PDF` (`vector_ascii`) uses built-in PDF Helvetica and omits Thai/LaTeX labels (explicitly counted and warned in the UI).
   - `Hybrid Publication PDF` (`hybrid_labels`) preserves 100% vector geometry while embedding Thai/LaTeX labels as 300 DPI transparent PNG patches (non-searchable text).
   - For fully searchable, publication-grade Thai + LaTeX vector PDFs, export **TikZ / PGFPlots (Standalone XeLaTeX)** and compile with `xelatex`.
2. **Cross-Browser E2E Coverage**:
   - Automated Playwright E2E has been executed on **Chromium** (`22/22` tests passing); **Firefox** and **WebKit** were not installed locally and remain unverified.
3. **JSXGraph Upstream Bundle & `eval` Notice**:
   - `vendor-jsxgraph` is `1,037.31 kB` raw (`259.14 kB` gzip) as an upstream single bundle; its internal `jessiecode.js` contains a direct `eval` that is unreachable from ThaiGeo Studio.
4. **Client-Side Only Scope**:
   - No cloud sync, authentication, backend database, 3D geometry, or symbolic CAS.


## Additional Known Limitations (`v1.1.0-rc.1`)
- **4-Point Parabola Branch Ordering**: Branches are deterministically sorted by canonical axis angle in $[0, \pi)$; near-merging branches or continuous rotation across $0/\pi$ may swap `branchIndex` 0 and 1 (explicitly disclosed via `inspector-conic-warnings`).
- **Numerical Calculus Disclaimers**: Numerical integration, differentiation, root finding, and adaptive region area are finite-budget numerical approximations, not symbolic CAS proofs; singularities, clipping, and polar repeated traversal are explicitly disclosed via warnings.
- **Mobile Physical Devices**: Responsive layouts and rendered square grids are verified across 8 Playwright emulated viewports (Chromium/Firefox/WebKit); physical iOS/Android hardware touch testing has not been performed.

- **SVG Plain Text Math Fallback (`v1.1.0-rc.2`)**: Standalone SVG uses safe native `<text>` with readable Unicode/inline math fallback (e.g., `(A)/(B)`) without `<foreignObject>` HTML; use TikZ/XeLaTeX or Hybrid Publication PDF for full stacked LaTeX typography.


## Phase A6.2 (`1.1.0-rc.3`) Notes
- **Typography Engines**: On-screen board uses KaTeX (`0.19.1`), standalone SVG/PNG/Hybrid PDF export uses lazy-loaded MathJax SVG (`3.2.2`, `base` + `ams`, `fontCache: 'none'`), and TikZ uses XeLaTeX. Minor sub-pixel metric differences between KaTeX, MathJax, and XeLaTeX are mathematically normal and expected.
- **Pure Vector ASCII PDF**: Continues to explicitly omit non-ASCII/Thai/LaTeX labels with honest pre-export warnings (use Hybrid Publication PDF or TikZ/XeLaTeX for full Thai & math typography).


## Phase A6 (`1.3.0-rc.1`) Notes
- **GeoGebra Import Scope**: Verified 100% across the 6-file core Olympiad corpus (`338/338`) and 27-file extended private corpus (`1,059/1,059`), but does not claim universal GeoGebra compatibility. GeoGebra scripts, JavaScript, custom macros, 3D objects, spreadsheets, CAS, Locus, and unsupported commands are omitted with explicit diagnostics.
- **Implicit Curves**: Non-sign-changing zero sets (e.g., isolated points such as $x^2 + y^2 = 0$) cannot be extracted by marching squares and report `possible_unresolved_zero_set`.
- **Touch Long-Press & Empty-Canvas Right-Click**: Touch long-press (520 ms) opens Object Context Menu only in Select/Move mode so it never interrupts construction gestures; right-clicking empty canvas in Select/Move mode retains native browser behavior.
- **Polygon × Conic Intersections & Dynamic Regular Polygon `n`**: Deferred to `v1.4+` roadmap (see `docs/GEOMETRY_TOOL_COVERAGE_MATRIX.md`).
