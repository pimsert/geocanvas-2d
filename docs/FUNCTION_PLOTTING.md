# Function Plotting & Parametric Curves (`src/geometry/constructions/functionsAndConics.ts`)

- **Viewport-Adaptive Sampling**: `function_plot` samples across the active JSXGraph bounding box `[xMin, xMax]` (clamped to optional `[domainMin, domainMax]`) and re-samples automatically on pan/zoom/reset.
- **Discontinuity & Asymptote Segmentation**:
  - Domain errors (`sqrt(x)` for `x < 0`, `ln(x)` for `x <= 0`, `1/0`) cleanly break the current polyline segment.
  - Vertical asymptotes and jump discontinuities (`1/x`, `tan(x)`, `1/(x-1)`) are detected via sign-flip + vertical span thresholds and split into separate `PolylineSegment` arrays.
  - `JSXGraphAdapter` renders all segments in a single `curve` element separated by `NaN`, preventing false vertical lines across asymptotes while keeping DOM overhead O(1) per function.
- **Parametric Curves**: `parametric_curve` evaluates `(xExpr(t), yExpr(t))` over `[tMin, tMax]` with parameter shadowing so `t` never collides with global variables.
