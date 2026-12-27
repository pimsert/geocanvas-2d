# ThaiGeo Studio User Manual (Version 1.3.0)

> This is the canonical English user manual for **ThaiGeo Studio `v1.3.0`** (matching 1:1 in structure and stable `sec-*` IDs with [คู่มือการใช้งานภาษาไทย](USER_MANUAL_TH.md) per [A8_MANUAL_CONTENT_SPEC.md](A8_MANUAL_CONTENT_SPEC.md)).

---

<a id="sec-getting-started"></a>
## 1. Getting Started

- **Purpose**: **ThaiGeo Studio** is an independently developed, 100% client-side browser application for interactive 2D dynamic geometry, analytic conics, polar and implicit graphing, Boolean inequality regions, numerical calculus, interactive Lesson Decks, GeoGebra `.ggb` import, and publication-grade academic export—designed for mathematics teachers, university lecturers, students, and researchers (Thai & English).
- **Browser Requirements**: Any modern browser supporting ES2022, SVG, Canvas 2D, Pointer Events, and IndexedDB (Chromium/Chrome/Edge, Firefox, WebKit/Safari). No account sign-in, backend server, or external upload is required.
- **`v1.3.0` & Current `main` Scope**: **61 active tools** across **12 categorized groups**, **64 distinct named commands (+2 aliases = 66 catalog entries)**, and **82 built-in interactive demos** (`DEMO_PROJECTS`, expanded from 79 demos in the immutable `v1.3.0` release tag), all rendered on a strictly **1:1 square Cartesian grid** (`gridStepX === gridStepY`) across zoom, pan, resize, panel toggles, and exports.
- **Quick Start**: See the [English Quick Start Guide](QUICK_START_EN.md) for 6 concise five-minute workflows.

---

<a id="sec-workspaces"></a>
## 2. Geometry Studio & Dual Workspaces

- **Purpose**: Separate single-figure authoring (`.thaigeo`) from multi-slide classroom decks (`.thaigeodeck`) while sharing the same Geometry Engine and Persistence Layer.
- **Access**: Use the **Workspace Switcher** in the top Header to switch between **Geometry Studio** and **Lesson Deck Studio**.
- **Interface Overview**:
  - **Header**: Workspace Switcher, workspace-contextual File menu, 82-Demo menu, Undo/Redo, Light/Dark theme, TH/EN locale switch, Export Figure button (in Geometry Studio), Construction Protocol, History panel, and Quick Help (`?`).
  - **12-Group Toolbar**: Remembers the last-used tool per group and includes Thai/English tool search across `select`, `points`, `lines`, `constructions`, `circles`, `polygons`, `centers`, `conics`, `graphs`, `transform`, `measure`, and `annotate`.
  - **Object Explorer**: Real-time coordinates, lengths, angles, areas, equations, and interactive sliders, with in-header collapse and subtle canvas-edge reopen buttons.
  - **Geometry Board**: Isotropic 1:1 coordinate canvas with a floating bottom-right canvas toolbar (Zoom In/Out, Reset View, Axes/Grid, Snap) automatically hidden in Presentation Mode and exports.
  - **Properties Inspector**: **Collapsed by default** to prevent layout jumps during construction or dragging; opens on demand via Context Menu → Object Properties or the right-edge toggle.
  - **Command Bar**: Direct mathematical command entry for all 66 catalog entries with autocomplete and validation feedback.
- **Expected Behavior**: Switching workspaces isolates active project/deck state, selection, Undo/Redo history, dirty state, and crash recovery drafts cleanly.
- **Common Mistake**: Confusing whether `Ctrl+S` saves a Geometry Project or a Lesson Deck — check the active workspace indicator in the Header before saving.

---

<a id="sec-basic-geometry"></a>
## 3. Basic Geometry Construction

- **Purpose**: Build Euclidean primitives linked by a Directed Acyclic Graph (DAG) dependency engine.
- **Core Tool Groups**:
  - **Select / Move (`select`)**: Select objects, drag free or constrained points, and pan the board.
  - **Points (`points`)**: Free Point (`point`), Point on Object (`point_on_object` — line, segment, ray, circle, arc, polygon boundary), Intersect (`intersect`), **Midpoint / Center (`midpoint`)**, and Orthogonal Projection (`projection`).
  - **Lines (`lines`)**: Line (`line`), Segment (`segment`), Ray (`ray`), and Vector (`vector`).
  - **Circles & Polygons (`circles`, `polygons`)**: Circle (Center & Point, Center & Radius, 3 Points), Triangle (`triangle`), Arbitrary Polygon (`polygon` — click starting vertex or press `Enter` to close), and Regular Polygon (`regular_polygon`, $3 \le n \le 24$).
  - **Constructions & Triangle Centers (`constructions`, `centers`)**: Perpendicular Line, Parallel Line, Perpendicular Bisector, Internal/External Angle Bisector, Circle Tangents, and Triangle Centers (`Centroid` $G$, `Circumcenter` $O$, `Incenter` $I$, `Orthocenter` $H$, `Circumcircle`, `Incircle`).
