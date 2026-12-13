# NUMERICAL_GEOMETRY.md — Algorithms, Tolerances & Degeneracy Matrix

## 1. Scale-Aware Tolerance Policy (`src/geometry/validation/tolerances.ts`)
- `EPS_ABS = 1e-12` (absolute zero guard)
- `EPS_REL = 1e-9` (relative comparison)
- `epsLen(L) = max(EPS_ABS, EPS_REL * max(|L|, 1))` (scale-aware length tolerance)
- `EPS_ANG = 1e-8 rad` (normalized sine/cosine parallelism, collinearity, and orthogonality)
- `HIT_PX_DESKTOP = 10 px`, `HIT_PX_TOUCH = 18 px` (screen-space hit tolerance converted dynamically via `unitX`)

## 2. Numerically Stable Algorithms (Phase 3)
- **Circumcenter `O`**: Translated to local origin `A' = (0, 0)`, `B' = B - A`, `C' = C - A` before computing `O' = (c'²B'⊥ - b'²C'⊥) / (2(B' × C'))`, eliminating catastrophic cancellation under large coordinate offsets (`1e4+`).
- **Orthocenter `H`**: Computed directly by intersecting altitudes from `A` (`⊥ BC`) and `B` (`⊥ CA`) in local translated coordinates — completely independent of Euler's identity `3G - 2O`.
- **Incenter `I` & Incircle**: Positive side-length weights `I = (aA + bB + cC)/(a+b+c)`, `r_in = 2·Area/(a+b+c)`.
- **Centroid `G`**: `(A + B + C)/3`; mathematically defined even for collinear/coincident vertices.
- **Midpoint `M`**: `A + (B - A)/2`; mathematically defined even for coincident endpoints.
- **Angle Bisectors**: Unit ray vectors `u = (A-B)/|A-B|`, `v = (C-B)/|C-B|`; straight angle (`u = -v`) uses unique perpendicular `(-u_y, u_x)`; external bisector is strictly orthogonal to internal bisector; zero-length arms rejected as `degenerate`.

## 3. Degeneracy & Recovery Matrix
| Case | Affected Constructions | Status & Behavior | Recovery |
| --- | --- | --- | --- |
| Coincident endpoints `A = B` | Midpoint | **Defined** (`M = A`) | Always defined |
| Coincident endpoints `A = B` | Line, Segment, Ray, Vector, Perp Bisector, Circle(2pt) | `degenerate` (`coincident_points` / `zero_radius`), hidden | Auto-recovers when `A != B` |
| Collinear / near-collinear `△ABC` | Centroid `G` | **Defined** | Always defined |
| Collinear / near-collinear `△ABC` | Circumcenter `O`, Incenter `I`, Orthocenter `H`, Circumcircle, Incircle | `degenerate` (`collinear_points`), hidden; descendants `undefined` | Auto-recovers when non-collinear |
| Parallel / Coincident lines | Line-Line intersection | `undefined` (`parallel_lines` / `coincident_lines`) | Auto-recovers when intersecting |
| Disjoint / Nested / Concentric circles | Circle-Circle intersection | `undefined` (`disjoint_circles` / `nested_circles` / `concentric_circles`) | Auto-recovers when intersecting |
| Interior point `d < r` | Circle tangents & tangent points | `undefined` (`point_inside_circle`) | Auto-recovers when `d >= r` |

## 4. Known Numerical Limitations
- IEEE-754 `float64` arithmetic (not exact arbitrary-precision arithmetic or formal symbolic theorem proving).
- Under extreme coordinate offsets (`>= 1e5`) combined with tiny local triangles, floating-point precision degrades predictably within documented relative tolerances.
