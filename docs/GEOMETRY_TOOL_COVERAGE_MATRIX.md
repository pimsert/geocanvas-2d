# ThaiGeo Studio — GeoGebra Graphics Tools Coverage Matrix (`v1.3.0-beta.3`)

Audit against the GeoGebra Graphics Tools Manual (`https://geogebra.github.io/docs/manual/en/tools/Graphics_Tools/`). Status reflects verified implementation and automated tests (not merely schema presence).

## 1. Supported & Partially Supported Geometry Tools

| Tool / Feature | Canvas Support | Command Bar Support | GGB Import Support | Export (SVG/PNG/PDF/TikZ) | Dynamic Dependency | Mathematical Notes / Limitations | Priority | Release |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Point / Free Point** | Supported | Supported (`Point(x,y)`) | Supported | Supported | Supported | Finite 2D coordinates | Core | v1.0 |
| **Point on Object** | Supported | Supported | Supported | Supported | Supported | Line, Segment, Ray, Circle, Arc, Polygon boundary | Core | v1.0 / v1.3 |
| **Intersect** | Supported | Supported (`Intersect`) | Supported | Supported | Supported | Line/Segment/Ray/Circle/Arc/Polygon/Conic/Curve; Polygon × Conic not yet supported | Core | v1.0 / v1.3 |
| **Midpoint or Center** | Supported | Supported (`Midpoint`, `ConicFeature`) | Supported | Supported | Supported | 2 pts, Segment, Polygon edge, Circle center, Conic center | Core | v1.0 / v1.3 |
| **Line / Segment / Ray / Vector** | Supported | Supported | Supported | Supported | Supported | Full linear primitives | Core | v1.0 |
| **Segment with Given Length** | Supported (`ToolParameterDialog`) | Supported (`Segment(A, expr)`) | Partial | Supported | Supported | Rotatable constrained endpoint; supports constants, sliders, segments, expressions | High | v1.3-beta.3 |
| **Perpendicular / Parallel Line** | Supported | Supported | Supported | Supported | Supported | Supports Lines, Segments, Rays, Polygon edges, Axes (import) | Core | v1.0 / v1.3 |
| **Perpendicular / Angle Bisector** | Supported | Supported | Supported | Supported | Supported | Internal & external bisectors; Polygon edge support | Core | v1.0 / v1.3 |
| **Orthogonal Projection** | Supported | Supported | Supported | Supported | Supported | Unclamped Supporting Line semantics for obtuse altitudes | High | v1.3 |
| **Tangents** | Supported | Supported (`Tangent`) | Supported | Supported | Supported | Point-to-Circle tangents (2 branches); general conic tangents via numerical tangent | High | v1.0 / v1.2 |
| **Polygon / Triangle** | Supported | Supported (`Polygon`) | Supported | Supported | Supported | First-class edge references & boundary intersections | Core | v1.0 / v1.3 |
| **Regular Polygon** | Supported (`ToolParameterDialog`) | Supported (`RegularPolygon`) | Supported (`Polygon(A,B,n)`) | Supported | Supported | Fixed integer `3 <= n <= 24` (dynamic slider `n` deferred to v1.4+) | Core | v1.0 / v1.3 |
| **Circle (Center+Point / Radius / 3 Pts)** | Supported (`ToolParameterDialog`) | Supported (`Circle`) | Supported | Supported | Supported | Supports constants, variables, sliders, segments, polygon edges, expressions | Core | v1.0 / v1.3 |
| **Compass** | Supported | Supported (`Compass`) | Supported (`Circle(O, s)`) | Supported | Supported | Segment, Polygon edge, or 2 points as dynamic radius | High | v1.3-beta.3 |
| **Semicircle** | Supported | Supported (`Semicircle`) | Supported | Supported | Supported | Dynamic `circular_arc` (`semicircle`); arc length via `Perimeter` | High | v1.3-beta.3 |
| **Circular Arc / Circumcircular Arc** | Supported | Supported (`CircularArc`, `CircumcircularArc`) | Supported | Supported | Supported | Finite-domain intersections & point-on-arc supported | High | v1.3-beta.3 |
| **Circular Sector / Circumcircular Sector** | Supported | Supported (`CircularSector`, `CircumcircularSector`) | Supported | Supported | Supported | Dynamic filled area (`Area`) and perimeter (`Perimeter`) | High | v1.3-beta.3 |
| **Conics (Ellipse, Hyperbola, Parabola, 5-pt Conic)** | Supported | Supported | Unsupported (import) | Supported | Supported | Native analytic conics + Hartley-normalized 5-pt conic & 4-pt parabola | High | v1.1 |
| **Angle (3-pt, 2-line, Interior, Reflex, CCW, CW)** | Supported | Supported (`Angle`, `ReflexAngle`, `DirectedAngle`, `InteriorAngles`) | Supported | Supported | Supported | Automatic right-angle square (`Auto`/`Arc`/`Right ∟`), concave polygon >180° interior angles | Core | v1.3-beta.3 |
| **Angle with Given Size** | Supported (`ToolParameterDialog`) | Supported (`Angle(A, B, expr[, dir])`) | Partial | Supported | Supported | Supports 0–360°, deg/rad, sliders, `ang1`, `ang1/2`, `2*ang1`, CW/CCW | High | v1.3-beta.2 |
| **Distance / Length / Area / Perimeter / Slope** | Supported | Supported | Partial | Supported | Supported | Supports polygons, circles, arcs, sectors, segments, polygon edges | Core | v1.0 / v1.3 |
| **Translate / Reflect / Rotate / Dilate** | Supported (`ToolParameterDialog`) | Supported | Supported | Supported | Supported | Transformed objects compose natively via `resolveEffectiveShapeKind` | Core | v1.0 / v1.3 |
| **Slider / Text / Academic Markers** | Supported | Supported | Partial (safe text) | Supported | Supported | Safe KaTeX allowlist; no JS/GGBScript execution | Core | v1.0 / v1.3 |

## 2. Out-of-Scope Tools (Roadmap v1.4+)

| Tool / Feature | Status | Reason / Roadmap Target |
| :--- | :--- | :--- |
| **Locus** | Unsupported | Requires parametric locus curve tracing engine (Roadmap v1.4+) |
| **Reflect about Circle (Inversion)** | Unsupported | Nonlinear circle inversion transform outside affine `transformed_object` (Roadmap v1.4+) |
| **Rigid Polygon / Vector Polygon** | Unsupported | Specialized constrained rigid-body dragging semantics (Roadmap v1.4+) |
| **Polyline** | Unsupported | Open multi-segment polyline primitive (Roadmap v1.4+) |
| **Attach / Detach Point** | Unsupported | Runtime topology mutation of point constraints (Roadmap v1.4+) |
| **Vector from Point** | Partial (`Translate` + `Vector`) | Dedicated shortcut tool (Roadmap v1.4+) |
| **Best Fit Line / Statistics / Spreadsheet** | Unsupported | Outside 2D Dynamic Geometry scope (Roadmap v1.4+) |
| **Image / Pen / Freehand / Action Objects (Button, Checkbox, Input Box)** | Unsupported | Intentionally excluded to keep documents pure mathematical & script-free |
| **CAS / 3D Graphics / Custom Macros** | Unsupported | Intentionally out of 2D scope (3D is a separate application) |