- **Mathematical Semantics & Degeneracy Recovery**:
  - Every derived object is recomputed from its construction definition and parent IDs, never frozen as static coordinates.
  - For any non-equilateral triangle, the Euler line passes through $O, G, H$ with exact ratio $GH = 2 \cdot OG$ (for an equilateral triangle $O = G = H$ coincide, so the Euler line is safely `undefined`; collinear vertices likewise mark triangle centers `undefined`).
  - Degenerate states (collinear 3-point circles, disjoint intersections, zero radii) mark dependents `undefined` without throwing uncaught exceptions and recover automatically with original Object IDs once parents return to valid positions.
- **Relevant Examples**: `demo-linear`, `demo-circle-constrained`, `demo-triangle-circumcircle`, `demo-dependency-chain`, `demo-triangle-centers`, `demo-euler-line`, `demo-nine-point-circle`.
- **Common Mistake**: Trying to drag a derived point (such as a midpoint or intersection) — drag its parent Free Point or Point on Object instead.

---

<a id="sec-advanced-tools"></a>
## 4. Advanced Native Geometry Tools

Native `v1.3.0` geometry capabilities for secondary, university, and Olympiad constructions:

1. **Unified Parameter Dialog (`ToolParameterDialog`)**:
   - Opens automatically once reference objects are selected for **Dilate**, **Rotate**, **Circle with Radius**, **Regular Polygon**, **Angle with Given Size**, and **Segment with Given Length**.
   - Features autofocus, `Enter` to confirm, `Esc` to cancel cleanly (zero leaked objects), inline validation, and clickable chips for sliders, variables, measurements, and segments.
2. **Segment with Given Length (`segment_given_length`) & Compass (`compass`)**:
   - Accepts constants, variables, sliders, length measurements, segments, polygon edges, and arithmetic expressions (`L/2`, `s1 + s2`, `sqrt(2)*L`).
   - Uses a hidden dynamic circle with a rotatable constrained `point_on_object` endpoint so the segment stays rotatable while preserving exact length. Non-positive or non-finite radii/lengths are strictly rejected.
3. **Native Arcs & Sectors (`semicircle`, `circular_arc`, `circumcircular_arc`, `circular_sector`, `circumcircular_sector`)**:
   - For native **Circular Arc** and **Circular Sector**, placing a new endpoint `C` constrains `C` as a draggable `point_on_object` on a hidden auxiliary circle centered at `A` through `B`, preserving $AB = AC$ dynamically (clicking an existing off-circle point creates a projected ray-circle intersection without mutating the existing point).
   - Exact mathematical measurement formulas (with $\theta$ in radians):
     - Arc length (`Perimeter(arc)` or `ArcLength(arc)`): $L = r\theta$
     - Sector area (`Area(sector)`): $A = \frac{1}{2}r^2\theta$
     - Sector perimeter (`Perimeter(sector)`): $P = 2r + r\theta$
4. **Automatic Right-Angle Markers, Reflex/Directed Angles & Angle Given Size**:
   - Newly constructed 3-point and 2-line angles default to `angleMarkerMode: 'auto'`, displaying a right-angle square whenever $|\theta - \pi/2| < 10^{-3}$ radians; switchable between `Auto`, `Arc`, and `Right ∟` in Properties Inspector.
   - Four Angle Types: **Interior (`0–180°`)**, **Reflex (`180–360°`)**, **CCW Directed (`0–360°`)**, and **CW Directed (`0–360°`)**.
   - **Angle with Given Size (`angle_given_size`)** supports degrees (`30°`, `90°`), radians (`pi/3`, `pi/2`), sliders, and existing angle references (`ang1/2`, `2*ang1`) in CCW or CW direction without degree/radian double-conversion.
   - The **Angle** tool can also click a Polygon to create all interior angles (including concave vertices $> 180^\circ$) or click two linear objects for a 2-line angle.
