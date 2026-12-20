# GeoGebra .ggb import (v1.3.0-alpha.3)

This is an independently developed data-format importer, not an embedded GeoGebra runtime. Open **File → Open Project File (.thaigeo / .ggb)** for single-file review, or **File → Batch Import (.ggb / .thaigeo)...** (and drag-and-drop) for multi-file import into Geometry Studio or Lesson Deck Studio. Cancelling or rejecting input leaves the current board unchanged. Importing while a Lesson Deck is active is supported contextually (add as slide to active Deck or open in Geometry Studio) without closing the Deck.

## Supported constructions

- Independent finite 2D points; point on supported line, segment, circle, circular arc or polygon boundary.
- Line (two points or parallel to a linear object), segment, perpendicular line.
- Circle (center + point, center + literal radius, three points); polygon and its generated edges.
- Midpoint (two points or segment), perpendicular bisector, angle bisector (three points or two intersecting lines), tangent from point to circle.
- Line/segment/circle intersections: initial root chosen from saved coordinates, then existing ThaiGeo branch semantics apply on drag.
- Circular arcs (`CircleArc`, `CircumcircularArc`), clockwise semicircles (`Semicircle`), dynamic filled circular sectors (`CircleSector`, `CircumcircularSector`), finite-domain intersections with lines/circles/arcs, and points constrained to arcs.
- Three-point angles honoring GeoGebra `angleStyle` (`0` = 0°–360° CCW reflex-allowed, `1` = 0°–180° interior non-reflex, `2` = 180°–360° forced reflex), right-angle square emphasis (`emphasizeRightAngle`), `arcSizePx`, object style, visibility, inherited label colors, font sizes, subscripts, label offsets, safe plain/LaTeX captions, and viewport.

Two-line bisectors use hidden dependent construction helpers. No cached dependent point is substituted as a free point. GeoGebra and ThaiGeo have distinct conventions for branch continuity, angle orientation, segment domains, axes, grid, labels, point symbols and line patterns. Exact visual or dynamic equivalence is not guaranteed.

Unsupported outputs and their dependents are reported individually. Other arc modes, arc transformations, coincident supporting circles, other angle styles beyond imported interior/CCW angles, arbitrary expressions, 3D, CAS, macros, animation, scripts, images, and advanced GeoGebra-specific objects are not implemented. No GeoGebra export or round-trip editing is claimed. Users can save as .thaigeo and use native ThaiGeo editing and exports.

## Security and persistence

Read root geogebra.xml only from a ZIP archive (10 MiB archive, 4 MiB expanded XML, 256 entries; no multi-disk/ZIP64/encrypted XML). Check directory/local header, bounds, supported compression, actual expanded size and CRC. Streaming raw DEFLATE uses fflate (MIT, already a transitive dependency). No other archive members are inflated. DTD/entity declarations are rejected. XML is parsed inertly; no DOM insertion, scripting, URL fetching, or expression evaluation from source. Only explicitly supported command forms become native definitions. 1,000 source elements / commands and 2,000 resulting objects maximum. The normal .thaigeo Zod, DAG and expression validation runs before state mutation. Schema remains v10, project format v1, database v2. The new circular_arc type and CCW angle metric are additive; files using them require alpha.2 or later and cannot be opened by v1.2. Private fixtures are ignored by Git.

## Verification & 27-File Compatibility Summary

- **Core 6-file Olympiad corpus**: **338/338** objects reconstructed across all six files (`48, 48, 61, 37, 43, 101`), **0 omissions**, **0 diagnostic mismatches**.
- **Extended 27-file real GeoGebra corpus**: **23/27** files import cleanly (**774/934** objects reconstructed, **0 diagnostic mismatches** across all 23 files):
  - **15 files at 100% Full Success** (0 omissions)
  - **8 files at Partial Import** (unsupported commands such as `InteriorAngles`, `Rotate`, 2-line `Angle`, or `text` elements explicitly disclosed as omissions without freezing dependent points)
  - **4 files Failed (0 supported root objects)** because their root constructions depend on GeoGebra's built-in `xAxis`/`yAxis` pseudo-objects (not yet mapped in alpha.3)
- **Automated Verification (`v1.3.0-alpha.3`)**: strict TypeScript, ESLint, production Vite build, Vitest (39 test files, 163 tests including the 6-file 338/338 corpus, Phase A2.1 angle/sector/label fidelity, Phase A3 workspace isolation & Unified Save, and Phase A4 batch import), and cross-browser Playwright E2E (Chromium, Firefox, WebKit). The existing JSXGraph third-party JessieCode eval build warning remains; the importer does not execute it.
