# INTERSECTION_SEMANTICS.md — Domain-Aware Intersections & Branch Identity

## 1. Domain Distinction Policy
ThaiGeo Studio strictly distinguishes linear object domains and **never silently extends finite segments or rays**:
- **Infinite Line** (`line_two_points`, `perpendicular_line`, `parallel_line`, `perpendicular_bisector`, `angle_bisector`, `tangent_line`): scalar parameter `t ∈ (-∞, +∞)`.
- **Finite Segment / Vector** (`segment_two_points`, `vector_two_points`): `t ∈ [-tolT, 1 + tolT]`.
- **Ray** (`ray_two_points`): `t >= -tolT`.

## 2. Structured Classification (`IntersectionResult`)
Every solver (`intersectLinearLinear`, `intersectLinearCircle`, `intersectCircleCircle`) returns:
- `none`: no real intersection (`parallel_lines`, `outside_finite_domain`, `no_intersection`, `disjoint_circles`, `nested_circles`, `concentric_circles`).
- `one`: unique intersection or tangency (`tangency`, `external_tangency`, `internal_tangency`).
- `two`: two distinct real intersections.
- `infinite`: coincident lines or coincident circles (`coincident_lines`, `coincident_circles`).
- `degenerate` / `invalid_parent`: zero-length defining vector, zero-radius circle, or undefined parent.

## 3. Deterministic Branch Ordering & Tangency Identity
- **Line–Circle (`branchIndex: 0 | 1`)**: Ordered by increasing scalar parameter `s1 <= s2` along the oriented line `P1 -> P2`.
- **Circle–Circle (`branchIndex: 0 | 1`)**: Oriented relative to unit center vector `u = (C2 - C1)/d` and left-hand normal `n = (-u_y, u_x)`:
  - `branchIndex: 0` = `M + h·n` (left side of `C1 -> C2`)
  - `branchIndex: 1` = `M - h·n` (right side of `C1 -> C2`)
- **Circle Tangents (`branchIndex: 0 | 1`)**: Relative to unit radial vector `u = (P - O)/d` and left-hand normal `n = (-u_y, u_x)`:
  - `branchIndex: 0` = left tangent point/line, `branchIndex: 1` = right tangent point/line.
  - On-circle tangency (`|d - r| <= tol`): uses radius normal directly (never normalizing zero vector `P - T`).
- **Tangency & Recovery**: When two branches merge at tangency (`classification: 'one'`), **both** persistent `intersection_point` objects remain `defined` at the tangency point while preserving their distinct stable IDs. When parents separate (`none`), both transition to `undefined` and propagate `undefined` to descendants; when parents re-intersect, both recover deterministically with identical IDs.
- **Documented Continuity Limitation**: Deterministic algebraic branch ordering does **not** guarantee globally continuous identity when a defining line reverses orientation or when circles pass through tangency/coincidence.