5. **Polygon Edge References & Boundary Intersections**:
   - **Perpendicular Line, Parallel Line, Orthogonal Projection, Midpoint, and Perpendicular Bisector** directly accept Polygon edges (including transformed polygons). Altitudes and projections use unclamped **Supporting Line** semantics so obtuse triangle altitudes behave accurately.
   - **Intersect** computes finite-boundary intersections between linear objects, circles, and polygons (up to 64 branches, supporting concave polygons).
6. **Circle/Conic Centers & Transformed-Object Interoperability**:
   - **Midpoint / Center** constructs dynamic centers of circles and central conics (parabolas report a clear diagnostic that they have no finite center).
   - Transformed objects (`Translate`, `Reflect`, `Rotate`, `Dilate`) compose natively with `Intersect`, measurements, and downstream constructions (`demo-dilated-circle-intersect`).
- **Known Limitations**: `Polygon × Conic` intersections and dynamic slider `n` for Regular Polygons are deferred to `v1.4+`.

---

<a id="sec-labels-selection"></a>
## 5. Labels, Styling & Multi-Selection

- **Object Context Menu (`ObjectContextMenu`)**:
  - In **Select / Move** mode, right-click any object on the canvas, long-press (~520 ms) on touch screens, or right-click / tap `⋯` in Object Explorer to Show/Hide Object, Show/Hide Label, **Edit Label / LaTeX**, open Object Properties, or Delete (with cascade confirmation).
  - **Edit Label / LaTeX**: Edits only the displayed label (`labelMode`/`labelCaption`) with live KaTeX preview and quick math buttons (`A₁`, `A'`, `α`, `θ`, `a/b`, `AB̄`, `√x`, `π`) while preserving Reference Name and DAG integrity (Reference Rename stays safely under Properties Inspector → Advanced).
- **Label Color Inheritance & Dynamic Values**:
  - New objects default to `labelColorMode: 'inherit_object'`, dynamically matching the object's stroke/point color. Labels can be dragged directly on the canvas, linked with optional Leader Lines, and set to `Label & value`, `Value only`, or dynamic `{{expr}}` interpolation.
- **Multi-Selection & Non-Destructive Soft Halo**:
  - Selected objects display a **Soft Halo** layer behind them, preserving true stroke and label colors while never appearing in exports or slide thumbnails.
  - Supports `Ctrl/⌘ + Click` toggle, `Shift + Drag` Marquee Selection, `Ctrl/⌘ + A` select-all visible objects, and right-clicking a selected object for the **Bulk Context Menu** (Hide/Show All, Change Color, Duplicate, Bulk Delete in one Undo transaction).
- **Academic Markers (`annotate`)**: Text/LaTeX, Right-Angle, Equal-Length Ticks (1–3), Equal-Angle Arcs (1–3), and Parallel Chevrons (1–2).
- **Relevant Examples**: `demo-p6-pythagorean`, `demo-p6-isosceles`, `demo-p6-parallel`, `demo-a4-publication-latex-labels`.

---

<a id="sec-graphing-calculus"></a>
## 6. Mathematical Graphing & Numerical Calculus

All expressions are parsed by a safe recursive-descent AST engine (**zero `eval` or `new Function`**):

- **Functions & Parametric Curves**: Enter `f(x) = a*x^2 + b*x + c` or `Curve(x(t), y(t), t, tMin, tMax)` in the Command Bar with automatic discontinuity splitting for functions like `1/x` and `tan(x)` (`demo-p4-quadratic`, `demo-p4-discontinuities`, `demo-p4-parametric`).
- **General Conics (`conics`)**: Supports `Parabola`, `Ellipse`, `Hyperbola`, general quadratic `Conic("Ax^2+Bxy+Cy^2+Dx+Ey+F=0")`, **5-Point Conic (`ConicThrough5`)**, **4-Point Rotated Parabola (`ParabolaThrough4` branch 0/1)**, and dynamic `ConicFeature` extraction (`demo-a1-*`, `demo-conic-5-points`, `demo-parabola-4-points`).
- **Polar Curves (`Polar`, `PolarSquared`, `PolarPoint`)**: Supports polar grids, explicit $r = f(\theta)$ and squared-radius $r^2 = g(\theta)$ curves, and dependent `PolarPoint` (`demo-a2-*`).
- **Implicit Curves (`Implicit`)**: Extracts $F(x,y) = 0$ via viewport-aware Marching Squares with bisection refinement and saddle stitching (closing loops such as `x^3 + y^3 = 3*x*y` in `demo-a3-folium`).
- **Inequality Regions (`Inequality`, `Region`)**: Supports `<`, `<=`, `>`, `>=`, chained bounds (`1 <= x^2 + y^2 <= 4`), Boolean `intersection` / `union`, and hatch patterns (`demo-a4-*`).
- **Numerical Calculus**: `Integral` (`midpoint`, `trapezoid`, `simpson`, `adaptive_simpson`), `AreaBetween`, `PolarArea` ($\frac{1}{2}\int r^2\,d\theta$), `RegionArea`, `ArcLength`, `DerivativeAt`, `TangentAt`, `NormalAt`, and `NumericalIntersect` (`demo-a5-*`).
- **Important Note (Exact vs. Numerical)**: Numerical calculus commands and implicit contour extraction are **finite-budget numerical approximations**, not symbolic CAS proofs. Singularities, viewport clipping, and repeated polar traversal are explicitly disclosed via inspector warnings.
- **Full Command Catalog**: See [Command Reference](COMMAND_REFERENCE.md) (all 66 catalog entries).

