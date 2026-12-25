# ThaiGeo Studio — Release Notes (`v1.3.0-rc.1`)

> **Status**: Release Candidate 1 (`v1.3.0-rc.1`) on branch `feat/v1.3-ggb-import` (Draft PR #18). Pending explicit Product Owner approval before Phase A7 (Production Release).

---

## 1. Highlights & Completed Features (`v1.2.0` → `v1.3.0-rc.1`)

### GeoGebra (`.ggb`) Dynamic Import & Batch Workflow (Phases A2.1, A4, A5)
- **Reviewed `.ggb` Importer**: Parses `geogebra.xml` safely in-browser (bounded streaming inflate, CRC32 check, zero script/macro execution) with a structured diagnostic review modal separating source objects, helper objects, and honest omissions.
- **Expanded Compatibility**: Built-in `xAxis`/`yAxis` references, dynamic `Polygon(P, Q, n)`, `Rotate`/`Mirror`/`Translate`/`Dilate` with transformed-object composition, `Circle(O, segment/lengthExpr)`, `InteriorAngles`, 2-line `Angle`, polygon boundary intersections, circular arcs, semicircles, circular sectors, reflex/oriented angles, and safe LaTeX/mixed `text` annotations.
- **Batch Import**: Multi-file selection and Drag & Drop for mixed `.ggb` and `.thaigeo` files into Geometry Studio or directly into a new/existing Lesson Deck (1 file = 1 slide, reorderable and renameable before commit).

### Minimal Dual-Workspace & Desktop-Grade Save Workflow (Phases A3, A4.1–A4.7)
- **Separate Workspaces**: Clean Workspace Switcher between **Geometry Studio** (`.thaigeo`) and **Lesson Deck Studio** (`.thaigeodeck`) sharing one Geometry Engine and Persistence Layer with strict state, selection, history, and recovery isolation.
- **Standard Save (`Ctrl+S`) & Save As (`Ctrl+Shift+S`)**: Unified Save Dialog on first save / Save As; silent direct re-save to remembered File System Access handle when permitted; honest distinction between Local Autosave, Local Library, and File Saved, with download fallback when handle/permission is unavailable.
- **Minimal Workspace UX**: Horizontal Lesson Deck Filmstrip with active-slide auto-scroll and debounced live thumbnails, floating bottom-right canvas controls (hidden in Presentation Mode and Exports), on-demand Properties Inspector (collapsed by default), non-destructive Soft Halo selection highlight, Object Context Menu (`Edit Label / LaTeX` preserving Reference Name), and Bulk Selection (`Ctrl+Click`, `Shift+Drag` marquee, `Ctrl+A`, Bulk Context Menu).
- **Presentation View Consistency**: `Auto Fit`, `Saved View`, and `Uniform Scale` presentation modes with single-row Auto-Hide/Pin Presentation Toolbar, working Zoom/Fit controls, temporary slide experimentation, `Reset Slide`, explicit `Save State`, and Multipage Deck PDF export.

### Native Geometry Construction & Drawing Polish (Phases A4.7, A5.1–A5.4)
- **Polygon Edges as First-Class References**: Projection, Parallel, Perpendicular, Midpoint, Perpendicular Bisector, and Polygon Boundary Intersections work directly on polygon edges (including transformed polygons).
- **Unified `ToolParameterDialog`**: Contextual parameter dialog with autofocus, Enter/Escape, inline validation, and clickable variable/slider/measurement/segment chips for Dilate, Rotate, Circle with Radius, Regular Polygon, Angle with Given Size, and Segment with Given Length.
- **Complete Angle, Arc, Sector & Center Workflows**: Automatic right-angle square markers (`Auto` / `Arc` / `Right ∟`), 4 Angle Types (`Interior`, `Reflex`, `CCW`, `CW`), `Angle with Given Size` (0–360°), `Segment with Given Length`, `Semicircle`, `Circular Arc` (with dynamic constrained endpoint `C` on hidden helper circle), `Circumcircular Arc`, `Circular Sector`, `Circumcircular Sector`, `Compass`, `Midpoint / Center` (discoverable via TH/EN keywords), and verified `ArcLength(arc)` / `Perimeter` / `Area` measurements.
- **Implicit Curve Rendering Accuracy**: Fixed `viewportOverride` Zoom/Pan re-extraction, upgraded sampling grid (`48/96/128`) & 10-iteration bisection, and near-singular saddle stitching closing loops such as $x^3 + y^3 = 3xy$ without gaps.
- **Right-Click to Select/Move**: Right-clicking anywhere on the canvas while a construction tool is active cancels the session cleanly and switches immediately to Select/Move without opening context menus or creating Undo entries; subsequent right-click opens the Object/Bulk Context Menu as usual.

---

## 2. Compatibility & Migration Notes
- **`.thaigeo` Files**: `GeometryDocument` remains `schemaVersion: 10` (`fileFormatVersion: 1`). Legacy `v1–v9` projects open and migrate deterministically to `v10` in memory without overwriting the user's original file on disk.
- **`.thaigeodeck` Files**: Backward-compatible `fileFormatVersion: 1`; decks created in `v1.2.0` without `presentationView` metadata default safely to `Auto Fit` and regenerate safe SVG thumbnails locally on import.
- **IndexedDB**: Preserves `ThaiGeoStudioDB` (`schemaVersion: 2`) non-destructively; existing local projects, snapshots, recovery drafts, and decks remain intact across upgrade and rollback.

---

## 3. Product Owner Manual UAT Record & Remaining Checklist
- **Accepted in Previous Phases**:
  - Phase A4.1: **9/9 PASS**
  - Phase A4.7: **21/21 PASS**
  - Phase A5.3: **17/17 PASS** (including Arc/Sector measurements accepted alongside A5.4)
  - Phase A5.4: **9/9 PASS**
- **Partially Confirmed / Pending Final RC Spot-Check**:
  - Real Windows Chrome/Edge `File System Access API` permission-revocation fallback and multi-tab recovery spot-check.
  - Visual spot-check of Hybrid Publication PDF and Multipage Deck PDF output on real classroom decks.
  - Physical mobile/tablet touch-device spot-check (automated tests cover Chromium/Firefox/WebKit emulated viewports).

---

## 4. Known Limitations & Deferred `v1.4+` Roadmap
- **GeoGebra Import Scope**: Verified 100% on the project's 6-file core corpus (`338/338`) and 27-file extended private corpus (`1,059/1,059`). This does **not** represent universal GeoGebra compatibility: GGB scripts, JavaScript, custom macros, 3D objects, spreadsheets, CAS, Locus, and unsupported commands are omitted with explicit diagnostics.
- **Implicit Curves**: Non-sign-changing zero sets (e.g., isolated points $x^2 + y^2 = 0$) cannot be extracted by marching squares and report `possible_unresolved_zero_set`.
- **Deferred to `v1.4+`**: Locus tracing, Circle Inversion (`Reflect about Circle`), Rigid/Vector Polygons, Polyline, Attach/Detach Point, dynamic slider `n` for Regular Polygons, Polygon × Conic intersections, and full online bilingual manuals (Phase A8).
