# Changelog

All notable changes to **ThaiGeo Studio** are documented in this file.

## [1.3.0] — 2026-12-25 (Official Production Release)

- **Phase A7 — Official Production Release `v1.3.0`**:
  - Product Owner Final Manual UAT passed **10/10 PASS, 0 FAIL** on approved Release Candidate `v1.3.0-rc.1` (`f1ff2e31eb4323ae928668826dc0b12f5660a0af`) across Geometry & GeoGebra, Save & Recovery, Lesson Deck, and Academic Export (Hybrid Publication PDF & Multipage Deck PDF).
  - Finalized version `1.3.0` across `package.json`, `package-lock.json`, `README.md`, `CHANGELOG.md`, `docs/PHASE_STATUS.md`, `docs/RELEASE_NOTES_1.3.0.md`, `docs/RELEASE_CHECKLIST.md`, and `docs/FEATURE_TEST_MATRIX.md` under strict Feature Freeze.

## [1.3.0-rc.1] — Release Candidate Stabilization & Final QA

- **Phase A6 — Feature Freeze, Comprehensive Audit & Release Candidate Verification**:
  - Recorded Product Owner Manual UAT acceptance for Phase A5.4 (9/9 PASS) and Phase A5.3 Arc/Sector measurement acceptance (17/17 PASS), preserving historical Phase A4.1 (9/9), A4.7 (21/21), and A5/A5.1/A5.2 acceptance records accurately.
  - Added `tests/unit/phaseA6ReleaseAuditV13.test.ts` verifying mathematical degeneracies (coincident points, parallel line intersections, zero/negative radii & lengths, negative dilation scaling, dynamic recovery), legacy `.thaigeo` `v1 → v10` & `v8 → v10` migration, untrusted `.thaigeodeck` SVG thumbnail sanitization against XSS, malformed `.ggb` ZIP rejection, multi-format export fidelity (SVG, TikZ, Vector PDF with Thai/LaTeX/right-angle/reflex/arc/sector/hidden objects), and classroom/deck performance budgets.
  - Completed Security & Privacy Audit (`npm audit`: **0 vulnerabilities** across 289 total / 24 prod dependencies; zero `eval`/`new Function` in app code; zero tracked `.ggb`/`.thaigeo`/secret files; `.thaigeodeck` thumbnails always regenerated locally; `.ggb` ZIP bomb & script isolation verified).
  - Prepared full v1.3.0 Release Candidate documentation: `docs/RELEASE_NOTES_1.3.0.md`, updated `docs/PHASE_STATUS.md`, `docs/FEATURE_TEST_MATRIX.md`, `docs/RELEASE_CHECKLIST.md`, `docs/KNOWN_LIMITATIONS.md`, `docs/SECURITY_AUDIT.md`, and `docs/ROLLBACK_PLAN.md`.

## [1.3.0-beta.5] — Final Drawing Workflow Polish & Measurement Verification (unreleased)

- **Phase A5.4 — Task 1 (Right-Click to Select/Move & Escape Consistency)**:
  - Added shared `src/tools/toolSession.ts` (`clearConstructionSession`, `cancelConstructionAndSwitchToSelect`) so cancelling an active construction session synchronously clears staged points, previews, hints, pending parameter dialogs, and segment-radius picking while switching `ToolController`, `GeometryEngine`, and `UIStore` to `select` without creating stray objects or Undo transactions.
  - Updated `GeometryBoard.tsx` context-menu handler: when any construction tool is active, right-clicking anywhere on the canvas (empty space or object) cancels the in-progress session, switches immediately to Select/Move, and suppresses both Object Context Menu and Browser Context Menu (allowing immediate drag on the next pointer event); when Select/Move is already active, Object Context Menu and Bulk Context Menu behavior is preserved unchanged across both Geometry Studio and Lesson Deck Studio Edit Mode without affecting Presentation Mode.
  - Unified `Escape` handling across `App.tsx` and `Toolbar.tsx` so open modals, `ToolParameterDialog`, toolbar dropdown popovers, and `ObjectContextMenu` close first (without interfering with typing in inputs/textareas), followed by cancelling active construction tools to Select/Move.
- **Phase A5.4 — Task 2 (Arc Length & Sector Area/Perimeter Verification)**:
  - Verified exact mathematical formulas (`L = rθ`, `A = ½r²θ`, `P = 2r + rθ`) across minor, 180°, reflex (> 180°), semicircle, and circumcircular arcs/sectors with dynamic updates, expression references, `.thaigeo` Save/Load, and SVG/TikZ export.
  - Extended Command Bar `ArcLength(arc)` to also accept `circular_arc` directly alongside `Perimeter(arc)`, updated `Area`/`Perimeter`/`ArcLength` catalog signatures, renamed `perimeter` tool label to **วัดเส้นรอบรูป / ความยาวส่วนโค้ง** / **Perimeter / Arc Length**, and added TH/EN search keywords for discoverability.

## [1.3.0-beta.4] — Implicit Curve & Circular Construction Bug Fixes (unreleased)

- **Phase A5.3 — Task 1 (Implicit Curve Rendering Accuracy)**:
  - Fixed `evaluator.ts` `implicit_curve` evaluation to honor `viewportOverride` (`bbox`) so Zoom/Pan dynamically re-extracts contours for the active viewport.
  - Hardened `extractImplicitContour` in `implicitContour.ts`: upgraded default sampling grid (`48 / 96 / 128`) and bisection refinement (`10` iterations, `~1000×` lower residual), fixed pole-rejection false positives (`endMax` criterion), added Simulation-of-Simplicity exact-zero corner classification, connected near-singular saddle cells cleanly through the saddle point (closing the Q1 loop of `x^3 + y^3 = 3*x*y` and Lemniscate without gaps), and deduplicated consecutive identical vertices in `traceChain`.