---

<a id="sec-lesson-deck"></a>
## 7. Lesson Deck Studio

- **Purpose**: Author multi-slide interactive lessons where every slide holds an independent, fully editable `GeometryDocument`.
- **Access**: Switch to **Lesson Deck Studio** via the Workspace Switcher or **File → Deck Library**.
- **Core Workflows**:
  - **Horizontal Filmstrip**: Bottom slide rail with debounced live thumbnails (non-destructive, zero extra Undo entries), Drag & Drop reordering, collapsible Compact Navigation Bar, and toggleable Teaching Notes Popover (up to **100 slides/deck** and **500 objects/slide**).
  - **Adding Slides**: Add blank slides, duplicate the active slide, import from the Project Library, or multi-import `.thaigeo`/`.ggb` files via **Batch Import**.
  - **Contextual Menus**: `Ctrl+S` / Header Save persists the entire deck in one action; the Filmstrip **Export** dropdown clearly separates **Export Entire Deck** (Multipage PDF, `.thaigeodeck`) from **Export Current Slide** (SVG/PNG/PDF/TikZ, `.thaigeo`).
- **Security**: Imported `.thaigeodeck` slide thumbnails are always regenerated locally from validated geometry to prevent SVG XSS.

---

<a id="sec-presentation"></a>
## 8. Classroom Presentation Mode

- **Purpose**: Full-canvas classroom presentation with consistent framing across displays and projectors.
- **Access**: Click **Present** in Lesson Deck Studio (or Presentation Mode in Geometry Studio).
- **Presentation View Consistency**:
  - **Auto Fit (default)**: Automatically frames visible content (excluding axes, grid, hidden objects, and infinite lines/rays) at strict 1:1 aspect ratio without refitting while dragging points.
  - **Saved View**: Uses per-slide `presentationView` framing metadata (`Save Presentation View` saves framing only, never temporary dragged coordinates).
  - **Uniform Scale**: Maintains uniform world scale across slide transitions.
- **Single-Row Auto-Hide Toolbar (`DeckPresentationBar`)**: Auto-hides after ~3.8 s (hover bottom edge to reveal or click Pin), provides Zoom In/Out, Fit View, and slide navigation (`←`/`→`), and hides floating canvas controls and context menus.
- **Temporary Exploration vs. Saved Slide**: Dragging points or sliders during Presentation Mode is isolated per slide and does not overwrite prepared material. Click **Reset Slide** to restore or **Save State** to commit changes intentionally.

---

<a id="sec-geogebra-import"></a>
## 9. GeoGebra Import & Batch Import

- **Purpose**: Import 2D GeoGebra `.ggb` constructions as live, editable, dynamic ThaiGeo Studio objects (an independently developed format parser, not an embedded GeoGebra runtime).
- **Access**:
  - **Single File**: **File → Open Project File (`.thaigeo` / `.ggb`)** opens a review dialog with structured diagnostics before committing.
  - **Batch Import**: **File → Batch Import (`.ggb` / `.thaigeo`)** or Drag & Drop multiple files into Geometry Studio or directly into a new/existing Lesson Deck (1 file = 1 slide, reorderable and renameable before commit).
