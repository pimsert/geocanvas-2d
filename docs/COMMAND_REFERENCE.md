# ThaiGeo Studio — Command Reference (`v1.3.0`)

Verified directly against `COMMAND_CATALOG` and `executeCommand` in `src/mathematics/commandRegistry.ts`.

ThaiGeo Studio supports **64 distinct named commands + 2 command aliases (`CircleArc`, `CircleSector`) = 66 catalog entries**, plus direct mathematical assignment syntax. *(ThaiGeo Studio does not claim universal GeoGebra command compatibility.)*

---

## 1. Direct Assignment Syntax

| Syntax | Return Kind | Example | Notes |
| :--- | :--- | :--- | :--- |
| `Name = (xExpr, yExpr)` | `free_point` / `point_expression` | `A = (1, 2)`, `P = (a, a^2)` | Constant coordinates create `free_point`; symbolic expressions create dependent `point_expression`. |
| `f(x) = expr` | `function_plot` | `f(x) = a * x^2 + b * x + c` | Safe recursive-descent AST (zero `eval`); supports `sin`, `cos`, `tan`, `sqrt`, `abs`, `ln`, `log`, `exp`, `pi`, `e`. |
| `name = expr` | `numeric_expression` | `r = d / 2` | Automatically links referenced sliders, measurements, and numeric expressions in the DAG. |

---

## 2. Supported Named Commands (66 Catalog Entries: 64 Distinct + 2 Aliases)

