# Performance Baseline (Phase 6 Commit `40c3012`)

Measured before Subphase 7E/7F optimizations on Node.js `v22.20.0` (Windows):

## Bundle Baseline (`vite build` v8.4.2)
- `dist/assets/index-rwK-Ow8R.js`: **`2,712.32 kB`** raw / **`721.89 kB`** gzip (`map: 11,680.48 kB`)
- `dist/assets/index-Cz7cZ0Ln.css`: `76.08 kB` raw / `17.28 kB` gzip
- Build duration: `1.50s`
- Bottlenecks identified:
  1. `ExportFigureModal` statically imported `jspdf` (`~400 kB` raw / `130 kB` gzip) into the initial entry chunk.
  2. `ProjectLibraryModal`, `HistoryPanel`, and `ConstructionProtocolPanel` were eagerly mounted and bundled in the main chunk.
  3. All vendor libraries (`react`, `jsxgraph`, `katex`, `dexie`, `zod`, `lucide-react`) were merged into a single `2.71 MB` entry chunk.

## Runtime Baseline
- Vitest full suite (15 files, 59 tests, 1,060 seeded math scenarios): `4.79s–6.89s`
- Phase 5 single-project IndexedDB save: `5.63 ms`, load: `3.32 ms`
- Phase 6 export (typical demo): `scene=2.24 ms`, `svg=0.69 ms`, `pdf=13.99 ms`, `tikz=1.54 ms`
