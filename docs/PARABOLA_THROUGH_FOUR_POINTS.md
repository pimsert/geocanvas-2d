# General Rotated Parabola Through Four Points (`parabola_four_points`)

## Mathematical Formulation

Four points $P_1, P_2, P_3, P_4$ in general position impose four linear constraints on the 6-dimensional homogeneous space of real conics, yielding a 2-dimensional conic pencil:

$$q(s, t) = s \cdot q_1 + t \cdot q_2, \quad [s : t] \in \mathbb{RP}^1,$$

where $\{q_1, q_2\}$ is an orthonormal basis of $\ker(M)$ computed via Hartley normalization and rank-revealing Householder QR with column pivoting on the $4 \times 6$ design matrix $M$.

### Projective Parabolic Condition
A conic in the pencil is parabolic when its quadratic discriminant vanishes:

$$B(s, t)^2 - 4 A(s, t) C(s, t) = \alpha s^2 + \beta s t + \gamma t^2 = 0.$$

Solving this homogeneous quadratic in projective $[s:t]$ handles all cases cleanly, including finite roots, repeated roots, roots at infinity ($t = 0$), and identically zero discriminants.

### Solution Counts and Degenerate Filtering
Each candidate root is un-normalized, residual-checked against all four input points, and passed to `analyzeGeneralConic`. Only genuine **nondegenerate parabolas** (`classification === 'parabola'`) are accepted:
- **Two real rotated parabolas (`two_parabolas`)**: Generic convex non-parallelogram quadrilaterals admit two distinct rotated parabolas (`branchIndex: 0 | 1`).
- **One real parabola (`one_parabola`)**: Repeated-root boundary configurations (e.g., certain trapezoids where one root is a degenerate parallel-line pair and the other is a nondegenerate parabola).
- **Degenerate only (`degenerate_only`)**: Parallelograms and rectangles have two pairs of parallel opposite sides that exhaust both roots of $B^2 - 4AC = 0$, so **no nondegenerate parabola** passes through the four vertices of a parallelogram.
- **No real parabola (`no_parabola`)**: Non-convex configurations where one point lies strictly inside the triangle of the other three have negative discriminant ($\beta^2 - 4\alpha\gamma < 0$).

## Command, Tool & Branch Selection
- Interactive tool: **Conics → Parabola (4 Points)** (`parabola_four_points`)
- Command bar: `ParabolaThrough4(A, B, C, D)` or `ParabolaThrough4(A, B, C, D, branchIndex)` (`0` or `1`)
- Inspector panel displays the number of real parabola branches and lets users switch between Branch 1 and Branch 2 dynamically.