- **Supported Constructions**: Points, built-in `xAxis`/`yAxis` references, lines/segments/rays/vectors, circles (including segment-length and expression radii), arcs, semicircles, sectors, general and regular `Polygon(P, Q, n)`, perpendicular/parallel/bisector/tangent lines, transformations (`Rotate`, `Mirror`/`Reflect`, `Translate`, `Dilate`), intersections (including polygon boundaries), 3-point/2-line/interior angles (`angleStyle` 0, 1, 2 & right-angle squares), and safe plain/LaTeX `text` annotations.
- **Diagnostics & Unsupported Content**:
  - Reports separate source counts (`imported`/`total`) from internal helpers (`helperCount`) and categorize omissions (`unsupportedCommands`, `unsupportedElements`, `missingDependencies`, `invalidGeometry`, `intentionalOmissions`) without silently freezing unsupported objects as static points.
  - **Intentionally Unsupported**: GeoGebra JavaScript, GGBScript, custom macros/tools, animations, scripted dynamic text concatenation, general conic import, `Locus`, `Spline`, `Sequence`/lists, 3D geometry, CAS, spreadsheets, and embedded images.
  - **Security Bounds**: Reads root `geogebra.xml` only (≤ 10 MiB archive, ≤ 4 MiB expanded XML, ≤ 256 entries, CRC32 verified, DTD/entity rejected, zero `eval`). No `.ggb` export is provided; save as `.thaigeo` or `.thaigeodeck`.
- **Technical Details**: See [GEOGEBRA_IMPORT.md](GEOGEBRA_IMPORT.md).

---

<a id="sec-save-recovery"></a>
## 10. Saving, Backups & Recovery

- **Local Autosave vs. Explicit File Saving**:
  - **Background Autosave**: Silently saves crash-recovery drafts to browser IndexedDB (`ThaiGeoStudioDB` schema `v2`) on persistent edits and detects multi-tab revision conflicts.
  - **Save (`Ctrl/⌘ + S`) & Save As (`Ctrl/⌘ + Shift + S`)**:
    - First-time Save (or `Save As`) opens the **Unified Save Dialog** with independent checkboxes for **Device File (`.thaigeo` / `.thaigeodeck`)** and **Local Library (IndexedDB)**.
    - On browsers supporting the **File System Access API** (e.g., desktop Chromium/Edge), subsequent `Ctrl+S` writes directly to the remembered file handle without reopening the dialog; if permission expires, the app re-prompts or falls back to download rather than falsely reporting success.
    - On browsers without File System Access API (e.g., Firefox/Safari), Device File saving uses standard browser file download.
- **Unsaved Changes Guard**: Prompts **Save / Discard / Cancel** before destructive New, Close, or Demo-load actions, plus `beforeunload` warning before closing a dirty tab.
- **IndexedDB Limitations & Backup Practice**:
  - IndexedDB storage is strictly **browser-, profile-, and origin-isolated** (`localhost`, Vercel preview URLs, and `https://geocanvas-2d.vercel.app/` do not share data). Clearing browser storage or switching devices erases Local Library entries.
  - **Recommended Practice**: Regularly export portable **`.thaigeo`** (≤ 5 MB, ≤ 2,000 objects) and **`.thaigeodeck`** (≤ 20 MB, ≤ 100 slides) backups outside the browser. Legacy `GeometryDocument` schema `v1–v9` files migrate deterministically to `v10` in memory without modifying original files on disk.

---

<a id="sec-academic-export"></a>
## 11. Academic & Publication Export

- **Access**: Click **Export Figure** in the Geometry Studio Header, or use the Filmstrip **Export** dropdown in Lesson Deck Studio (choosing Entire Deck vs. Current Slide).
- **Framing Options**: Choose **Fit Content** (default for slide export) or **Current View**, with a live SVG preview preserving the 1:1 square grid.
- **Supported Formats**:
  - **Standalone SVG**: Pure vector XML with zero `<script>` and zero `<foreignObject>`; LaTeX formulas render as self-contained MathJax SVG `<path>` glyphs with UTF-8 Thai support.
  - **High-DPI PNG**: `150 / 300 / 600 / 1200 DPI` with genuine `pHYs` physical DPI metadata and optional transparent background.
  - **Pure Vector ASCII PDF (`vector_ascii`)**: 100% vector geometry with built-in Helvetica ASCII labels; **omits Thai/LaTeX labels** with explicit pre-export warnings.
  - **Hybrid Publication PDF (`hybrid_labels`)**: 100% vector geometry with 300 DPI transparent PNG patches for Thai/LaTeX labels (label text is non-searchable).
  - **Multipage Deck PDF**: Exports all Lesson Deck slides into a single multipage Hybrid Publication PDF (supporting `Saved View` or `Auto Fit`).
  - **TikZ / PGFPlots (`standalone_xelatex`)**: Native LaTeX source compiled with `xelatex -no-shell-escape`, supporting Thai fonts (`Sarabun` or user-installed `TH Sarabun New`) — recommended for journals and theses requiring fully searchable vector Thai + LaTeX PDFs.
