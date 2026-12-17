# ThaiGeo Studio User Manual (Version 1.0.0)

## 1. Introduction
**ThaiGeo Studio** is an independently developed, 100% client-side browser application for interactive 2D dynamic geometry, algebra, function plotting, and publication-grade academic vector export. It is built for mathematics teachers, university lecturers, students, and researchers with native Thai and English localization.

## 2. Supported Browser Requirements
- Modern desktop or mobile browser supporting ES2022, SVG, Canvas 2D, Pointer Events, and IndexedDB (Chromium/Chrome/Edge, Firefox, WebKit/Safari).
- No backend server, account sign-in, or cloud upload required; all computations and storage run locally.

## 3. Workspace Overview
- **Header**: Toggle Object Explorer, File Menu (New/Save/Open Library/Download & Import `.thaigeo`), 24 Interactive Demos, Undo/Redo, Snap-to-Grid, Axes/Grid toggles, Light/Dark theme, TH/EN locale switch, Export Figure dialog, Construction Protocol, Presentation Mode, History Panel, Quick Help/About, and Properties Inspector.
- **Toolbar**: 46 categorized tools with live contextual step hints.
- **Object Explorer**: Real-time coordinates, lengths, angles, areas, equations, interactive sliders, groups, and dependency-aware cascade deletion.
- **Geometry Board**: Equal 1:1 axis-scaled X-Y canvas with pan and zoom.
- **Properties Inspector**: Edit names (with atomic expression & `{{expr}}` remapping), colors, stroke widths, dash patterns, labels, and visibility.
- **Command Bar**: Direct mathematical command entry with autocomplete and validation feedback.

## 4. Tool Categories (46 Tools)
1. **Basic**: Select/Drag, Free Point, Point on Object, Text/LaTeX Annotation.
2. **Linear**: Line, Segment, Ray, Vector.
3. **Circles & Polygons**: Circle (Center-Point, Center-Radius, 3-Point), Triangle, Arbitrary Polygon, Regular Polygon.
4. **Constructions**: Intersection, Midpoint, Perpendicular Line, Parallel Line, Perpendicular Bisector, Internal/External Angle Bisector, Perpendicular Projection, Circle Tangents, Triangle Centers (Centroid, Circumcenter, Incenter, Orthocenter, Circumcircle, Incircle).
5. **Measure & Transform**: Distance, Length, Angle, Area, Perimeter, Slope, Translation, Reflection, Rotation, Dilation.
6. **Algebra & Conics**: Slider, Numeric Expression, Function Plot, Parametric Curve, Parabola, Ellipse, Hyperbola.
7. **Academic Markers**: Right-Angle, Equal-Length Ticks (1–3), Equal-Angle Arcs (1–3), Parallel Chevrons (1–2).

## 5–21. Dynamic Geometry, Measurements, Transformations & Algebra
- **Dynamic Dependencies**: Dependent objects update automatically when parent points or sliders move. Degenerate configurations (e.g., collinear 3-point circles or disjoint intersections) become safely undefined and recover automatically with their original stable IDs once valid geometry is restored.
- **Cross-Domain Chains**: Measured values are first-class numeric objects usable in downstream expressions, radii, functions, and dynamic labels (e.g., `d = Distance(A, B)`, `r = d / 2`, `c = Circle(C, r)`).
- **Functions & Conics**: Safe AST expression engine (zero `eval`/`Function`) plots functions with automatic discontinuity splitting (e.g., `1/x`, `tan(x)`), parametric curves, and conics.

## 22–25. Mathematical Typography, Markers, Protocol & Presentation
- **Safe KaTeX Annotations**: Supports Plain, LaTeX, and Mixed Thai/English + `$...$` text, plus dynamic `{{expr}}` interpolation with strict command allowlist validation (`trust: false`).
- **Construction Protocol**: Reconstructible topological step list with non-destructive step playback.
- **Presentation Mode**: Full-canvas teaching view with optional auxiliary-object hiding.

## 26–31. Project Management, Persistence & Recovery
- **IndexedDB Project Library**: Create, open, rename, duplicate, delete, search, and sort local projects.
- **Autosave & Crash Recovery**: Debounced autosave on persistent edits, crash recovery drafts, and multi-tab revision conflict detection.
- **Portable `.thaigeo` Files**: Versioned JSON backup files validated against size (≤ 5 MB), object cap (≤ 2,000), prototype pollution, DAG cycles, AST bounds, and LaTeX allowlists.