- **Phase A5.3 — Task 2 (Constrained Endpoint for Circular Arc & Sector)**:
  - Updated `ToolController` for native `circular_arc` and `circular_sector` (`center_start_end` only; `circumcircular_arc`/`circumcircular_sector` and GGB imports remain unchanged) so newly placed endpoint `C` is created as a draggable `point_on_object` constrained to a hidden auxiliary `circle_center_point(A, B)`, preserving `AB = AC` dynamically on drag; clicking an existing off-circle point creates a dynamic projected endpoint via ray-circle intersection without modifying the existing point.
- **Phase A5.3 — Task 3 (Midpoint / Center Discoverability)**:
  - Renamed `midpoint` tool to **จุดกึ่งกลาง / จุดศูนย์กลาง** / **Midpoint / Center**, added search keywords (`center`, `circle center`, `conic center`, `จุดศูนย์กลาง`, `ศูนย์กลางวงกลม`), and added explicit diagnostics when clicking a parabola or conic without a finite center.

## [1.3.0-beta.3] — Essential Geometry Tools & UX Completion (unreleased)

- **Phase A5.2 — Task 1 (Reflex & Directed Angle Tools)**:
  - Added `angle_three_points_cw` (Clockwise Directed Angle `0–360°`) alongside `angle_three_points` (Interior `0–180°`), `angle_three_points_reflex` (Reflex `180–360°`), and `angle_three_points_ccw` (Counterclockwise Directed `0–360°`) across `document.ts`, `evaluator.ts`, `JSXGraphAdapter.ts`, and `exportScene.ts`.
  - Added a dedicated **Angle Type** selector in `PropertiesInspector` separated from **Angle Marker Style** (`Auto` / `Arc` / `Right ∟`).
  - Ensured `Angle with Given Size` preserves 180–360° reflex/directed angles accurately for both CCW and CW directions, and added Command Bar `ReflexAngle(A, B, C)` and `DirectedAngle(A, B, C [, "cw"|"ccw"])`.
- **Phase A5.2 — Task 2 (Complete Unified Parameter Dialog UX)**:
  - Removed all 4 duplicate legacy inline parameter bars (`tool-params-rotate`, `tool-params-dilate`, `tool-params-radius`, `tool-params-regular`) from `Toolbar.tsx` so `ToolParameterDialog` is the sole parameter workflow, and updated legacy E2E tests accordingly.
- **Phase A5.2 — Task 3 (Segment with Given Length)**:
  - Added `segment_given_length` Canvas tool (Lines group) using `ToolParameterDialog` and Command Bar `Segment(A, lengthExpr)` supporting constants, variables, sliders, length measurements, segment references, and expressions (`L/2`, `2*L`) via a hidden dynamic circle + constrained rotatable `point_on_object` endpoint.
- **Phase A5.2 — Task 4 (Native Arc, Sector & Compass Construction Tools)**:
  - Added `semicircle`, `circular_arc`, `circumcircular_arc`, `circular_sector`, `circumcircular_sector`, and `compass` Canvas tools (Circles group) and Command Bar `Semicircle`, `CircularArc`/`CircleArc`, `CircumcircularArc`, `CircularSector`/`CircleSector`, `CircumcircularSector`, and `Compass` reusing native `circular_arc`/`circular_sector` and `parameterConstructions.ts`.
- **Phase A5.2 — Task 5 (Complete Measurement & Center Workflows)**:
  - Extended `midpoint` tool to construct dynamic Circle and Conic centers (`conic_feature` `center`), extended `angle` tool to construct all interior angles of a Polygon (including concave reflex interior vertices `> 180°` via signed winding) and 2-line angles, added `perimeter` tool (Polygon, Circle, Arc length, Sector perimeter), extended `area` to Circular Sectors, and added Command Bar `InteriorAngles(Polygon)`.
- **Phase A5.2 — Task 6 (GeoGebra Graphics Tools Coverage Audit)**:
  - Added `docs/GEOMETRY_TOOL_COVERAGE_MATRIX.md` auditing ThaiGeo Studio against GeoGebra Graphics Tools Manual with v1.4+ Roadmap items.

## [1.3.0-beta.2] — Native Geometry Construction & Dynamic Parameter Refinement (unreleased)

- **Phase A5.1 — Task 1 (Automatic Right-angle Markers)**:
  - Enabled automatic right-angle square markers (`emphasizeRightAngle: true`, `angleMarkerMode: 'auto'`) by default for newly constructed 3-point and 2-line angles across Canvas Tools and Command Bar, evaluated on exact unrounded radians (`|θ - π/2| < 1e-3`) via shared `shouldRenderRightAngleSquare` in both `JSXGraphAdapter` and `exportScene` (Canvas, Thumbnails, Presentation, SVG/PNG/PDF/TikZ).
  - Extended `angle_lines` evaluation to compute intersection vertex and arm rays (including Polygon edges via `edgeIndex`/`edgeIndex2`) so 2-line angles render dynamic arcs and right-angle squares.
  - Added an **Angle Marker Style** selector (`Auto` / `Arc` / `Right ∟`) in `PropertiesInspector` while preserving explicit marker settings of existing `.thaigeo` and GeoGebra-imported projects.
- **Phase A5.1 — Task 2 (Unified Contextual Tool Parameter Dialog)**:
  - Added `ToolParameterDialog.tsx` automatically opening when target & reference objects are selected for **Dilate**, **Rotate**, **Circle with Radius**, **Regular Polygon**, and **Angle with Given Size** — featuring autofocus, Enter/Escape support, inline validation, clickable variable/slider/measurement/segment chips, TH/EN labels, Light/Dark mode, and zero leaked objects on cancel.
- **Phase A5.1 — Task 3 (Dynamic Radius & Segment-based Circle Construction)**:
  - Added shared `parameterConstructions.ts` supporting constant radii, variables, sliders, length measurements, multi-variable expressions (`L/2`, `L1+L2`, `sqrt(2)*L`), direct Segment selection (including transformed segments), and Polygon edge selection on Canvas or via Command Bar `Circle(O, s)` / `Circle(O, s1 + s2)`.
  - Enforced strict mathematical validation rejecting non-positive, undefined, or non-finite radii without fallback circles.
