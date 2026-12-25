# ThaiGeo Studio — Command Reference (v1.0.0)

Derived directly from `src/mathematics/commandRegistry.ts`. ThaiGeo Studio supports **36 named commands** plus direct mathematical assignment syntax. *(Note: ThaiGeo Studio does not claim full GeoGebra command compatibility.)*

## 1. Direct Assignment Syntax
| Syntax | Return Type | Example | Notes |
| :--- | :--- | :--- | :--- |
| `Name = (xExpr, yExpr)` | `free_point` / `point_expression` | `A = (1, 2)`, `P = (a, a^2)` | Numeric literals create `free_point`; symbolic expressions create `point_expression`. |
| `f(x) = expr` | `function_plot` | `f(x) = a * x^2 + b * x + c` | Uses safe AST parser; supports `sin`, `cos`, `tan`, `sqrt`, `abs`, `ln`, `log`, `exp`, `pi`, `e`. |
| `name = expr` | `numeric_expression` | `r = d / 2` | Automatically links referenced measurements/sliders in the dependency graph. |

## 2. Supported Named Commands (36 Commands)
| Category | Command | Supported Signatures | Example |
| :--- | :--- | :--- | :--- |
| **Points & Sliders** | `Point` | `Point(x, y)` | `A = Point(2, 3)` |
| | `Slider` | `Slider(min, max, [step], [value])` | `a = Slider(-5, 5, 0.1, 1)` |
| **Linear** | `Line` | `Line(P1, P2)` | `l1 = Line(A, B)` |
| | `Segment` | `Segment(P1, P2)` · `Segment(Start, lengthExpr)` | `s1 = Segment(A, B)` · `s2 = Segment(A, L / 2)` |
| | `Ray` | `Ray(Origin, Through)` | `r1 = Ray(A, B)` |
| | `Vector` | `Vector(From, To)` | `v1 = Vector(A, B)` |
| **Circles & Polygons** | `Circle` | `Circle(Center, Through)` · `Circle(Center, radiusExpr)` · `Circle(Center, Segment)` · `Circle(P1, P2, P3)` | `c = Circle(O, s1)` · `c2 = Circle(O, s1 + s2)` |
| | `Compass` | `Compass(Segment, Center)` · `Compass(P1, P2, Center)` | `c = Compass(s1, O)` |
| | `Semicircle` | `Semicircle(P1, P2)` | `arc1 = Semicircle(A, B)` |
| | `CircularArc` / `CircleArc` | `CircularArc(Center, Start, End)` | `arc2 = CircularArc(O, A, B)` |
| | `CircumcircularArc` | `CircumcircularArc(P1, P2, P3)` | `arc3 = CircumcircularArc(A, M, B)` |
| | `CircularSector` / `CircleSector` | `CircularSector(Center, Start, End)` | `sec1 = CircularSector(O, A, B)` |
| | `CircumcircularSector` | `CircumcircularSector(P1, P2, P3)` | `sec2 = CircumcircularSector(A, M, B)` |
| | `Polygon` | `Polygon(P1, P2, P3, ...)` | `P = Polygon(A, B, C, D)` |
| | `RegularPolygon` | `RegularPolygon(P1, P2, sides)` | `pent = RegularPolygon(A, B, 5)` |
| **Constructions** | `Intersect` | `Intersect(Obj1, Obj2, [branchIndex])` | `X = Intersect(l1, c1, 0)` |
| | `Midpoint` | `Midpoint(P1, P2)` · `Midpoint(Segment)` | `M = Midpoint(A, B)` · *(Canvas **Midpoint / Center** tool also finds Circle & Conic centers; Command Bar: `ConicFeature(c1, "center")`)* |
| | `PerpendicularLine` | `PerpendicularLine(Point, Line)` | `p = PerpendicularLine(C, l1)` |
| | `ParallelLine` | `ParallelLine(Point, Line)` | `q = ParallelLine(C, l1)` |
| | `PerpendicularBisector` | `PerpendicularBisector(P1, P2)` · `PerpendicularBisector(Seg)` | `b = PerpendicularBisector(A, B)` |
| | `AngleBisector` | `AngleBisector(P1, Vertex, P2)` | `ab = AngleBisector(A, B, C)` |
| | `Tangent` | `Tangent(Point, Circle, [branchIndex])` | `t = Tangent(P, c1, 0)` |
| **Triangle Centers** | `Centroid` | `Centroid(A, B, C)` | `G = Centroid(A, B, C)` |
| | `Circumcenter` | `Circumcenter(A, B, C)` | `O = Circumcenter(A, B, C)` |
| | `Incenter` | `Incenter(A, B, C)` | `I = Incenter(A, B, C)` |
| | `Orthocenter` | `Orthocenter(A, B, C)` | `H = Orthocenter(A, B, C)` |
| | `Circumcircle` | `Circumcircle(A, B, C)` | `cc = Circumcircle(A, B, C)` |
| | `Incircle` | `Incircle(A, B, C)` | `ic = Incircle(A, B, C)` |
| **Measurements** | `Distance` | `Distance(P1, P2)` · `Distance(Point, Line)` | `d = Distance(A, B)` |
| | `Length` | `Length(Segment)` | `L = Length(s1)` |
| | `Angle` | `Angle(P1, Vertex, P2)` · `Angle(Line1, Line2)` · `Angle(Arm, Vertex, angleExpr[, "cw"\|"ccw"])` | `ang = Angle(A, B, C)` · `ang2 = Angle(D, E, ang/2)` |
| | `ReflexAngle` | `ReflexAngle(P1, Vertex, P2)` (180–360°) | `ref = ReflexAngle(A, B, C)` |
| | `DirectedAngle` | `DirectedAngle(P1, Vertex, P2[, "cw"\|"ccw"])` (0–360°) | `dir = DirectedAngle(A, B, C, "cw")` |
| | `InteriorAngles` | `InteriorAngles(Polygon)` (convex & concave >180°) | `InteriorAngles(P)` |
| | `Area` | `Area(Polygon)` · `Area(Circle)` · `Area(Sector)` | `ar = Area(sec1)` *(Sector area: `½ r² θ`)* |
| | `Perimeter` | `Perimeter(Polygon)` · `Perimeter(Circle)` · `Perimeter(Arc)` · `Perimeter(Sector)` | `per = Perimeter(arc1)` *(Arc length: `r θ`; Sector perimeter: `2r + r θ`)* |
| | `Slope` | `Slope(Linear)` | `m = Slope(l1)` |
| **Transformations** | `Translate` | `Translate(Obj, Vector)` | `T1 = Translate(A, v1)` |
| | `Reflect` | `Reflect(Obj, LineOrPoint)` | `R1 = Reflect(A, l1)` |
| | `Rotate` | `Rotate(Obj, angleExpr, Center)` | `Rot = Rotate(A, pi/4, O)` |
| | `Dilate` | `Dilate(Obj, factorExpr, Center)` | `Dil = Dilate(T, k, O)` |
| **Curves & Conics** | `Curve` | `Curve(xExpr, yExpr, param, tMin, tMax)` | `g = Curve(2*cos(t), sin(t), t, 0, 2*pi)` |
| | `Parabola` | `Parabola(Focus, Directrix)` | `par = Parabola(F, l1)` |
| | `Ellipse` | `Ellipse(F1, F2, semiMajorExpr)` | `el = Ellipse(F1, F2, 4)` |
| | `Hyperbola` | `Hyperbola(F1, F2, semiMajorExpr)` | `hy = Hyperbola(F1, F2, 2)` |
| | `Conic` | `Conic(A, B, C, D, E, F)` or `Conic("equation")` | `E1 = Conic("5*x^2 + 6*x*y + 5*y^2 = 8")` |
| | `ConicThrough5` | `ConicThrough5(A, B, C, D, E)` (dynamic general conic through 5 distinct points) | `con5 = ConicThrough5(A, B, C, D, E)` |
| | `ParabolaThrough4` | `ParabolaThrough4(A, B, C, D[, branchIndex])` (dynamic rotated parabola through 4 points; `branchIndex` `0` or `1`) | `par = ParabolaThrough4(A, B, C, D, 0)` |
| | `ConicFeature` | `ConicFeature(conic, role)` (`center`, `vertex_0`, `vertex_1`, `focus_0`, `focus_1`, `major_axis`, `minor_axis`, `directrix_0`, `directrix_1`, `asymptote_0`, `asymptote_1`) | `F1 = ConicFeature(E1, "focus_0")` |
| **Polar** | `Polar` | `Polar(expr)` or `Polar(expr, thetaMin, thetaMax)` | `rose = Polar("3*cos(5*theta)", 0, pi)` |
| | `PolarSquared` | `PolarSquared(expr)` or `PolarSquared(expr, thetaMin, thetaMax)` | `lem = PolarSquared("9*cos(2*theta)")` |
| | `PolarPoint` | `PolarPoint(curve, theta[, "positive"|"negative"])` | `P = PolarPoint(lem, pi/6, "positive")` |
| **Implicit** | `Implicit` | `Implicit(equation[, "draft"|"standard"|"high"])` | `fol = Implicit("x^3 + y^3 = 3*x*y", "high")` |
| **Inequalities** | `Inequality` | `Inequality(expr[, hatchPattern])` (supports `<`, `<=`, `>`, `>=`, chained `1 <= x^2+y^2 <= 4`) | `R1 = Inequality("1 <= x^2 + y^2 <= 4", "diagonal_fwd")` |
| | `Region` | `Region("intersection"|"union", expr1, expr2, ...)` | `S = Region("intersection", "x^2+y^2 <= 9", "y > x - 1")` |
| **Numerical Calculus** | `Integral` | `Integral(f, a, b[, method, n])` (signed definite integral; `midpoint`/`trapezoid`/`simpson`/`adaptive_simpson`) | `I1 = Integral(f, 0, 3, "trapezoid", 12)` |
| | `AreaBetween` | `AreaBetween(f, g, a, b)` or `AreaBetween(f, a, b)` (unsigned geometric area with crossing split) | `A1 = AreaBetween(f, g, -2, 2)` |
| | `PolarArea` | `PolarArea(curve[, alpha, beta])` (swept area `1/2 ∫ r² dθ` with repeated-traversal check) | `Ap = PolarArea(cardioid, 0, 2*pi)` |
| | `RegionArea` | `RegionArea(region)` (adaptive boundary-cell subdivision area with clipping disclosure) | `Ar = RegionArea(Annulus)` |
| | `ArcLength` | `ArcLength(arc)` · `ArcLength(curve[, a, b])` (Circular Arc `r θ`, or Cartesian/Parametric/Polar/Implicit polyline length) | `L = ArcLength(arc1)` · `L2 = ArcLength(c3, 0, 2*pi)` |
| | `DerivativeAt` | `DerivativeAt(f, x)` (scale-aware Richardson derivative with corner/singularity diagnostics) | `df = DerivativeAt(f, 2)` |
| | `TangentAt` | `TangentAt(curve, xOrPoint)` (numerical tangent line supporting vertical tangents) | `T1 = TangentAt(f, x0)` |
| | `NormalAt` | `NormalAt(curve, xOrPoint)` (numerical normal line) | `N1 = NormalAt(f, x0)` |
| | `NumericalIntersect` | `NumericalIntersect(c1, c2[, slotIndex])` (residual-verified numerical intersection point) | `P1 = NumericalIntersect(C, f, 0)` |

## 3. Canvas Drawing Workflow Shortcuts
- **Right-click on Canvas (while a construction tool is active)**: Cancels any in-progress construction step, clears staged points/previews, and switches immediately to **Select / Move** (suppressing both Object and Browser context menus so you can drag immediately).
- **Right-click on an object (while Select / Move is active)**: Opens the **Object Context Menu** (or **Bulk Context Menu** when right-clicking an object in a multi-selection).
- **Escape**: Closes open dialogs, popovers, or context menus first; otherwise cancels the active construction tool and switches to **Select / Move** (or clears selection when already in Select / Move). Does not interfere with typing in text inputs.

## 4. Error Conditions & Security Limits
- Rejects undefined object references, wrong argument arity/types, dependency cycles, non-finite numbers, expression length > 300 chars, AST depth > 32, and AST nodes > 128.