## 32–38. Academic Vector Export
- **Standalone SVG**: Clean XML vector graphic with NFC Thai text, readable Unicode math, and zero `<script>`.
- **High-DPI PNG**: 150–1200 DPI raster export with genuine `pHYs` physical DPI chunk and optional transparent background.
- **Pure Vector ASCII PDF (`vector_ascii`)**: 100% vector geometry with built-in Helvetica ASCII labels (explicitly warns before omitting Thai/LaTeX labels).
- **Hybrid Publication PDF (`hybrid_labels`)**: 100% vector geometry combined with 300 DPI transparent label-only PNG patches for Thai/LaTeX annotations (non-searchable text).
- **TikZ / PGFPlots (`standalone_xelatex`)**: Native LaTeX source verified with `xelatex -no-shell-escape`, supporting `Sarabun` or user-installed `TH Sarabun New` fonts.

## 39–41. Shortcuts, Troubleshooting & Limitations
- **Shortcuts**: `Ctrl/⌘+Z` (Undo), `Ctrl/⌘+Y` (Redo), `Esc` (Cancel step / Close dialog), `Enter` (Finish polygon / Run command).
- **Known Limitations**: Client-side 2D only (no 3D, CAS, or cloud sync); IndexedDB is origin-scoped (export `.thaigeo` backups before switching domains/devices).


---

## New in `v1.1.0-rc.1` (Advanced Graphing & Analytic Geometry)
- **12-Category Grouped Toolbar & Search**: Single-row categorized dropdown toolbar with last-used tool memory per group, Thai/English tool search (`toolbar-search-input`), and `Escape` dismissal with focus restoration.
- **5-Point General Conic & 4-Point Rotated Parabola**: Available in the **Conics** category or via `ConicThrough5(A, B, C, D, E)` and `ParabolaThrough4(A, B, C, D[, branchIndex])`, with Inspector Branch 1/2 switching.
- **Transformed-Object Interoperability**: Directly intersect, measure, or construct on dilated, translated, rotated, reflected, and nested transformed circles, lines, segments, and rays.
- **Square Cartesian Grid (1:1)**: Shared `{1, 2, 5} × 10^k` grid spacing on both X and Y axes across zoom, pan, resize, sidebar collapse/expand, mobile viewports, and SVG/PNG/PDF/TikZ exports.
- **Draggable LaTeX Labels**: Drag object labels directly and edit KaTeX formulas (`$a_1$`, `$f(x)=x^2+3x+5$`, `$\frac{ax+b}{\sin x}$`) and mixed Thai/English captions.
- **Polar, Implicit, Inequalities & Numerical Calculus**: Full command & UI support for `Polar`, `PolarSquared`, `Implicit`, `Inequality`, `Region`, `Integral`, `AreaBetween`, `PolarArea`, `RegionArea`, `ArcLength`, `DerivativeAt`, `TangentAt`, `NormalAt`, and `NumericalIntersect`.

- **Improved in `1.1.0-rc.2`**: Single unambiguous **Displayed label** field with automatic `$...$` LaTeX detection (Enter/blur to commit, Escape to cancel), separated from **Reference Name** in Advanced Properties; adaptive sub-pixel smooth conic rendering; and unified custom LaTeX export across transformed points (`B'` → `$\frac{A}{B}$`), TikZ, Hybrid PDF, and SVG.


## Project Saving, Dynamic Label Values & Leader Lines (`v1.1.0-rc.3`)
- **Save to Project Library (Ctrl+S)** stores projects in browser-local IndexedDB (separate per origin: localhost, preview, production) without downloading a file. **Save Project File (.thaigeo)** downloads a portable backup file transferable to other computers.
- **Dynamic Values**: Choose `Label & value` or `Value only` to display live Cartesian/polar coordinates, segment lengths, angles, areas, perimeters, circle metrics, or line equations/slopes automatically as objects move.
- **Color Inheritance & Leader Lines**: Choose `Inherit object` for label color, and enable optional solid/dashed/dotted leader lines under **Advanced label options**.


## Interactive Lesson Decks (`v1.2.0-rc.1`)
- Click **Lesson Decks** in the header to create, open, rename, duplicate, or delete interactive teaching decks.
- Each slide holds an independent, validated `GeometryDocument` snapshot. Add blank slides, copy the current board, add saved projects from the Project Library, or batch-import multiple `.thaigeo` files, reorder slides, and add optional teaching notes.
- **Classroom Presentation Mode**: Drag points, adjust sliders, zoom/pan live, and navigate with Left/Right arrow keys. Temporary edits stay isolated per slide without overwriting prepared material; use **Reset Slide** or **Save State** explicitly.
- **Portable Files & Multipage PDF**: Export/import portable `.thaigeodeck` files and export all slides into a single **Multipage Hybrid Publication PDF** (one page per slide with titles and full MathJax/Thai typography).