- **Phase A5.1 — Task 4 (Angle with Given Size)**:
  - Added `angle_given_size` Canvas tool in the Measure/Angle category and Command Bar `Angle(A, B, angleExpr [, 'cw'|'ccw'])` supporting degrees (`30°`, `45°`, `90°`), radians (`pi/3`, `pi/2`), sliders, existing angle references (`ang1`, `ang1/2`, `2*ang1`, `-ang1`), and CW/CCW direction with zero degree/radian double-conversion.
- **Phase A5.1 — Task 5 & 6 (Interoperability Audit & Regression Tests)**:
  - Added `tests/unit/phaseA51NativeParameters.test.ts` and cross-browser `tests/e2e/phaseA51NativeConstruction.spec.ts`, preserving 338/338 core + 1,059/1,059 extended GeoGebra corpus compatibility.

## [1.3.0-beta.1] — GeoGebra Compatibility Expansion (unreleased)

- **Phase A5 — Task 1 (Preflight & Corpus Audit)**:
  - Confirmed Phase A4.7 Manual UAT passed 21/21 and audited the full 27-file real GeoGebra corpus (`1,059` source objects across 27 files: baseline `774/1,059` = `73.09%`, 15 Full / 8 Partial / 4 Failed).
- **Phase A5 — Task 2 (Built-in Coordinate References)**:
  - Added lazy hidden-helper resolution for built-in GeoGebra `xAxis` and `yAxis` references (`Intersect`, `Point`, `Line` parallel, `OrthogonalLine` perpendicular, `Mirror`, etc.) without mutating source counts or creating static fallbacks, unlocking all 4 previously failed axis-rooted files (`02-T11`, `02-T6-1`, `AG-14`, `complex-10-1`).
- **Phase A5 — Task 3 (Expanded Geometry Command Compatibility)**:
  - Upgraded `importer.ts` shape predicates to `isEffectivePoint` / `isEffectiveLinear` / `isEffectiveCircle` / `isEffectivePolygon` so transformed objects compose natively with all downstream constructions.
  - Added dynamic `Polygon(P, Q, n)` regular polygon import with generated `polygon_vertex` points and `segment_two_points` edges (with saved-coordinate orientation verification).
  - Added dynamic `Rotate(obj, angleExpr, center)` (both literal degrees like `80°`, `-90°` and safe angle-measurement expressions like `(-α)`), `Mirror`/`Reflect`, `Translate`, `Dilate`, `Ray`, and `Vector`.
  - Added dynamic `Circle(center, segment)` and `Circle(center, lengthExpr)` (e.g. `k + m`) via hidden `segment_length` measurements and `radiusExpr`.
  - Added `InteriorAngles(polygon)` and 2-line `Angle(linear1, linear2)` using dynamic intersection vertices and translated direction-vector arms matching saved GeoGebra angle values and styles.
  - Extended `Intersect` to support polygon boundaries (up to 32 branches matched against saved coordinates).
  - Added safe plain/LaTeX/mixed `text` element import to native `text_annotation` (with KaTeX allowlist validation and anchor/position support; dynamic script/concatenation expressions safely omitted).
- **Phase A5 — Task 4 & 5 (Label/Style Fidelity & Structured Diagnostics)**:
  - Added `fontFamily` (`serif`/`sans`) and `labelMode=9` (Caption & Value) handling.
  - Added structured `GgbImportDiagnostics` on `GgbImportReport` separating `helperCount` from source counts and categorizing omissions into `unsupportedCommands`, `unsupportedElements`, `missingDependencies`, `invalidGeometry`, and `intentionalOmissions`.
- **Phase A5 — Task 6 (Full Corpus Verification)**:
  - Full 27-file real corpus reached **27/27 Full Success** (**1,059/1,059** source objects = **100.00%**, **0 omissions**, **0 diagnostic mismatches**), while preserving the core 6-file **338/338** corpus, dynamic dragging, `.thaigeo`/`.thaigeodeck` persistence, and SVG/TikZ export.

## [1.3.0-alpha.9] — Final UX Polish & Polygon Geometry Operations (unreleased)

- **Phase A4.7 — Task 1 (Live Deck Thumbnail Updates)**:
  - Added non-destructive `refreshActiveSlideThumbnail` in `deckStore.ts` and debounced live thumbnail updates in `DeckSlideRail.tsx` (220ms during point/slider drag, ~70ms on committed edits/Undo/Redo), updating only the active slide without creating dirty state, pushing Undo history, or mutating saved thumbnails during Presentation Mode.
- **Phase A4.7 — Task 2 (Fix Export Preview in Lesson Deck Studio)**:
  - Fixed root-cause SVG `<clipPath id="tg-clip">` and `<marker id="tg-arrow">` DOM ID collisions in `svgExporter.ts` by emitting unique per-SVG IDs (`tg-clip-<seq>`, `tg-arrow-<seq>`) and `preserveAspectRatio="xMidYMid meet"`, resolving top-left clipping in Deck Export Preview caused by Filmstrip thumbnail `<clipPath>` elements.
- **Phase A4.7 — Task 3 (Non-destructive Soft Halo Selection Highlight)**:
  - Replaced orange stroke-override selection highlighting in `JSXGraphAdapter.ts` with a dedicated non-interactive Soft Halo layer behind selected objects (`layer: 2/3`), preserving true object colors and `inherit_object` label colors immediately while selected (single or multi-selection), across Light/Dark mode, and never appearing in Exports or Thumbnails.
