# ThaiGeo Studio 2D — General Implicit Curve Engine (`v1.1.0` Phase A3)

## 1. Architecture & Separation of Concerns

- **Safe Implicit Parser & Domain-Preserving Evaluator** (`src/mathematics/implicitExpression.ts`):
  - Parses `F(x, y) = 0` and `LHS = RHS` via the existing `expressionEngine.ts` AST (zero `eval`, zero `new Function`, zero duplicate parser).
  - Preserves original expression domains (`x/x` remains undefined at `x = 0`; `ln(x)` undefined for `x <= 0`; `sqrt(x)` undefined for `x < 0`).
  - Rejects inequalities (`<`, `>`, `<=`, `>=`, reserved for Phase A4) and multiple `=` signs.
- **Marching Squares & Numerical Topology Engine** (`src/geometry/constructions/implicitContour.ts`):
  - Pure TypeScript, independent of React, JSXGraph, DOM, and Zustand.
  - Preserves the specialized analytic `general_conic` engine (Phase A1) for quadratics; `implicit_curve` serves general higher-degree algebraic and transcendental equations.

## 2. Marching Squares, Asymptotic Decider & Shared-Edge Consistency

- **Uniform Bounded Grid**: `draft = 40²`, `standard = 64²`, `high = 96²` (clamped to `[24, 128]`), bounded by `MAX_FIELD_EVALS = 40,000`, `MAX_SEGMENTS = 12,000`, `MAX_VERTICES = 20,000`.
- **Shared-Edge Cache**: Every horizontal (`"h:ix:iy"`) and vertical (`"v:ix:iy"`) grid edge intersection is solved once and cached, guaranteeing identical vertex coordinates and **zero cracks** between adjacent cells.
- **Saddle Disambiguation (Cases `5` & `10`)**: Evaluates the cell center $F(c_x, c_y)$ directly when valid and falls back to the Nielson–Hamann **Asymptotic Decider** $F_{\text{saddle}} = (f_{00} f_{11} - f_{10} f_{01}) / (f_{00} + f_{11} - f_{10} - f_{01})$ with deterministic tie-breaking on degenerate saddles. (Disclosed limitation: bilinear saddle resolution does not prove exact topology for arbitrary continuous functions.)
- **Safeguarded Root Refinement & Pole Rejection**: Each sign-changing edge undergoes up to `MAX_BISECT_ITERS = 6` bisection steps. Midpoint blowups (`|fMid| > 4 * max(|f0|, |f1|)`) or non-converging residuals reject the edge as a pole/discontinuity (`poleRejectionCount`), preventing `1/x`, `1/(x²+y²-1)`, or `tan(x)-y` poles from drawing fake zero-level contours.

## 3. Non-Sign-Changing Zero Sets & Honest Status Semantics

Finite sign-change contouring cannot reliably reconstruct repeated roots (`(x²+y²-1)² = 0`), isolated points (`x²+y² = 0`), or tangential zero sets (`(x-y)² = 0`). Rather than fabricating curves or falsely claiming a proven empty set, the engine explicitly classifies results into:
- `contour_detected` (approximate sampled polylines with `isClosed` / `isClipped` flags)
- `possible_unresolved_zero_set` (no sign change on grid, but `min|F| <= 1e-4 * fieldScale`)
- `no_contour_detected` (distinct from a proven empty set)
- `constant_zero_field` / `constant_nonzero_field`
- `invalid_domain_everywhere`

## 4. Synchronous Performance Justification (Web Worker Decision)

Benchmarks on `96×96` Folium of Descartes (`11,034` evaluations, `9,216` cells) complete in `~20 ms` (and `64×64` standard quality in `~8 ms`), well within interactive responsiveness budgets. Keeping Phase A3 synchronous avoids Web Worker serialization latency and stale-export race conditions while preserving deterministic single-pass `ExportScene` parity. Bounded Web Workers remain an option for Phase A4 filled-region / Boolean workloads if measurements justify them.
