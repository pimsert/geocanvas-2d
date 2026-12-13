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