- **Phase A4.7 — Task 4 (Polygon Edges as First-class Geometry References)**:
  - Added backward-compatible optional `edgeIndex` to `OrthogonalProjection`, `PerpendicularLine`, `ParallelLine`, `MidpointSegment`, and `PerpendicularBisector` schemas and evaluator (`getDefinedLinearOrPolygonEdge`), supporting Triangle, Quadrilateral, Regular Polygon, General Polygon, and Transformed Polygons with hover edge preview in construction modes and unclamped Supporting Line semantics for altitudes/projections.
- **Phase A4.7 — Task 5 (Polygon Boundary Intersection)**:
  - Added `intersectLinearPolygonBoundary`, `intersectCirclePolygonBoundary`, and `intersectPolygonPolygonBoundary` in `intersections.ts` and wired them into `evaluator.ts`, `ToolController`, and `commandRegistry.ts` (`Intersect`), widening `IntersectionPointSchema.branchIndex` (`0..64`) for concave polygons and polygon-polygon intersections with deduplication, vertex tangency, finite domain enforcement, and coincident/degenerate safety.

## [1.3.0-alpha.8] — Workspace Command Consolidation & Presentation Bug Fixes (unreleased)

- **Phase A4.6 — Task 1 (Contextual Workspace Menus)**:
  - Made Global Header File Menu, Quick New button, Status Badge click target, and `Ctrl+O` contextual to the active Workspace: Geometry Studio shows Geometry Project commands only; Lesson Deck Studio shows Lesson Deck commands (`New Deck`, `Deck Library / .thaigeodeck`, `Save Deck`, `Save Deck As`, `Batch Import Slides`, `Close Deck`) with zero accidental edits to the paused Geometry Studio project.
- **Phase A4.6 — Task 2 (Consolidate Save Workflow)**:
  - Removed the duplicate `btn-save-deck` button from `DeckSlideRail` so Header Save and `Ctrl+S` are the single unified Save entry point for both Workspaces.
  - Seeded `useSaveDestinationStore` when opening already-saved Projects/Decks from IndexedDB and routed Header File → Save through `triggerSmartSave('save')`, preventing Unified Save Dialog from reopening on already-saved work while saving all edited slides cleanly in one action.
- **Phase A4.6 — Task 3 (Consolidate Deck Export & Fix Export Preview)**:
  - Hid Global Header `btn-open-export` in Lesson Deck Studio and replaced Filmstrip `จัดการ / PDF` with a consolidated **Export** dropdown clearly separating **Export Entire Deck** (Multipage PDF, `.thaigeodeck`) and **Export Current Slide** (SVG/PNG/PDF/TikZ via `ExportFigureModal`, `.thaigeo`).
  - Fixed `computeContentBounds` in `exportScene.ts` to include arcs, sectors, curves, and angle vertices, fixed `ExportFigureModal` SVG preview sizing/stale cache, and defaulted slide export to `Fit Content` while preserving `Current View` choice.
- **Phase A4.6 — Task 4 (Presentation Controls)**:
  - Hid the white `floating-canvas-toolbar` completely in Presentation Mode so the single-row `DeckPresentationBar` is the sole view control bar.
  - Replaced `JSXGraphAdapter.zoomIn()` / `zoomOut()` with deterministic center-anchored bounding-box scaling (`0.8×` / `1.25×`) and exposed Zoom In, Zoom Out, and Fit/Reset View across desktop and overflow menu without mutating slide coordinates.
- **Phase A4.6 — Task 5 (Additional UAT Regression Fixes)**:
  - Updated `inferDisplayLabelMode` so bare LaTeX commands without `$` delimiters (e.g. GeoGebra angle captions like `\theta`) render via KaTeX instead of raw `\theta` text.
  - Updated `generateSlideThumbnailSvg` to auto-frame visible slide content (`boundsMode: 'content'`) with size-budget fallback so off-origin or complex slides render visible thumbnails instead of looking blank.
  - Scoped Geometry Project Draft Recovery / Conflict banners in `ProjectBanners.tsx` to Geometry Studio only while preserving recovery drafts intact.

## [1.3.0-alpha.7] — Mathematical Label Editing & Bulk Object Selection Refinement (unreleased)

- **Phase A4.5 — Task 1 (Context Menu: Edit Mathematical Label)**:
  - Replaced `Rename` in `ObjectContextMenu.tsx` with **Edit Label / LaTeX** (`แก้ไขป้ายชื่อ / LaTeX`), opening a compact popover with Live KaTeX Preview, quick math symbol buttons (`A₁`, `A'`, `α`, `θ`, `a/b`, `AB̄`, `√x`, `π`), Enter/Escape handling, and **Reset to Reference Name** — without opening Properties Inspector.
  - Strictly edits Display Label (`labelMode`/`labelCaption`) while preserving Reference Name, Object ID, and DAG dependencies (e.g. `Midpoint(A, B)`), keeping Reference Rename safely inside Properties Inspector → Advanced Properties.
- **Phase A4.5 — Task 2 (Default Label Color: Match Object Color)**:
  - Updated default geometric styles (`DEFAULT_POINT_STYLE`, `DEFAULT_LINE_STYLE`, `DEFAULT_CIRCLE_STYLE`, `DEFAULT_POLYGON_STYLE`) to `labelColorMode: 'inherit_object'` so new objects automatically match their label color to the object's stroke/point color (without fill-opacity fading) and dynamically follow color changes across Light/Dark mode and SVG/PNG/PDF/TikZ exports.
  - Preserved legacy saved projects' explicit/contrast label colors and GeoGebra import color fidelity.
- **Phase A4.5 — Task 3 (Extend Existing Multi-Selection & Bulk Context Menu)**:
  - Added Canvas `Ctrl/Cmd + Click` toggle selection, `Shift + Drag` Marquee Selection (`hitTestBoxWorld`), `Ctrl/Cmd + A` select-all (only when Canvas/app has focus, never in inputs/textareas), `Escape` to clear selection, multi-object Canvas/Label highlight, and minimal Status Bar selection count badge.
  - Preserved multi-selection when right-clicking an already-selected object (opening **Bulk Context Menu**: Hide/Show All, Hide/Show All Labels, Change Color, Match Label Color to Object, Selected Properties, Duplicate Selection, Delete Selection with locked-object protection & Cascade Delete Warning, Clear Selection), and enhanced Multi-Selection Inspector with Mixed Value indicators and single-transaction Undo/Redo.

