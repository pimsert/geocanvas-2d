# GeoGebra .ggb import (v1.3.0-alpha.2)

This is an independently developed data-format importer, not an embedded GeoGebra runtime. Open **File → Open Project File (.thaigeo / .ggb)**, select a file, review the report, then confirm to save a new browser-local project. Cancelling or rejecting input leaves the current board unchanged. Unsaved current work must be saved successfully before switching. Close a lesson deck before importing; the saved project may then be added to a deck using its existing project-library workflow.

## Supported constructions

- Independent finite 2D points; point on supported line, segment, circle, circular arc or polygon boundary.
- Line (two points or parallel to a linear object), segment, perpendicular line.
- Circle (center + point, center + literal radius, three points); polygon and its generated edges.
- Midpoint (two points or segment), perpendicular bisector, angle bisector (three points or two intersecting lines), tangent from point to circle.
- Line/segment/circle intersections: initial root chosen from saved coordinates, then existing ThaiGeo branch semantics apply on drag.
- Circular arcs (center + start + end direction), clockwise semicircles (ordered endpoints), finite-domain intersections with lines/circles/arcs, and points constrained to arcs.
- Three-point angles, including CCW reflex angles (GeoGebra angleStyle 1), basic object style, visibility, label offsets, safe plain/LaTeX captions, viewport.

Two-line bisectors use hidden dependent construction helpers. No cached dependent point is substituted as a free point. GeoGebra and ThaiGeo have distinct conventions for branch continuity, angle orientation, segment domains, axes, grid, labels, point symbols and line patterns. Exact visual or dynamic equivalence is not guaranteed.

Unsupported outputs and their dependents are reported individually. Other arc modes, arc transformations, coincident supporting circles, other angle styles beyond imported interior/CCW angles, arbitrary expressions, 3D, CAS, macros, animation, scripts, images, and advanced GeoGebra-specific objects are not implemented. No GeoGebra export or round-trip editing is claimed. Users can save as .thaigeo and use native ThaiGeo editing and exports.

## Security and persistence

Read root geogebra.xml only from a ZIP archive (10 MiB archive, 4 MiB expanded XML, 256 entries; no multi-disk/ZIP64/encrypted XML). Check directory/local header, bounds, supported compression, actual expanded size and CRC. Streaming raw DEFLATE uses fflate (MIT, already a transitive dependency). No other archive members are inflated. DTD/entity declarations are rejected. XML is parsed inertly; no DOM insertion, scripting, URL fetching, or expression evaluation from source. Only explicitly supported command forms become native definitions. 1,000 source elements / commands and 2,000 resulting objects maximum. The normal .thaigeo Zod, DAG and expression validation runs before state mutation. Schema remains v10, project format v1, database v2. The new circular_arc type and CCW angle metric are additive; files using them require alpha.2 or later and cannot be opened by v1.2. Private fixtures are ignored by Git.

## Verification

The local fixture corpus supplied by the owner contains 338 source elements across six files. Alpha.1 converted 323/338 (95.6%). Alpha.2 reconstructs 338/338 across all six files (61, 48, 48, 37, 43, 101), with zero omissions or diagnostic notes. Imported finite point coordinates angle values and line/segment supporting equations match the saved source at the importer diagnostic tolerance. This is not a claim of full GeoGebra feature compatibility. Synthetic, publishable tests cover dependency updates, branch selection, finite arc domains, angle orientation, degenerate recovery, export scene and unsupported objects, unsafe ZIP/XML and confirmation flow; the original files remain local.

Alpha.2 verification: strict TypeScript, ESLint, production Vite build and Vitest (37 files, 158 tests including the six private files) passed. The Chromium import E2E was attempted but could not launch because the required Playwright browser executable is unavailable; browser rendering/UAT and GitHub CI remain pending. The existing JSXGraph third-party JessieCode eval build warning remains; the importer does not execute it.
