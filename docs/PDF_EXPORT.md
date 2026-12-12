# Vector PDF Export (`src/export/pdfExporter.ts`)

- Built directly on `jspdf@4.2.1` (MIT) emitting native PDF vector drawing commands (`line`, `circle`, `lines`, dash patterns) from `ExportScene` — zero `window.print`, zero `html2canvas` screenshot fallback!
- Supports `figure` (figure-sized), `a4_portrait` (`210×297 mm`), and `a4_landscape` (`297×210 mm`) with centered 1:1 aspect-preserving layout.
- Verified in `phase6AcademicExport.test.ts`: `%PDF-` header, exact page dimensions, `vectorPrimitiveCount > 0`, and absence of `/Subtype /Image` raster fallback.
- Limitation: built-in PDF Helvetica font covers ASCII text; for Thai combining marks and full LaTeX formulas in PDF, export via **TikZ / Standalone XeLaTeX** and compile with `xelatex -no-shell-escape`.