## [1.3.0-alpha.6] — Object Context Menu & On-Demand Properties Inspector (unreleased)

- **Phase A4.4 — Task 1 (Object Context Menu)**:
  - Added floating `ObjectContextMenu` (`src/components/ObjectContextMenu.tsx`) triggered by right-clicking geometric objects on the Canvas (`GeometryBoard.tsx`), touch long-press (~520ms) on Canvas, right-clicking rows in `ObjectExplorer`, or clicking the touch-friendly `⋯` action button on Explorer rows (including hidden objects).
  - Supports Show/Hide Object, Show/Hide Label (shown only for label-capable object kinds), inline Rename, Object Properties (opens Inspector on demand), and Delete Object (with cascade delete confirmation), fully integrated with existing selection, hit-testing (extended to angles, polar/implicit curves, markers, and circular sector interiors), commands, and Undo/Redo.
  - Suppresses native browser context menu on object hit, clamps menu position within viewport bounds, closes on `Escape` or outside click, supports Light/Dark mode and Thai/English, and is strictly blocked in Presentation Mode.
- **Phase A4.4 — Task 2 (On-Demand Properties Inspector)**:
  - Removed all automatic opening of `PropertiesInspector` on object creation or selection (both in `uiStore.ts` and `Toolbar.tsx`), preventing unexpected Canvas jumps during creation or dragging across Geometry Studio and Lesson Deck Studio.
  - `PropertiesInspector` starts collapsed by default and opens only on explicit user demand (Context Menu → Object Properties or `btn-toggle-inspector`); when open, selecting another object updates Inspector normally; Presentation Mode never opens Inspector.

## [1.3.0-alpha.5] — Minimal Workspace & Presentation UX Refinement (unreleased)

- **Phase A4.3 — Task 1 (Horizontal Lesson Deck Filmstrip)**:
  - Converted `DeckSlideRail` from a left vertical sidebar into a bottom **Horizontal Filmstrip** with horizontal scroll, Drag & Drop reorder, auto-scroll of the active thumbnail (scrolling only the filmstrip container), collapsible Compact Navigation Bar, and a toggleable Teaching Notes Popover; raised slide cap to 100 slides; moved **Close Lesson Deck** into File Menu with Unsaved Changes Guard.
- **Phase A4.3 — Task 2 (Minimal Object Explorer & Properties Inspector)**:
  - Moved `btn-toggle-explorer` and `btn-toggle-inspector` out of Global Header directly into their respective Panel Headers, with subtle Canvas-edge re-open buttons when collapsed.
  - Collapsed Properties Inspector by default, auto-opening once on first object creation/selection per workspace, respecting manual collapse preferences, and persisting layout preferences independently per workspace across reloads.
- **Phase A4.3 — Task 3 (Single-Row Auto-Hide Presentation Toolbar)**:
  - Consolidated `DeckPresentationBar` into a single non-wrapping row on Desktop with compact TH/EN tooltips, truncated slide title, narrow-screen Overflow Menu, ~3.8s Auto-Hide with bottom Hot Zone reveal, Pin toggle, and focus/menu/notes keep-alive guards.
- **Phase A4.3 — Task 4 (Keyboard Shortcut Fix)**:
  - Intercepted `Ctrl+S` / `Cmd+S` and `Ctrl+Shift+S` / `Cmd+Shift+S` in capture phase before input/textarea early-returns with single-flight guard, preventing Browser "Save Webpage" from firing when focus is on Canvas, Command Bar, Object List, Teaching Notes, or Dialogs.

## [1.3.0-alpha.4] — Presentation View Consistency & Desktop Save/Save As Workflow (unreleased)

- **Phase A4.2 — Task 1 (Presentation View Consistency)**:
  - Added Presentation View Modes in `DeckPresentationBar`: **Auto Fit** (default), **Saved View**, and **Uniform Scale**, plus Fit View, Zoom In/Out, Save Presentation View, and Restore Saved View controls.
  - Built bounded content Auto Fit engine (`src/geometry/evaluation/presentationViewport.ts`) excluding axes, grid, hidden objects, and infinite lines/rays while strictly preserving 1:1 mathematical aspect ratio across Portrait, Landscape, Resize, and Fullscreen without mutating object coordinates or refitting on point drag.
  - Added optional backward-compatible per-slide `presentationView` metadata (`boundingBox`, `center`, `worldHeight`) in `.thaigeodeck` and added `Saved View` / `Auto Fit` selector to Multipage Deck PDF export.
- **Phase A4.2 — Task 2 (Deck Editing & Persistence)**:
  - Routed Deck slide edits to mark the active Lesson Deck dirty cleanly (isolated from Geometry Studio and Presentation Mode temporary drafts); `Ctrl+S` / Save in Lesson Deck Studio saves the entire Deck.
  - `Save Presentation View` persists only viewport framing metadata and never commits temporary dragged object coordinates from Presentation Mode.
- **Phase A4.2 — Task 3 (Standard Desktop Save / Save As Workflow)**:
  - Implemented Desktop-style `Save` (`Ctrl+S`) and `Save As` (`Ctrl+Shift+S`): first-time Save opens Unified Save Dialog and remembers destination + File System Access API handle per Project/Deck; subsequent `Save` writes directly without reopening the dialog when permitted, and explicitly re-prompts on missing/expired handle permissions instead of falsely reporting success.
  - Added separate Local Autosave vs File Saved status pill in Header and a `Save / Discard / Cancel` Unsaved Changes Guard for destructive new/close actions plus `beforeunload` warning.