| Category | Command | Supported Signatures | Return Behavior | Valid Example | Notes / Limitations |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Points & Sliders (2)** | `Point` | `Point(x, y)` | `free_point` or `point_expression` | `A = Point(2, 3)` | Finite numeric or symbolic expressions. |
| | `Slider` | `Slider(min, max, [step], [val])` | `slider` | `a = Slider(-5, 5, 0.1, 1)` | Requires `min < max` and positive `step`. |
| **Linear (4)** | `Line` | `Line(A, B)` | `line_two_points` | `l1 = Line(A, B)` | Undefined if `A = B`. |
| | `Segment` | `Segment(A, B)` · `Segment(Start, lengthExpr)` | `segment_two_points` (+ constrained endpoint) | `s1 = Segment(A, B)` · `s2 = Segment(A, L / 2)` | Positive finite length required; endpoint stays rotatable. |
| | `Ray` | `Ray(Origin, Through)` | `ray_two_points` | `r1 = Ray(A, B)` | Undefined if `Origin = Through`. |
| | `Vector` | `Vector(From, To)` | `vector_two_points` | `v1 = Vector(A, B)` | Directed displacement vector. |
| **Circles, Arcs & Polygons (11 entries / 9 distinct + 2 aliases)** | `Circle` | `Circle(O, P)` · `Circle(O, radiusExpr)` · `Circle(O, Segment)` · `Circle(A, B, C)` | `circle_center_point` / `circle_center_radius` / `circle_three_points` | `c = Circle(O, s1)` · `c2 = Circle(O, s1 + s2)` | Rejects non-positive/non-finite radii; 3 collinear points yield `undefined`. |
| | `Compass` | `Compass(Segment, Center)` · `Compass(P1, P2, Center)` | `circle_center_radius` | `c = Compass(s1, O)` | Dynamically tracks source segment/distance length. |
| | `Semicircle` | `Semicircle(A, B)` | `circular_arc` (`semicircle`) | `arc1 = Semicircle(A, B)` | Dynamic semicircle on diameter `AB`. |
| | `CircularArc` | `CircularArc(O, A, B)` | `circular_arc` (`center_start_end`) | `arc2 = CircularArc(O, A, B)` | Exact arc length `L = rθ`. |
| | `CircleArc` *(alias)* | `CircleArc(O, A, B)` | Alias for `CircularArc` | `arc2 = CircleArc(O, A, B)` | Identical behavior to `CircularArc`. |
| | `CircumcircularArc` | `CircumcircularArc(A, B, C)` | `circular_arc` (`circumcircular`) | `arc3 = CircumcircularArc(A, M, B)` | Undefined if `A, B, C` are collinear. |
| | `CircularSector` | `CircularSector(O, A, B)` | `circular_sector` (`center_start_end`) | `sec1 = CircularSector(O, A, B)` | Exact area `A = ½r²θ`, perimeter `P = 2r + rθ`. |
| | `CircleSector` *(alias)* | `CircleSector(O, A, B)` | Alias for `CircularSector` | `sec1 = CircleSector(O, A, B)` | Identical behavior to `CircularSector`. |
| | `CircumcircularSector` | `CircumcircularSector(A, B, C)` | `circular_sector` (`circumcircular`) | `sec2 = CircumcircularSector(A, M, B)` | Undefined if `A, B, C` are collinear. |
| | `Polygon` | `Polygon(P1, P2, P3, ...)` | `polygon` | `P = Polygon(A, B, C, D)` | At least 3 vertices; edges usable by perpendicular/parallel/midpoint/intersect. |
| | `RegularPolygon` | `RegularPolygon(A, B, n)` | `regular_polygon` | `pent = RegularPolygon(A, B, 5)` | Fixed integer `3 <= n <= 24` (dynamic slider `n` deferred to `v1.4+`). |
| **Constructions (7)** | `Intersect` | `Intersect(obj1, obj2, [branchIndex])` | `intersection_point` | `X = Intersect(l1, c1, 0)` | Supports linear, circle, arc, and polygon boundaries (branch `0..64`); `Polygon × Conic` deferred to `v1.4+`. |
| | `Midpoint` | `Midpoint(A, B)` · `Midpoint(seg)` | `midpoint_two_points` / `midpoint_segment` | `M = Midpoint(A, B)` | For Circle/Conic centers via Command Bar, use `ConicFeature(c, "center")` (Canvas **Midpoint / Center** tool handles all). |
| | `PerpendicularLine` | `PerpendicularLine(P, l)` | `perpendicular_line` | `p = PerpendicularLine(C, l1)` | Accepts lines, segments, rays, transformed linears. |
| | `ParallelLine` | `ParallelLine(P, l)` | `parallel_line` | `q = ParallelLine(C, l1)` | Accepts lines, segments, rays, transformed linears. |
| | `PerpendicularBisector` | `PerpendicularBisector(A, B)` · `PerpendicularBisector(seg)` | `perpendicular_bisector` | `b = PerpendicularBisector(A, B)` | Undefined if endpoints coincide. |
| | `AngleBisector` | `AngleBisector(A, B, C)` | `angle_bisector` | `ab = AngleBisector(A, B, C)` | Vertex is middle point `B`. |
| | `Tangent` | `Tangent(P, circle, [branchIndex])` | `tangent_line` | `t = Tangent(P, c1, 0)` | Point-to-circle tangents (branch `0` or `1`); undefined if `P` is strictly inside circle. |
| **Triangle Centers (6)** | `Centroid` | `Centroid(A, B, C)` · `Centroid(tri)` | `triangle_center` (`centroid`) | `G = Centroid(A, B, C)` | Undefined if vertices are collinear. |
| | `Circumcenter` | `Circumcenter(A, B, C)` · `Circumcenter(tri)` | `triangle_center` (`circumcenter`) | `O = Circumcenter(A, B, C)` | Undefined if vertices are collinear. |
| | `Incenter` | `Incenter(A, B, C)` · `Incenter(tri)` | `triangle_center` (`incenter`) | `I = Incenter(A, B, C)` | Undefined if vertices are collinear. |
| | `Orthocenter` | `Orthocenter(A, B, C)` · `Orthocenter(tri)` | `triangle_center` (`orthocenter`) | `H = Orthocenter(A, B, C)` | Undefined if vertices are collinear. |
| | `Incircle` | `Incircle(A, B, C)` · `Incircle(tri)` | `triangle_circle` (`incircle`) | `ic = Incircle(A, B, C)` | Undefined if vertices are collinear. |
| | `Circumcircle` | `Circumcircle(A, B, C)` · `Circumcircle(tri)` | `triangle_circle` (`circumcircle`) | `cc = Circumcircle(A, B, C)` | Undefined if vertices are collinear. |
| **Measurements (9)** | `Distance` | `Distance(A, B)` · `Distance(P, l)` | `distance_points` / `distance_point_line` | `d = Distance(A, B)` | Exact Euclidean distance. |
| | `Length` | `Length(seg)` · `Length(v)` | `segment_length` | `L = Length(s1)` | Supports segments and vectors. |
| | `Angle` | `Angle(A, B, C)` · `Angle(l1, l2)` · `Angle(A, B, angleExpr[, "cw"\|"ccw"])` | `angle_three_points` / `angle_lines` / given-size angle | `ang = Angle(A, B, C)` · `ang2 = Angle(D, E, ang/2)` | Supports degrees (`30°`), radians (`pi/6`), sliders, angle refs; auto right-angle marker enabled. |
| | `ReflexAngle` | `ReflexAngle(A, B, C)` | `angle_three_points_reflex` | `ref = ReflexAngle(A, B, C)` | Always in `180°–360°`. |
| | `DirectedAngle` | `DirectedAngle(A, B, C[, "cw"\|"ccw"])` | `angle_three_points_ccw` / `angle_three_points_cw` | `dir = DirectedAngle(A, B, C, "cw")` | Always in `0°–360°` (default `"ccw"`). |
| | `InteriorAngles` | `InteriorAngles(Polygon)` | Multiple angle objects | `InteriorAngles(P)` | Creates all interior angles, including reflex (`> 180°`) vertices of concave polygons. |
| | `Area` | `Area(poly)` · `Area(circle)` · `Area(sector)` | `area_measurement` | `ar = Area(sec1)` | Exact polygon, circle (`πr²`), and sector (`½r²θ`) area. |
| | `Perimeter` | `Perimeter(poly)` · `Perimeter(circle)` · `Perimeter(arc)` · `Perimeter(sector)` | `perimeter_measurement` | `per = Perimeter(arc1)` | Exact polygon perimeter, circumference (`2πr`), arc length (`rθ`), or sector perimeter (`2r + rθ`). |
| | `Slope` | `Slope(linear)` | `slope_measurement` | `m = Slope(l1)` | Undefined for vertical lines. |
| **Transformations (4)** | `Translate` | `Translate(obj, vector)` | `transformed_object` | `T1 = Translate(A, v1)` | Transformed objects compose natively via `resolveEffectiveShapeKind`. |
| | `Reflect` | `Reflect(obj, line)` · `Reflect(obj, point)` | `transformed_object` | `R1 = Reflect(A, l1)` | Line reflection or central point reflection (circle inversion deferred to `v1.4+`). |
| | `Rotate` | `Rotate(obj, angleExpr, center)` | `transformed_object` | `Rot = Rotate(A, pi/4, O)` | Supports radians, degrees (`45°`), sliders, angle measurements. |
| | `Dilate` | `Dilate(obj, factorExpr, center)` | `transformed_object` | `Dil = Dilate(T, k, O)` | Non-zero finite scale factor (supports negative scale factors). |
| **Curves & Conics (8)** | `Curve` | `Curve(x(t), y(t), t, tMin, tMax)` | `parametric_curve` | `g = Curve(2*cos(t), sin(t), t, 0, 2*pi)` | Finite parameter interval `tMin < tMax`. |
| | `Parabola` | `Parabola(Focus, Directrix)` | `conic_parabola` | `par = Parabola(F, l1)` | Undefined if focus lies on directrix. |
| | `Ellipse` | `Ellipse(F1, F2, a)` · `Ellipse(F1, F2, P)` | `conic_ellipse` | `el = Ellipse(F1, F2, 4)` | Requires `2a > |F1 F2|`. |
| | `Hyperbola` | `Hyperbola(F1, F2, a)` · `Hyperbola(F1, F2, P)` | `conic_hyperbola` | `hy = Hyperbola(F1, F2, 2)` | Requires `0 < 2a < |F1 F2|`. |
| | `Conic` | `Conic(A, B, C, D, E, F)` · `Conic(equation)` | `general_conic` | `E1 = Conic("5*x^2 + 6*x*y + 5*y^2 = 8")` | Full rotated conic classification & invariants. |
| | `ConicThrough5` | `ConicThrough5(A, B, C, D, E)` | `conic_five_points` | `con5 = ConicThrough5(A, B, C, D, E)` | Hartley-normalized SVD solver; degenerate configurations handled safely. |
| | `ParabolaThrough4` | `ParabolaThrough4(A, B, C, D[, branchIndex])` | `parabola_four_points` | `par = ParabolaThrough4(A, B, C, D, 0)` | Branch `0` or `1` sorted by axis angle in `[0, π)`; branch swap warning disclosed. |
| | `ConicFeature` | `ConicFeature(conic, role)` | `conic_feature` | `F1 = ConicFeature(E1, "focus_0")` | Roles: `center`, `vertex_0/1`, `focus_0/1`, `major_axis`, `minor_axis`, `directrix_0/1`, `asymptote_0/1`. |
| **Polar (3)** | `Polar` | `Polar(expr)` · `Polar(expr, thetaMin, thetaMax)` | `polar_curve` | `rose = Polar("3*cos(5*theta)", 0, pi)` | Explicit `r = f(theta)`. |
| | `PolarSquared` | `PolarSquared(expr)` · `PolarSquared(expr, thetaMin, thetaMax)` | `polar_curve` (`squared`) | `lem = PolarSquared("9*cos(2*theta)")` | Squared-radius `r^2 = g(theta)` (skips `g < 0`). |
| | `PolarPoint` | `PolarPoint(curve, theta[, "positive"\|"negative"])` | `polar_point` | `P = PolarPoint(lem, pi/6, "positive")` | Dependent point on polar curve. |
| **Implicit (1)** | `Implicit` | `Implicit(equation[, "draft"\|"standard"\|"high"])` | `implicit_curve` | `fol = Implicit("x^3 + y^3 = 3*x*y", "high")` | Viewport-aware Marching Squares; non-sign-changing zero sets (e.g. `x^2+y^2=0`) cannot be extracted (`possible_unresolved_zero_set`). |
| **Inequalities (2)** | `Inequality` | `Inequality(expr[, hatchPattern])` | `inequality_region` | `R1 = Inequality("1 <= x^2 + y^2 <= 4", "diagonal_fwd")` | Supports `<`, `<=`, `>`, `>=` and chained bounds. |
| | `Region` | `Region("intersection"\|"union", expr1, expr2, ...)` | `inequality_region` | `S = Region("intersection", "x^2+y^2 <= 9", "y > x - 1")` | Boolean combination of inequalities. |
| **Numerical Calculus (9)** | `Integral` | `Integral(f, a, b[, method, n])` | `numerical_integral` | `I1 = Integral(f, 0, 3, "trapezoid", 12)` | **Numerical approximation** (signed); methods: `midpoint`, `trapezoid`, `simpson`, `adaptive_simpson`. |
| | `AreaBetween` | `AreaBetween(f, g, a, b)` · `AreaBetween(f, a, b)` | `numerical_area_between` | `A1 = AreaBetween(f, g, -2, 2)` | **Numerical approximation** (unsigned geometric area with crossing detection). |
| | `PolarArea` | `PolarArea(curve[, alpha, beta])` | `numerical_polar_area` | `Ap = PolarArea(cardioid, 0, 2*pi)` | **Numerical approximation** (`½∫r²dθ`) with repeated-traversal warning. |
| | `RegionArea` | `RegionArea(region)` | `numerical_region_area` | `Ar = RegionArea(Annulus)` | **Numerical approximation** (adaptive cell subdivision with viewport clipping disclosure). |
| | `ArcLength` | `ArcLength(arc)` · `ArcLength(curve[, a, b])` | `perimeter_measurement` / `numerical_arc_length` | `L = ArcLength(arc1)` · `L2 = ArcLength(c3, 0, 2*pi)` | Exact `rθ` for `circular_arc`; numerical polyline approximation for curves. |
| | `DerivativeAt` | `DerivativeAt(f, x)` | `numerical_derivative` | `df = DerivativeAt(f, 2)` | **Numerical approximation** (Richardson extrapolation with corner/singularity warnings). |
| | `TangentAt` | `TangentAt(curve, xOrPoint)` | `numerical_tangent` | `T1 = TangentAt(f, x0)` | **Numerical approximation**; supports vertical tangents. |
| | `NormalAt` | `NormalAt(curve, xOrPoint)` | `numerical_normal` | `N1 = NormalAt(f, x0)` | **Numerical approximation** perpendicular to `TangentAt`. |
| | `NumericalIntersect` | `NumericalIntersect(c1, c2[, slotIndex])` | `numerical_intersection` | `P1 = NumericalIntersect(C, f, 0)` | **Numerical approximation** (residual-verified root finder). |

---

## 3. Error Conditions & Security Limits

- Rejects undefined object references, invalid argument arity/types, dependency cycles, non-finite numbers, expression length `> 300` characters, AST depth `> 32`, and AST node count `> 128` (`src/mathematics/ast.ts`).
- Zero `eval` or `new Function` execution anywhere in command evaluation.
