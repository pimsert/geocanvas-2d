# ThaiGeo Studio v1.3.0 — Official Release Notes

**Release Date**: 2026-12-25  
**Release Type**: Stable Release (`v1.3.0`)  
**Product Owner Final Manual UAT**: **10/10 PASS, 0 FAIL** (Approved RC `f1ff2e3`)

---

## 1. Key Highlights

### Native GeoGebra (`.ggb`) Dynamic Import & Batch Workflow
- **Reviewed `.ggb` Importer**: Parses `geogebra.xml` safely in-browser (bounded 10 MB archive / 4 MB XML / streaming 1 KB inflate / CRC32 verification / zero script or macro execution) with a diagnostic review modal separating source objects, internal helper objects, and honest omissions.
- **Dynamic Geometry Fidelity**: Supports built-in `xAxis`/`yAxis` references, dynamic `Polygon(P, Q, n)`, `Rotate`/`Mirror`/`Translate`/`Dilate` with transformed-object composition, `Circle(O, segment/lengthExpr)`, `InteriorAngles`, 2-line `Angle`, polygon boundary intersections, circular arcs, semicircles, circular sectors, reflex/oriented angles, and safe LaTeX/mixed `text` annotations.
- **Batch Import**: Multi-file selection and Drag & Drop for mixed `.ggb` and `.thaigeo` files into Geometry Studio or directly into a new/existing Lesson Deck (1 file = 1 slide, reorderable and renameable before commit).

### Dual Workspaces, Minimal UI & Desktop-Grade Save Workflow
- **Geometry Studio & Lesson Deck Studio**: Dedicated workspaces with a clear Workspace Switcher sharing one Geometry Engine and Persistence Layer with strict isolation of active state, selection, history, and draft recovery.
- **Standard Save (`Ctrl+S`) & Save As (`Ctrl+Shift+S`)**: Unified Save Dialog on first save / Save As; silent direct re-save to remembered File System Access handle when permitted; honest status separation between Local Autosave, Local Library, and File Saved, with automatic re-permission / Download fallback when permissions expire.
- **Minimal Workspace UX**: Horizontal Lesson Deck Filmstrip with active-slide auto-scroll and debounced live thumbnails, floating bottom-right canvas controls (hidden in Presentation Mode and Exports), on-demand Properties Inspector (collapsed by default), non-destructive Soft Halo selection highlight, Object Context Menu (`Edit Label / LaTeX` preserving Reference Name), Bulk Selection (`Ctrl+Click`, `Shift+Drag` marquee, `Ctrl+A`, Bulk Context Menu), and **Right-Click to Select/Move** with consistent `Escape` ordering.
- **Presentation View Consistency**: `Auto Fit`, `Saved View`, and `Uniform Scale` presentation modes with single-row Auto-Hide/Pin Presentation Toolbar, working Zoom/Fit controls, temporary slide experimentation, `Reset Slide`, explicit `Save State`, and Multipage Deck PDF export.

### Advanced Geometry Tools, Measurements & Academic Export
- **Polygon Edge Operations**: Projection, Parallel, Perpendicular, Midpoint, Perpendicular Bisector, and Polygon Boundary Intersections work directly on polygon edges (including transformed polygons).
- **Unified `ToolParameterDialog`**: Contextual parameter dialog with autofocus, Enter/Escape, inline validation, and clickable variable/slider/measurement/segment chips for Dilate, Rotate, Circle with Radius, Regular Polygon, Angle with Given Size, and Segment with Given Length.
- **Complete Angle, Arc, Sector & Center Tools**: Automatic right-angle square markers (`Auto` / `Arc` / `Right ∟`), 4 Angle Types (`Interior`, `Reflex`, `CCW`, `CW`), `Angle with Given Size` (0–360°), `Segment with Given Length`, `Semicircle`, `Circular Arc` (dynamic constrained endpoint `C` on hidden helper circle), `Circumcircular Arc`, `Circular Sector`, `Circumcircular Sector`, `Compass`, `Midpoint / Center`, and verified `ArcLength(arc)` (`rθ`), `Area(sec)` (`½r²θ`), and `Perimeter(sec)` (`2r + rθ`).
- **Implicit Curve Accuracy**: Viewport-aware Zoom/Pan contour re-extraction, upgraded `48/96/128` grid, 10-iteration bisection, and near-singular saddle stitching closing loops such as `x^3 + y^3 = 3*x*y` without gaps.
- **Academic Export**: Standalone SVG, High-DPI PNG, Pure Vector ASCII PDF, Hybrid Publication PDF (Thai + LaTeX), Multipage Deck PDF, and TikZ/XeLaTeX.

---

## 2. Verification & Corpus Scope
- **Automated Quality Gates**: ESLint (0 errors), TypeScript strict (0 errors), Vitest **51 test files / 210 tests**, Production Build, Security Audit (**0 vulnerabilities** across 289 dependencies), and full Cross-Browser Playwright E2E on **Chromium, Firefox, and WebKit**.
- **Tested GeoGebra Corpus Scope**:
  - Core Olympiad Corpus: **6/6 files, 338/338 objects** (0 omissions)
  - Extended Private Corpus: **27/27 files, 1,059/1,059 source objects** (0 omissions, 0 notes)
- **Product Owner Final Manual UAT**: **10/10 PASS, 0 FAIL** across Geometry & GeoGebra, Save & Recovery, Lesson Deck, and Academic Export.

---

## 3. Known Limitations & Unsupported Features
- **GeoGebra Import Scope**: Verified on the tested corpus above and does **not** claim universal GeoGebra compatibility. GeoGebra scripts, JavaScript, custom macros, 3D objects, spreadsheets, CAS, Locus, and unsupported commands are omitted with explicit diagnostics.
- **Mathematical Limitations**: Non-sign-changing implicit zero sets (e.g., isolated points such as `x^2 + y^2 = 0`) cannot be extracted by marching squares and report `possible_unresolved_zero_set`. Polygon × Conic intersections and dynamic slider `n` for Regular Polygons are deferred to `v1.4+`.
- **Browser / Device Testing Scope**: Verified across Chromium, Firefox, and WebKit desktop and emulated responsive viewports; physical iOS/Android hardware touch testing has not been performed.
- **Pure Vector ASCII PDF**: Omits Thai/LaTeX labels with explicit warnings (use **Hybrid Publication PDF** or **TikZ/XeLaTeX** for full Thai and mathematical typography).

---

## 4. Compatibility & Migration
- **`.thaigeo` & `.thaigeodeck`**: Backward-compatible `fileFormatVersion: 1`; legacy `schemaVersion: 1–9` documents migrate deterministically to `v10` in memory without modifying original files on disk.
- **IndexedDB**: Non-destructive `ThaiGeoStudioDB` (`schemaVersion: 2`) preserving all existing `v1.2.0` projects, drafts, and decks.