## [1.3.0-alpha.3] — Fidelity Corrections, Separate Workspaces, Unified Save & Batch Import (unreleased)

- **Phase A2.1 (GeoGebra Import Fidelity)**:
  - Fixed GeoGebra `angleStyle` mapping (`0` = 0°–360° CCW reflex-allowed, `1` = 0°–180° interior non-reflex, `2` = 180°–360° forced reflex), resolving both nearly-full-circle small angles and missing reflex angles (e.g. 302.7°).
  - Added right-angle square rendering (`emphasizeRightAngle`) and `arcSizePx` scaling in both JSXGraph and academic exports (SVG, PNG, PDF, TikZ).
  - Added dynamic `circular_sector` (`CircleSector`, `CircumcircularSector`) and `CircumcircularArc` with live parent dragging, area/perimeter evaluation, and filled+stroked exports.
  - Improved label fidelity: inherited `objColor` (`labelColorMode: 'inherit_object'`), font size from GeoGebra `<font>` / `<gui>`, automatic subscript formatting (`A_1`, `I_a`), and manual offset preservation while keeping labels editable.
  - Fixed empty `<output a1=""/>` handling so multi-output `Intersect`/`Tangent` commands no longer trigger false duplicate-output errors.
- **Phase A3 (Separate Workspaces & Unified Save)**:
  - Added visible Workspace Switcher between **Geometry Studio** and **Lesson Deck Studio** sharing the same Geometry Engine and Persistence Layer, with isolated active project, active deck, slide, selection, undo/redo history, and dirty state.
  - Added **Unified Save Dialog** (`Save` button & `Ctrl+S`) with filename input, independent checkboxes for Device File (`.thaigeo` / `.thaigeodeck` via File Picker + download fallback) and Local Library (IndexedDB), separate status reporting per destination, honest File Picker cancellation handling, and preserved silent background autosave.
  - Removed the "close Deck before importing GeoGebra" block in favor of contextual import actions (open in Geometry Studio or add as slide in active Deck).
- **Phase A4 (Batch Import & Lesson Deck Integration)**:
  - Added **Batch Import Modal** supporting multi-file selection and drag-and-drop of mixed `.ggb` and `.thaigeo` files with per-file Full / Partial / Failed status, isolated failure handling, resource limits, cancellation, slide renaming/reordering before confirmation, and 1-file-to-1-slide Deck creation/appending.

- **Phase A4.1 (Workspace UI Simplification & Floating Canvas Controls)**:
  - Removed redundant "Lesson Decks" (`btn-lesson-decks`) button from Global Header in favor of the Workspace Switcher (`Geometry Studio` / `Lesson Deck Studio`).
  - Moved Snap, Axes, Grid, and Reset/Fit View from Global Header into a horizontal **Floating Canvas Toolbar** anchored to the bottom-right corner of the Canvas (responsive across Desktop/Tablet/Mobile, Light/Dark mode, clear active/inactive states, excluded from SVG/PNG/PDF/TikZ exports).
  - Added a focused full-area **Lesson Deck Studio Empty State** (create deck from current figure, create blank deck, open deck library/`.thaigeodeck`, or batch import `.ggb`/`.thaigeo`) that hides unnecessary Geometry Toolbar, Explorer, Inspector, Command Bar, and Canvas until a deck slide is open.

## [1.3.0-alpha.2] — Circular Arcs & Oriented Angles (unreleased)

- Native dynamic circular arcs, semicircles and CCW three-point angles, with exact supporting-circle intersection and arc-domain filtering.
- Reconstruct all 338 objects in the six private geometry samples (up from 323); no saved-coordinate, line or angle diagnostic mismatches.
- Fix automatic angle label conversion from radians to degrees. New object kinds require alpha.2 or later for editing.
- Render and export arc geometry via the shared mathematical evaluation model. Browser acceptance remains pending.

## [1.3.0-alpha.1] — GeoGebra Import Preview (unreleased)

- Import supported 2D geometry from a local .ggb ZIP file as a new editable project, with a review/confirmation step and explicit omissions.
- Preserve native construction dependencies, basic styling and validated labels; never run GeoGebra scripts.
- See [GeoGebra import support and limitations](docs/GEOGEBRA_IMPORT.md). No native schema or database migration.

## [1.2.0] — 2026-12-17 (Stable Release — Interactive Lesson Decks)

Owner-approved stable release promoting verified `1.2.0-rc.1` (`0e3f86916b9246ef557befb0ab7528aef49092a2`, 17/17 manual UAT passed) with zero functional changes between RC.1 and `1.2.0`. Adds Interactive Lesson Decks, Classroom Presentation Mode with isolated per-slide temporary state & Reset/Explicit Save, non-destructive IndexedDB v2 storage, portable `.thaigeodeck` v1 files, and sequential Multipage Hybrid Publication PDF export.

## [1.2.0-rc.1] — 2026-12-17 (Interactive Lesson Decks)

### Added
- **Interactive Lesson Decks (Phase A6.3)**: Teachers can organize up to 40 independent interactive geometry boards per deck (`src/persistence/lessonDeckFormat.ts`, `src/persistence/deckRepository.ts`, `src/stores/deckStore.ts`), with create/rename/duplicate/open/delete deck management, slide thumbnails, teaching notes, reordering, Project Library import, and batch `.thaigeo` multi-file slide import.
- **Classroom Presentation Mode (`DeckPresentationBar.tsx`)**: Distraction-free interactive board with fullscreen toggle, Prev/Next & guarded Left/Right arrow navigation, Escape exit, per-slide temporary session state (never silently overwrites prepared teaching slides), **Reset Current Slide**, and explicit **Save Current State**.
- **IndexedDB v2 & Portable `.thaigeodeck` Format**: Non-destructive Dexie v1 → v2 upgrade adding `decks` and `deckRecoveryDrafts` tables while preserving all existing standalone projects, plus versioned `.thaigeodeck` (`fileFormatVersion: 1`) import/export with prototype-pollution, graph, AST, and resource-limit validation.
- **Multipage Hybrid Publication PDF Export (`exportDeckToMultipagePdfAsync`)**: Sequential bounded 1-page-per-slide Hybrid Publication PDF export with slide titles, page numbers, MathJax vector glyphs, Thai text, colors, leader lines, and dynamic labels.

