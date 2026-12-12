# Unified ExportScene Architecture (`src/export/exportScene.ts`)

All professional exports (SVG, PNG, Vector PDF, TikZ/PGFPlots) compile from a single renderer-independent `ExportScene` built directly from `GeometryDocument` + `evaluateDocument(doc, {}, exportBounds)`:
- Freezes a consistent snapshot at export time (never mutates persistent state).
- Enforces equal 1:1 mathematical aspect ratio (`fitBoundsToAspect`) so circles never stretch into ellipses.
- Performs exact parametric line/ray clipping (`clipLineToBounds`) to export bounds.
- Preserves hidden parents during evaluation while excluding hidden/undefined objects from visual output.
- Deterministic layer order: `grid` → `axes` → `polygons` → `circles` → `curves` → `linears` → `markers` → `points` → `texts`.