- **Relevant Examples**: `demo-p6-thai-worksheet`, `demo-a4-publication-latex-labels`.

---

<a id="sec-shortcuts-gestures"></a>
## 12. Keyboard Shortcuts & Canvas Gestures

Key shortcuts (full context rules in [KEYBOARD_SHORTCUTS.md](KEYBOARD_SHORTCUTS.md)):

- **Saving**: `Ctrl/⌘ + S` (Save — captured even inside text inputs so browser Save Webpage never fires), `Ctrl/⌘ + Shift + S` (Save As).
- **Editing & History**: `Ctrl/⌘ + Z` (Undo), `Ctrl/⌘ + Y` or `Ctrl/⌘ + Shift + Z` (Redo), `Delete` / `Backspace` (Delete selected object(s)).
- **Selection & Opening**: `Ctrl/⌘ + A` (Select all visible objects when not typing in an input), `Ctrl/⌘ + Click` (toggle selection), `Shift + Drag` (Marquee Selection), `Ctrl/⌘ + O` / `Ctrl/⌘ + N` (open Project Library or Deck Library according to active workspace).
- **Drawing & Cancellation**:
  - **Right-click on Canvas (with any construction tool active)**: Immediately cancels staged steps/previews and switches to **Select / Move** without opening any context menu.
  - **Right-click on an object (in Select / Move mode)**: Opens Object Context Menu (or Bulk Context Menu).
  - **`Esc`**: Closes open modals, dialogs, popovers, or context menus first; otherwise cancels active construction to `Select / Move` or clears selection.
  - **`Enter`**: Finishes polygon construction (`polygon` tool), executes Command Bar input, or confirms `ToolParameterDialog`.
- **Presentation Mode**: `←` (Previous slide), `→` (Next slide).

---

<a id="sec-limitations-faq"></a>
## 13. Known Limitations & FAQ

Full technical reference in [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) and [GEOMETRY_TOOL_COVERAGE_MATRIX.md](GEOMETRY_TOOL_COVERAGE_MATRIX.md):

- **Client-Side 2D Scope**: No user accounts, automatic cloud sync, 3D geometry, or symbolic CAS.
- **GeoGebra `.ggb` Scope**: Verified 100% across the tested corpus (6 core / 27 extended files), not universal `.ggb` compatibility; scripts, macros, 3D, CAS, Locus, and unsupported commands are omitted with explicit diagnostics.
- **Implicit Curves & 4-Point Parabolas**: Non-sign-changing zero sets (e.g., isolated point $x^2 + y^2 = 0$) cannot be extracted by marching squares (`possible_unresolved_zero_set`); 4-point parabola branches can swap indices `0`/`1` across axis angle $0/\pi$ (disclosed via warnings).
- **PDF Typography**: Use **Hybrid Publication PDF** for general documents or **TikZ/XeLaTeX** for fully searchable vector Thai + LaTeX PDFs.
- **Mobile Hardware**: Verified on Chromium, Firefox, and WebKit desktop and emulated responsive viewports; physical iOS/Android hardware touch testing has not been performed.
- **Deferred to `v1.4+`**: `Polygon × Conic` intersections, dynamic slider `n` for Regular Polygons, Locus, Circle Inversion, Polyline, and Attach/Detach Point.

### Frequently Asked Questions (FAQ)
1. **Why is my Local Library empty on a new computer?** — Local Library data lives only in the original browser's IndexedDB. Import your `.thaigeo` or `.thaigeodeck` backup files on the new machine.
2. **Why don't projects saved on `localhost` or a Preview URL appear on the production URL?** — Browsers isolate IndexedDB per origin. Export `.thaigeo`/`.thaigeodeck` files from the source origin and import them on the target origin.
3. **Why were some objects omitted when importing a `.ggb` file?** — Check the Import Review Diagnostics modal; objects relying on scripts, 3D/CAS/Locus, or unsupported commands are transparently omitted without corrupting valid constructions.