## [1.1.0] — 2026-12-17 (Stable Release — Advanced Graphing, Analytic Geometry & Publication Export Fidelity)

Owner-approved stable release promoting verified `1.1.0-rc.3` (`ee821fbf852945f36ee55ea33c1ea74b0f6b4a57`) with zero functional changes between RC.3 and `1.1.0`. Includes all Phases A1–A6.2:
- General rotated conics (`Conic`, `ConicThrough5`, `ParabolaThrough4` with adaptive smooth sampling), polar & implicit curves, 2D Boolean inequality regions with vector hatching, and numerical calculus.
- Lazy-loaded MathJax SVG export renderer (`mathjax-full@3.2.2`, Apache-2.0) for faithful complex LaTeX in Standalone SVG, High-DPI PNG (150–1200 DPI), and Hybrid Publication PDF (300/600 DPI), plus TikZ/XeLaTeX cross-platform Thai font fallback cascade.
- Simplified GeoGebra-style label editor, dynamic object label values, object-color inheritance, presentation-only leader lines, full geometry stroke controls, 12-category grouped toolbar, strictly square Cartesian grid, and clear browser-local Save vs portable `.thaigeo` file workflows.

## [1.1.0-rc.3] — 2026-12-16 (Mathematical Export Fidelity, Dynamic Object Labels, Leader Lines & Save UX)

### Added
- **Lazy-Loaded MathJax SVG Export Renderer (A6.2E–H)**: Pinned `mathjax-full@3.2.2` (Apache-2.0, restricted to `base` + `ams`, `fontCache: 'none'`, strict SVG sanitizer, lazy-loaded via dynamic `import()` so initial startup transfer grows by 0 kB). Standalone SVG, High-DPI PNG (150/300/600/1200 DPI), and Hybrid Publication PDF (300/600 DPI) now render complex nested fractions, radicals, integrals, summations, vectors, and mixed Thai+LaTeX faithfully with zero raw LaTeX commands and zero `<foreignObject>`.
- **Object-Color Inheritance (A6.2J)**: Labels support `inherit_object`, `auto`, `black`, and `custom` modes across board, SVG, PNG, Hybrid PDF, and TikZ.
- **Optional Label Leader Lines (A6.2K)**: Presentation-only `off` / `auto` / `always` leader lines (`solid` / `dashed` / `dotted`) with ray-AABB edge clipping so lines never draw through mathematical text and never enter geometric calculations.
- **Dynamic Mathematical Label Values (A6.2M–Q)**: Compact `label_only` / `value_only` / `label_and_value` / `hidden` selector with object-specific mathematical value options (point Cartesian/polar, segment length, line equation/slope, ray origin/direction, vector components/magnitude, angle deg/rad, circle r/d/C/A, polygon area/perimeter, conic class/equation, and `≈` numerical approximations; unavailable values always show `\text{undefined}`).
- **Geometry Stroke Controls (A6.2L)**: Extended solid/dotted/dashed/dash-dot, stroke width, and stroke opacity controls to all geometric curves, conics, and transformed shapes while strictly protecting inequality boundary semantics.
- **Save Workflow Clarity (A6.2A)**: Clarified Thai/English File menu labels (`บันทึกลงคลังโครงงาน` vs `บันทึกเป็นไฟล์ (.thaigeo)`) with origin-specific browser IndexedDB tooltips.

### Fixed
- **TikZ Thai Typography & Visual Consistency (A6.2I)**: Added a cross-platform chained `\IfFontExistsTF` Thai font fallback cascade (`TH Sarabun New` → `Sarabun` → `Noto Sans Thai` → `Leelawadee UI` → `Tahoma` → `Angsana New` → `Loma` → `Garuda` → `Norasi`) so Thai text before math formulas never vanishes when `Sarabun` is absent; added `inner sep=1.5pt`, `font=\small`, and leader-line export.

## [1.1.0-rc.2] — 2026-12-16 (Owner UAT Corrections)

### Fixed
- **Smooth Analytic Conics (A6.1A)**: Replaced fixed uniform sampling in `sampleGeneralConic` with viewport-aware adaptive chord-error recursive subdivision (`0.25 px` target, vertex-anchored tight viewport parameter intervals, disjoint hyperbola branches) and raised TikZ curve vertex cap to `260` with `line join=round`.
- **Simplified Mathematical Label UX (A6.1B)**: Replaced competing Name/Caption fields with one primary GeoGebra-style **Displayed label** (`ป้ายชื่อที่แสดงบนกราฟ`) with automatic `$...$` LaTeX detection, live KaTeX preview, Enter/blur commit, Escape cancel, read-only Reference Name badge, and collapsible Advanced Properties for renaming/positioning.
- **Unified Display-Label Export Fidelity (A6.1C–F)**: Fixed `ExportScene` omitting resolved custom captions & manual offsets on `transformed_object` points (e.g., transformed `B'` displaying `$\frac{A}{B}$`) and `conic_feature` points; added stacked fraction rendering in Hybrid Publication PDF label patches and deduplicated non-point custom labels.

## [1.1.0-rc.1] — 2026-12-15 (Advanced Graphing & Analytic Geometry Release Candidate)

