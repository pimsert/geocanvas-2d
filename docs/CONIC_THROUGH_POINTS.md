# General Conic Through Five Points (`conic_five_points`)

## Mathematical Formulation

Given five points $P_i = (x_i, y_i)$ for $i = 1, \dots, 5$, ThaiGeo Studio constructs the homogeneous real quadratic conic:

$$A x^2 + B x y + C y^2 + D x + E y + F = 0.$$

### Numerical Linear Algebra
1. **Duplicate / Non-finite Pre-Check**: Rejects duplicate or non-finite input points before linear algebra.
2. **Hartley Isotropic Normalization**: Translates the centroid $(\bar{x}, \bar{y})$ to the origin and scales points so the root-mean-square distance to the origin is $\sqrt{2}$. This prevents catastrophic conditioning on large or small coordinate scales.
3. **Rank-Revealing Householder QR with Column Pivoting**: Constructs the $5 \times 6$ normalized design matrix $M$ with rows $[u_i^2, u_i v_i, v_i^2, u_i, v_i, 1]$ and computes the right nullspace via Householder QR on $M^T$ without forming normal equations $M^T M$ and without arbitrarily fixing $F = 1$ (valid conics may pass through the origin where $F = 0$).
4. **Un-normalization & Classification**: Transforms coefficients back into original world coordinates, verifies all five point residuals, and delegates classification (circle, ellipse, hyperbola, parabola, intersecting lines, parallel lines, coincident line, single point, empty, or uncertain) to the Phase A1 `analyzeGeneralConic` engine.

### Important Mathematical Notes
- A rank-5 design matrix determines a projectively unique nonzero coefficient vector, which may still be a reducible/degenerate conic (e.g., 3 points on one line and 2 points on another line produce `intersecting_lines`).
- Configurations with rank $< 5$ (such as 4 or 5 collinear points, or duplicate points) are explicitly reported as underdetermined rather than silently fitted.
- Dynamic parent references (`parents: [p1, p2, p3, p4, p5]`) recompute the conic whenever any parent point is dragged.

## Command & Tool
- Interactive tool: **Conics → Conic (5 Points)** (`conic_five_points`)
- Command bar: `ConicThrough5(A, B, C, D, E)`
- Compatible with `ConicFeature(conic, role)` and academic SVG / PDF / TikZ export.
