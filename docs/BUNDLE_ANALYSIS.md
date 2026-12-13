# Bundle Analysis & Code-Splitting Report (Subphase 7E)

## Before vs After (`vite build` v8.4.2 / Rolldown)

| Metric | Phase 6 Baseline (`40c3012`) | Phase 7 Optimized | Delta |
| :--- | :---: | :---: | :---: |
| **Main App Entry Chunk (`index-*.js`)** | `2,712.32 kB` (`721.89 kB` gzip) | **`342.15 kB` (`79.04 kB` gzip)** | **-87.4% raw / -89.1% gzip** |
| **Initial Startup JS Total (gzip)** | `721.89 kB` | **`549.81 kB`** | **-23.8% initial transfer** |
| **Build Time** | `1.50s` | **`0.96s`** | **-36% faster build** |

## Optimized Chunk Breakdown
- **Initial Startup Chunks**:
  - `index-*.js`: `342.15 kB` (`79.04 kB` gzip) — ThaiGeo Studio application code
  - `vendor-jsxgraph-*.js`: `1,037.31 kB` (`259.14 kB` gzip) — JSXGraph geometry engine (single upstream library)
  - `vendor-katex-*.js`: `259.08 kB` (`77.70 kB` gzip) — KaTeX math typography
  - `vendor-react-*.js`: `218.83 kB` (`68.46 kB` gzip) — React 19 + ReactDOM + Zustand
  - `vendor-persistence-*.js`: `192.77 kB` (`57.69 kB` gzip) — Dexie + Zod
  - `vendor-icons-*.js`: `21.55 kB` (`7.43 kB` gzip) — Lucide icons
  - `rolldown-runtime-*.js`: `0.59 kB` (`0.35 kB` gzip)
- **Deferred Lazy-Loaded Chunks (Zero Cost on Startup)**:
  - `vendor-pdf-*.js` (`jspdf`): **`400.25 kB` (`130.28 kB` gzip)** — loaded only when clicking Download PDF
  - `ExportFigureModal-*.js`: `42.12 kB` (`12.68 kB` gzip)
  - `ProjectLibraryModal-*.js`: `14.13 kB` (`4.06 kB` gzip)
  - `ConstructionProtocolPanel-*.js`: `6.57 kB` (`2.20 kB` gzip)
  - `pdfExporter-*.js`: `5.55 kB` (`2.40 kB` gzip)
  - `QuickHelpModal-*.js`: `4.69 kB` (`1.75 kB` gzip)
  - `HistoryPanel-*.js`: `3.51 kB` (`1.18 kB` gzip)
