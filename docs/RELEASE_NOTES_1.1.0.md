# ThaiGeo Studio 2D — Release Notes `v1.1.0-rc.1`

> **Status**: Release Candidate (`1.1.0-rc.1`) — Advanced Graphing and Analytic Geometry Edition. Pending explicit owner approval before merging to `main` and deploying to Production.

## Highlights (Phases A1–A6)
1. **General Conic Analysis & Dynamic Conics Through Points (A1, A5.1A, A5.1B)**:
   - Full analysis of $Ax^2 + Bxy + Cy^2 + Dx + Ey + F = 0$ with 11+1 classifications, foci, vertices, center, directrices, asymptotes, and `ConicFeature`.
   - Dynamic **General Conic Through 5 Points** (`ConicThrough5`) using Hartley normalization + Householder QR with column pivoting (scale-invariant across $10^{-4}$ to $10^5$).
   - Dynamic **General Rotated Parabola Through 4 Points** (`ParabolaThrough4`) solving the projective $[s:t]$ discriminant $B^2 - 4AC = 0$ with Inspector Branch 1 / Branch 2 switcher.
2. **Polar Coordinates & Polar Curves (A2)**:
   - Explicit $r = f(\theta)$ and squared-radius $r^2 = g(\theta)$ curves, polar grids, negative-radius styling, and `PolarPoint`.
3. **General Implicit Curves (A3)**:
   - Bounded Marching Squares contour extraction for $F(x, y) = 0$ with saddle disambiguation, pole rejection, and unresolved-zero-set warnings.
4. **2D Inequalities, Vector Regions & Draggable LaTeX Labels (A4)**:
   - Boolean intersection/union inequality regions with holes, solid/dashed strict vs non-strict boundaries, 10 vector hatch presets.
   - Directly draggable mathematical labels supporting KaTeX (`$a_1$`, `$f(x)=x^2+3x+5$`, `$\frac{ax+b}{\sin x}$`) and mixed Thai/English text.
5. **Numerical Calculus & Advanced Intersections (A5)**:
   - `Integral`, `AreaBetween`, `PolarArea`, `RegionArea`, `ArcLength`, `DerivativeAt`, `TangentAt`, `NormalAt`, and `NumericalIntersect` with explicit approximation & singularity disclosures.
6. **Transformation Interoperability, Categorized Toolbar & Square Grid (A5.1C–E)**:
   - Full interoperability for intersecting and measuring dilated, translated, rotated, reflected, and nested transformed objects (including negative-scale & zero-scale degeneracy).
   - Compact 12-category dropdown toolbar with last-used tool memory, Thai/English tool search, and Escape focus restoration.
   - Strictly square Cartesian grid (`gridStepX === gridStepY`, `renderedGapX === renderedGapY`) across all zoom levels, sidebar states, viewports, and academic exports.

## Baseline Metrics (`1.1.0-rc.1`)
- **52** object kinds · **55** mathematical commands · **79** interactive demos · `GeometryDocument` schema `v10` (deterministic `v1–v9 → v10` migration) · **0** new npm dependencies · **0** npm vulnerabilities.
