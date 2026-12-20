# GeoGebra .ggb import (v1.3.0-alpha.1)

This is an independently developed data-format importer, not an embedded GeoGebra runtime. Open **File → Open Project File (.thaigeo / .ggb)**, select a file, review the report, then confirm to save a new browser-local project. Cancelling or rejecting input leaves the current board unchanged. Unsaved current work must be saved successfully before switching. Close a lesson deck before importing; the saved project may then be added to a deck using its existing project-library workflow.

## Supported constructions

- Independent finite 2D points; point on supported line, segment, circle or polygon boundary.
- Line (two points or parallel to a linear object), segment, perpendicular line.
- Circle (center + point, center + literal radius, three points); polygon and its generated edges.
- Midpoint (two points or segment), perpendicular bisector, angle bisector (three points or two intersecting lines), tangent from point to circle.
- Line/segment/circle intersections: initial root chosen from saved coordinates, then existing ThaiGeo branch semantics apply on drag.
- Non-reflex three-point angle, basic object style, visibility, label offsets, safe plain/LaTeX captions, viewport.

Two-line bisectors use hidden dependent construction helpers. No cached dependent point is substituted as a free point. GeoGebra and ThaiGeo have distinct conventions for branch continuity, angle orientation, segment domains, axes, grid, labels, point symbols and line patterns. Exact visual or dynamic equivalence is not guaranteed.

Unsupported outputs and their dependents are reported individually. CircleArc, Semicircle, reflex angles, arbitrary expressions, 3D, CAS, macros, animation, scripts, images, and advanced GeoGebra-specific objects are not implemented. No GeoGebra export or round-trip editing is claimed. Users can save as .thaigeo and use native ThaiGeo editing and exports.

## Security and persistence

Read root geogebra.xml only from a ZIP archive (10 MiB archive, 4 MiB expanded XML, 256 entries; no multi-disk/ZIP64/encrypted XML). Check directory/local header, bounds, supported compression, actual expanded size and CRC. Streaming raw DEFLATE uses fflate (MIT, already a transitive dependency). No other archive members are inflated. DTD/entity declarations are rejected. XML is parsed inertly; no DOM insertion, scripting, URL fetching, or expression evaluation from source. Only explicitly supported command forms become native definitions. 1,000 source elements / commands and 2,000 resulting objects maximum. The normal .thaigeo Zod, DAG and expression validation runs before state mutation. Schema remains v10, project format v1, database v2. Private fixtures are ignored by Git.

## Verification

The local fixture corpus supplied by the owner contains 338 source elements across six files. Initial import converted 323/338 (95.6%); 15 reported omissions comprised reflex angles, circle arcs/semicircles and their dependents. Imported finite point coordinates and line/segment supporting equations match the saved source at the importer diagnostic tolerance. This is not a claim of full GeoGebra feature compatibility. Synthetic, publishable tests cover dependency updates, branch selection, unsupported objects, unsafe ZIP/XML and confirmation flow; the original files remain local.
