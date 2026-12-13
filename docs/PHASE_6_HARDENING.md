# Phase 6 Independent Audit & Hardening Report (Subphase 7A)

## 1. Audited Baseline
- **Branch**: `phase-6-academic-export` (before hardening: `40c3012`)
- **Stacked Draft PRs**: #1–#7 open, none merged into `main`
- **Node.js / npm**: `v22.20.0` / `11.6.2`
- **Baseline Checks**:
  - `npm ci`: PASS (0 vulnerabilities in `npm audit --json` across 281 packages)
  - `npm run lint`: PASS (0 errors, 0 warnings)
  - `npm run typecheck`: PASS (`tsc --noEmit`)
  - `npm run test`: PASS (`15/15` files, `59/59` tests, `1,060` seeded randomized math scenarios)
  - `npm run build`: PASS (`dist/assets/index-rwK-Ow8R.js`: `2,712.32 kB` raw / `721.89 kB` gzip; `index.css`: `76.08 kB` / `17.28 kB` gzip — flagged for Subphase 7E optimization)

## 2. Independent Audit Findings & Fixes

| Severity | Area | Finding | Resolution (Committed on `phase-6-academic-export`) |
| :--- | :--- | :--- | :--- |
| **High** | LaTeX Security (`src/mathematics/latexSafety.ts`) | `validateLatexInput` relied solely on a 31-command denylist; unknown or obfuscated TeX primitives (e.g., `\meaning`, `\shipout`, `\pdfoutput`, `\font`) or unsafe `\begin{...}` environments could pass validation into KaTeX/TikZ. | Added explicit `ALLOWED_LATEX_COMMANDS` allowlist and `ALLOWED_LATEX_ENVIRONMENTS` allowlist in `validateLatexInput`, plus `MAX_DYNAMIC_PLACEHOLDERS = 8` cap in `validateAnnotationContent` and `resolveDynamicLabelText`. |
| **High** | Import Validation (`src/persistence/projectFileFormat.ts`) | `validateDocumentExpressions` validated math expressions on functions/conics/sliders/transforms, but did not validate `text_annotation` LaTeX content or embedded `{{expr}}` placeholders on `.thaigeo` import. | Updated `validateDocumentExpressions` to validate every `text_annotation` with `validateAnnotationContent` and parse every `{{expr}}` through the safe AST parser `parseExpression`, rejecting unsafe `.thaigeo` files before state mutation. |
| **Medium** | Direct PDF Typography (`src/export/pdfExporter.ts`) | Direct jsPDF export only emitted ASCII text via Helvetica and silently skipped Thai/non-ASCII/LaTeX labels. | Deferred to Subphase 7B (`phase-7-quality-performance`) where explicit Vector PDF vs Hybrid Publication PDF modes, UI warnings, and verified XeLaTeX compilation suite are implemented. |
| **Medium** | Bundle Size (`vite.config.ts`, `src/app/App.tsx`) | Initial entry chunk `index-*.js` was `2,712.32 kB` (`721.89 kB` gzip) because modals, `jspdf`, `katex`, and `jsxgraph` were statically bundled together. | Deferred to Subphase 7E (`phase-7-quality-performance`) for lazy loading and Rolldown chunk splitting. |

## 3. Verification After Hardening
- Added `tests/unit/phase6Hardening.test.ts` verifying:
  - Explicit LaTeX allowlist and environment allowlist rejection of `\meaning`, `\shipout`, `\pdfoutput`, `\font`, and `\begin{verbatim}`.
  - `.thaigeo` import rejection of malicious LaTeX (`\input{/etc/passwd}`) and malformed dynamic `{{expr}}`.
  - Dynamic placeholder cap (`MAX_DYNAMIC_PLACEHOLDERS = 8`).
  - All 24 built-in demonstration projects pass hardened validation cleanly.
- Zero Critical or High defects remain on `phase-6-academic-export`; cleared to branch `phase-7-quality-performance`.
