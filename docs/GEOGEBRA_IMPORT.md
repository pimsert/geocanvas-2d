# GeoGebra `.ggb` Import (`v1.3.0-beta.1`)

This is an independently developed data-format importer, not an embedded GeoGebra runtime. Open **File → Open Project File (.thaigeo / .ggb)** for single-file review, or **File → Batch Import (.ggb / .thaigeo)...** (and drag-and-drop) for multi-file import into Geometry Studio or Lesson Deck Studio. Cancelling or rejecting input leaves the current board unchanged. Importing while a Lesson Deck is active is supported contextually (add as slide to active Deck or open in Geometry Studio) without closing the Deck.

## Supported Constructions

- **Points & Coordinate Axes**: Independent finite 2D points; built-in `xAxis` and `yAxis` coordinate references (via hidden locked helpers, excluded from source counts); point on supported line, segment, ray, circle, circular arc, or polygon boundary.
- **Lines, Rays, Vectors & Segments**: `Line` (two points or parallel to linear object / axis), `Segment`, `Ray`, `Vector`, `OrthogonalLine` / `PerpendicularLine` (to linear object / axis).
- **Circles, Arcs & Sectors**: `Circle` (center + point, center + positive literal radius, center + segment length, center + safe segment-length arithmetic expression such as `k + m`, three points); `CircleArc`, `CircumcircularArc`, clockwise `Semicircle`, dynamic filled `CircleSector` and `CircumcircularSector`.
- **Polygons**: General `Polygon(P1, ..., Pn)` with generated edges, and regular `Polygon(P1, P2, n)` (`3 <= n <= 24`) with dynamic `polygon_vertex` points and `segment_two_points` edges.
- **Derived Constructions**: `Midpoint` (two points or segment), `LineBisector` (perpendicular bisector), `AngularBisector` (three points or two intersecting lines), `Tangent` (point to circle).
- **Transformations**: `Rotate(obj, angleExpr, center)` (literal degrees such as `80°`, `-90°`, radians, or safe arithmetic over imported angle measurements such as `(-α)`), `Mirror`/`Reflect` (across line/axis or point), `Translate` (by vector), and `Dilate` (by nonzero literal factor and center). Transformed objects compose natively with downstream commands via effective shape resolution.
- **Intersections**: `Intersect` across lines, segments, rays, circles, circular arcs, and polygon boundaries (initial root/branch selected from saved coordinates; dynamic recalculation on drag).
- **Angles**: Three-point `Angle(A, B, C)`, two-line `Angle(l1, l2)` (using dynamic intersection vertex and translated direction-vector arms), and `InteriorAngles(polygon)` — all honoring GeoGebra `angleStyle` (`0` = 0°–360° CCW, `1` = 0°–180° interior, `2` = 180°–360° reflex), `emphasizeRightAngle`, and `arcSizePx`.
- **Text & Labels**: Safe static/LaTeX/mixed `text` annotations (`text_annotation` with KaTeX allowlist validation, `fontFamily`, color, size, and coordinate/point anchoring), object styles, visibility, inherited label colors, font sizes, subscripts, label offsets, and safe captions (`labelMode` 0, 1, 2, 3, 9).

## Known Limitations & Intentional Exclusions

- **No scripts or arbitrary execution**: GeoGebra JavaScript, GGBScript, macros, custom tools, animations, and dynamic text concatenation expressions are intentionally rejected/omitted.
- **Unsupported geometry families**: General conics (`Ellipse`, `Hyperbola`, `Parabola`, `Conic`), `Locus`, `Spline`, `Sequence`/lists, 3D geometry, CAS commands, spreadsheets, and embedded images are not supported and are reported in `omitted` and `diagnostics.categories` without freezing dependent objects as free points.
- **Regular polygon limit**: `Polygon(P, Q, n)` supports `3 <= n <= 24` (matching `MAX_REGULAR_SIDES`).
- **Branch continuity**: GeoGebra and ThaiGeo have distinct branch continuity conventions under extreme drags; initial branches match saved coordinates and remain dynamic.
- **No `.ggb` export**: Users can save imported work as `.thaigeo` or `.thaigeodeck` and export to SVG, PNG, PDF, and TikZ.

## Security & Diagnostics

- Reads root `geogebra.xml` only from a bounded ZIP archive (10 MiB archive, 4 MiB expanded XML, 256 entries; no multi-disk, ZIP64, or encrypted XML) with CRC and size verification via `fflate`.
- Rejects DTD/entity declarations; parses XML inertly without DOM insertion, `eval`, or network access; enforces 1,000 source elements/commands and 2,000 total objects max; validates output through `.thaigeo` Zod + DAG validation before mutating application state.
- `GgbImportReport.diagnostics` separates internal `helperCount` from source `imported`/`total` counts and categorizes omissions into `unsupportedCommands`, `unsupportedElements`, `missingDependencies`, `invalidGeometry`, and `intentionalOmissions`.

## Compatibility Verification (`v1.3.0-beta.1`)

| Metric | Baseline (`v1.3.0-alpha.9`) | Phase A5 (`v1.3.0-beta.1`) |
| :--- | ---: | ---: |
| Core Olympiad Corpus (6 files) | 338 / 338 (100.00%) | **338 / 338 (100.00%)** |
| Extended Real Corpus — Total Files | 27 | **27** |
| Fully Imported Files (0 omissions) | 15 | **27** |
| Partially Imported Files | 8 | **0** |
| Failed Files | 4 | **0** |
| Total Source Objects (27 files) | 1,059 | **1,059** |
| Imported Source Objects | 774 (73.09%) | **1,059 (100.00%)** |
| Coordinate / Angle / Line Mismatches | 0 | **0** |
| Unsupported Command Omissions | 160 (+125 in failed files) | **0** |
