# ThaiGeo Studio 2D — General Conic Engine (`v1.1.0` Phase A1)

## 1. Scope & Mathematical Model

ThaiGeo Studio Phase A1 implements general 2D real quadratic conic analysis for:

$$A x^2 + B x y + C y^2 + D x + E y + F = 0$$

with full dynamic integration into `GeometryDocument` (`schemaVersion: 5`), the unified dependency graph, pure topological evaluator, `JSXGraphAdapter`, `ExportScene` (SVG / PNG / Vector PDF / Hybrid PDF / TikZ-XeLaTeX), and `PropertiesInspector`.

## 2. Structural AST Quadratic Extraction (`src/mathematics/quadraticPolynomial.ts`)

- Operates exclusively on the validated expression AST from `src/mathematics/expressionEngine.ts` (zero `eval`, zero `new Function`, zero sampled coordinate interpolation).
- Supports `LHS = RHS` or single `F(x, y)` expressions, expanded/factorized/translated/rotated forms, constant/slider parameters, and constant-argument math calls (e.g. `cos(theta) * x`).
- **Conservative domain & degree policy**:
  - Intermediate products or exponents exceeding degree 2 are rejected with `degree_exceeds_two`.
  - Division by any expression containing `x` or `y`, or functions of `x`/`y` (e.g. `sin(x)`), are rejected with `non_polynomial`.
  - Division by zero is rejected with `division_by_zero`; inequalities (`<`, `>`, `<=`, `>=`) and multiple `=` signs are rejected with `syntax_error`.
  - Expansion steps are bounded by `MAX_POLY_OPS = 256`.

## 3. Symmetric 2×2 Eigensolver & Classification (`src/geometry/constructions/generalConic.ts`)

- **Scale-invariant normalization**: divides `(A, B, C, D, E, F)` by $S = \max(|A|, |B|, |C|, |D|, |E|, |F|)$ with deterministic sign canonicalization.
- **Stable eigendecomposition (`eigenSymmetric2x2`)**: computes the dominant eigenvalue via `Math.hypot` and `trace + sign(trace)*rad` (avoiding cancellation in $\lambda_1$), and recovers $\lambda_2 = \det(Q) / \lambda_1$ (avoiding trace-vs-radical cancellation; note that IEEE-754 evaluation of $\det(Q) = ac - (B/2)^2$ can still lose relative precision for extremely ill-conditioned near-rank-1 matrices where $ac \approx (B/2)^2$, which is explicitly surfaced via `conditionNumber` and `uncertain_near_degenerate`). Produces a right-handed orthonormal eigenbasis ($\det([v_1, v_2]) = +1$).
- **Separate domain tolerances (`CONIC_TOLERANCES`)**:
  - `COEFF_ZERO_REL = 1e-12`, `EIGEN_RANK_REL = 1e-9`, `CONST_ZERO_REL = 1e-9`, `LINEAR_ZERO_REL = 1e-9`, `ISOTROPY_REL = 1e-7`, `NEAR_DEGENERATE_REL = 1e-5`.
- **11+1 Complete Classifications**:
  - Non-degenerate: `circle`, `ellipse`, `hyperbola`, `parabola`.
  - Degenerate / linear / trivial: `intersecting_lines`, `parallel_lines`, `repeated_line`, `single_line`, `single_point`, `empty_set`, `entire_plane`.
  - Confidence disclosure: `confidence: 'high' | 'uncertain_near_degenerate'` plus human-readable `warnings[]` and `hasRepeatedEigenvalues` disclosure for isotropic circles.
- **Parabola focal-parameter convention**: $u^2 = 4 p v$ with $p > 0$ (vertex at origin in canonical frame, focus at $(0, p)$, directrix $v = -p$).

## 4. Schema v5 & Dynamic Linked Features

- `general_conic` (`inputMode: 'equation' | 'coefficients'`, `equation` or `coeffExprs: { A..F }`, overlay flags `showPrincipalAxes`, `showCenter`, `showVertices`, `showFoci`, `showDirectrices`, `showAsymptotes`).
- `conic_feature` (`conicId`, `role`: `center`, `vertex_0`, `vertex_1`, `focus_0`, `focus_1`, `major_axis`, `minor_axis`, `directrix_0`, `directrix_1`, `asymptote_0`, `asymptote_1`).
- Deterministic backward-compatible migrations `v1/v2/v3/v4 -> v5`; `.thaigeo` `fileFormatVersion` remains `1` and IndexedDB `schemaVersion` remains `1`.
- When a slider drives a conic across classification boundaries (e.g. `x^2 + k*x*y + y^2 = 4`), unavailable `conic_feature` children transition cleanly to `{ status: 'undefined', reason: 'feature_unavailable' }` and recover automatically with identical stable IDs when the feature becomes valid again.
