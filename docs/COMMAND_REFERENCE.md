# Mathematical Command Reference (`src/mathematics/commandRegistry.ts`)

| Category | Example Syntax | Resulting Object |
| :--- | :--- | :--- |
| **Points** | `A = Point(2, 3)` · `P = Point(2, f(2))` | `free_point` / `point_expression` |
| **Linear** | `l = Line(A, B)` · `s = Segment(A, B)` · `r = Ray(A, B)` · `v = Vector(A, B)` | Linear objects |
| **Derived Lines** | `Perpendicular(P, l)` · `Parallel(P, l)` · `PerpendicularBisector(A, B)` · `AngleBisector(A, B, C)` | Phase 3 derived lines |
| **Intersections & Centers** | `Intersect(l1, l2)` · `Midpoint(A, B)` · `Project(P, l)` · `Centroid(A, B, C)` · `Circumcenter(T)` · `Incenter(T)` · `Orthocenter(T)` | Phase 3 derived points |
| **Circles & Polygons** | `Circle(C, r)` · `Circle(A, B, C)` · `Circumcircle(T)` · `Incircle(T)` · `Polygon(A, B, C)` · `RegularPolygon(A, B, 5)` | Circles & Polygons |
| **Measurements** | `d = Distance(A, B)` · `Length(s)` · `Angle(A, B, C)` · `Area(T)` · `Perimeter(T)` · `Slope(l)` | `measurement` (usable as numeric variable!) |
| **Transformations** | `Translate(P, v)` · `Reflect(P, l)` · `Reflect(P, O)` · `Rotate(P, 45°, O)` · `Dilate(T, k, O)` | `transformed_object` |
| **Sliders & Algebra** | `a = Slider(-5, 5, 0.1)` · `r = d / 2` · `Delta = b^2 - 4*a*c` | `numeric_slider` / `numeric_expression` |
| **Functions & Curves** | `f(x) = a*x^2 + b*x + c` · `Curve(3*cos(t), 3*sin(t), t, 0, 2*pi)` | `function_plot` / `parametric_curve` |
| **Conics** | `Parabola(F, l)` · `Ellipse(F1, F2, P)` · `Hyperbola(F1, F2, P)` | `conic_parabola` / `conic_ellipse` / `conic_hyperbola` |

All commands validate parent types, arity, expression syntax, and DAG acyclicity (`validateDocumentGraph`) before committing atomically to `documentStore`.