### Added
- **General Conic Analysis & Conics Through Points (A1, A5.1A, A5.1B)**: Full quadratic equation analysis ($Ax^2+Bxy+Cy^2+Dx+Ey+F=0$), `Conic`, `ConicFeature`, `ConicThrough5(A,B,C,D,E)` (Hartley normalization + Householder QR with column pivoting, scale-invariant across $10^{-4}$ to $10^5$), and `ParabolaThrough4(A,B,C,D[, branchIndex])` with projective $[s:t]$ discriminant solver and Inspector Branch 1/2 switcher.
- **Polar Coordinates & Polar Curves (A2)**: `Polar`, `PolarSquared`, `PolarPoint`, polar grids, and negative-radius styling.
- **General Implicit Curves (A3)**: Bounded Marching Squares contour extraction for $F(x,y)=0$ (`Implicit`) with saddle disambiguation, pole rejection, and unresolved-zero-set warnings.
- **2D Inequalities, Vector Regions & Draggable LaTeX Labels (A4)**: `Inequality`, `Region` (intersection/union, holes, 10 vector hatch presets), and directly draggable KaTeX/Thai mathematical labels.
- **Numerical Calculus & Advanced Intersections (A5)**: `Integral`, `AreaBetween`, `PolarArea`, `RegionArea`, `ArcLength`, `DerivativeAt`, `TangentAt`, `NormalAt`, and `NumericalIntersect` with explicit singularity/clipping/multiplicity disclosures.
- **Categorized Grouped Toolbar (A5.1D)**: Single-row 12-category dropdown toolbar with last-used tool memory, Thai/English tool search, Escape focus restoration, and right-edge viewport containment.
- **Schema & Demos**: `GeometryDocument` schema `v10` (deterministic `v1–v9 → v10` migration), 52 object kinds, 55 commands, 79 interactive demos.

### Fixed
- **Transformation Interoperability (A5.1C)**: Recursive `resolveEffectiveShapeKind` / `isEffective*` resolvers enable `Intersect` and geometric tools/commands on dilated, translated, rotated, reflected, and nested transformed objects, preserving segment/ray domains and zero-scale degeneracy.
- **Square Cartesian Grid (A5.1E)**: Unified `computeSharedSquareGridStep` (`{1,2,5} × 10^k`) applied identically to X and Y axes and JSXGraph `majorStep` across all 8 tested viewports, zoom/pan/reset, sidebar collapse/expand, and SVG/PDF/TikZ exports.
- **Scale-Invariant Conic Analysis (A6.1 Hardening)**: Analyzing 5-point/4-point conics in Hartley-normalized coordinates prevents misclassification at extreme coordinate magnitudes ($10^5$).

## [1.0.0] — 2026-12-13 (Final Release Preparation)

### Added
- **Dynamic 2D Geometry Engine (Phases 0–3)**: 46 interactive tools, 41 object kinds, unified DAG dependency graph, pure topological evaluator, fixed-slot intersection branch identity, tangents, triangle centers ($G, O, I, H$), Euler line, Nine-Point Circle, and derived polygon vertices.
- **Advanced Mathematics & Algebra (Phase 4)**: First-class measurements (`Distance`, `Length`, `Angle`, `Area`, `Perimeter`, `Slope`), geometric transformations (`Translate`, `Reflect`, `Rotate`, `Dilate`), sliders with animation, safe recursive-descent AST expression engine (zero `eval`/`Function`), function plotting with discontinuity splitting, parametric curves, conics, and 36-command Command Bar.
- **Persistence & Project Management (Phase 5)**: Versioned `.thaigeo` v1 file format with hardened untrusted-import validation, Dexie IndexedDB project library, debounced autosave, crash recovery drafts, multi-tab conflict detection, object grouping, subgraph cloning, and transactional Undo/Redo.
- **Academic Typography & Vector Export (Phases 6–7)**: Safe KaTeX rendering (`trust: false`, explicit command/environment allowlist), 4 academic geometry markers, non-destructive Construction Protocol playback, Presentation Mode, Standalone SVG, High-DPI PNG (`pHYs` DPI metadata), Pure Vector ASCII PDF (with honest pre-export warnings), Hybrid Publication PDF (100% vector geometry + 300 DPI transparent Thai/LaTeX label patches), and TikZ/PGFPlots (`standalone_xelatex`, verified 8/8 with `xelatex -no-shell-escape`).
- **Release Readiness (Phase 8)**: Single-source version `1.0.0`, Quick Help & About dialog, original SVG favicon and Open Graph metadata, Cross-Browser Playwright & GitHub Actions CI matrix (Chromium 24/24, Firefox 24/24, WebKit 24/24), live browser `requestAnimationFrame` benchmark (`16.7 ms` median / `0` dropped frames > 50 ms), and comprehensive Thai/English user manuals and release plans.

### Changed
- Optimized bundle via React lazy-loading, dynamic `jspdf` import, and Vite 8 Rolldown vendor chunking (`index-*.js` reduced -87.4% raw / -89.1% gzip).
- Replaced internal `Phase 6` header badge with `v1.0.0`.
- Fixed WebKit `ResizeObserver loop completed with undelivered notifications.` by deferring board resize via `requestAnimationFrame` with cleanup in `JSXGraphAdapter`.

### Fixed
- Atomic remapping of `{{expr}}` dynamic text annotations when referenced numeric objects are renamed (`BatchUpdateObjectsCommand`).
- Single-pass `escapePlainTextForLatex` preventing double-escaped braces in TikZ export.
- In-flight IndexedDB autosave guard on rapid project switching.

### Security
- Zero npm vulnerabilities (`npm audit`).
- Explicit LaTeX command & environment allowlist enforced across editing, `.thaigeo` import, KaTeX, SVG, PDF, and TikZ.
- Production HTTP security headers configured in `vercel.json`.

### Known Limitations
- Hybrid Publication PDF rasterizes only non-ASCII/Thai/LaTeX labels (non-searchable); use TikZ/XeLaTeX for fully vector searchable Thai/LaTeX PDFs.
- Client-side 2D only (no 3D geometry, symbolic CAS, or cloud sync).
- Project-owned code has no open-source license granted (owner decision); all third-party notices are preserved in `THIRD_PARTY_NOTICES.md`.
