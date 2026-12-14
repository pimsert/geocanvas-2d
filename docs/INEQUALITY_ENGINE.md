# ThaiGeo Studio — Inequalities, Boolean Regions & Vector Hatch Engine (Phase A4)

## 1. Safe Inequality Expression Parser

Implemented in `src/mathematics/inequalityExpression.ts` on top of the existing zero-`eval` `expressionEngine.ts` AST:

- Supports `<`, `<=`, `>`, `>=`, Unicode `≤`, `≥`, `²`, `³`, `−`, and monotonic chained inequalities (e.g., `1 <= x^2 + y^2 <= 4`, `x^2 <= y <= 4`).
- Rejects mixed-direction chains (`1 < x > 2`), bare equalities (`=`), and unsafe tokens.
- Normalizes every atomic constraint into canonical form $F_k(x, y) \le 0$ (non-strict) or $F_k(x, y) < 0$ (strict), preserving original mathematical domain restrictions (e.g., $\ln(x)$, $\sqrt{x}$, $1/x$).

## 2. Boolean Region Extraction & Holes

Implemented in `src/geometry/constructions/inequalityRegion.ts`:

- **Boolean Combination**:
  - Intersection (`AND`): $F_{\text{AND}}(x,y) = \max_k F_k(x,y)$ where all constraints are defined; undefined cells are never shaded.
  - Union (`OR`): $F_{\text{OR}}(x,y) = \min_k F_k(x,y)$ over defined constraints; natively supports disconnected components.
- **Marching Squares Sub-Cell Polygons**:
  - Each cell is classified into 16 Marching Squares cases with scale-aware Asymptotic Decider disambiguation (`asymptoticDeciderPositiveConnected`) for saddle cells (cases 5 and 10).
  - Emits exact mathematical-coordinate convex/sub-cell `fillPolygons`, natively supporting arbitrary holes (such as the annulus $1 \le x^2 + y^2 \le 4$) without flood-fill raster hacks.
- **Active Mathematical Boundaries vs. Viewport Clipping**:
  - Emits `solidBoundarySegments` (`<=`, `>=`) and `dashedBoundarySegments` (`<`, `>`) strictly for active mathematical zero-crossings, never mistaking viewport clip edges for mathematical boundaries.
  - Safeguarded bisection rejects poles/discontinuities (e.g., $1/x - y \le 0$), incrementing `poleRejectionCount`.
- **Resource Limits & Explicit Warnings**:
  - Bounded grid presets: `draft` (32×32), `standard` (48×48), `high` (72×72); caps: `MAX_FIELD_EVALS = 60,000`, `MAX_FILL_POLYGONS = 12,000`, `MAX_HATCH_SEGMENTS = 8,000`.
  - Discloses `empty_detected`, `possible_zero_area_set`, `invalid_domain_everywhere`, and budget truncation explicitly in `warnings`.

## 3. Native Vector Hatch Presets (10 Modes)

`generateVectorHatchSegments` clips vector hatch lines analytically against every extracted sub-cell polygon, preserving holes and disconnected components identically across JSXGraph, SVG, Vector PDF, and TikZ/XeLaTeX:

`none`, `solid`, `transparent`, `diagonal_fwd`, `diagonal_bwd`, `crosshatch`, `horizontal`, `vertical`, `dots`, `grid`.
