# Categorized Grouped Toolbar Architecture (`A5.1D`)

## Design Goals
Replace the overcrowded multi-row flat toolbar with a compact, single-row GeoGebra-style categorized dropdown toolbar while keeping all 52 geometry/mathematics tools discoverable and keyboard-accessible.

## Category Structure (12 Groups)
1. **Select (`select`)**: Standalone 1-click Select/Move button.
2. **Points (`points`)**: Free Point, Point on Object, Intersect, Midpoint, Orthogonal Projection.
3. **Lines (`lines`)**: Line, Segment, Ray, Vector.
4. **Construct (`constructions`)**: Perpendicular, Parallel, Perpendicular Bisector, Internal/External Angle Bisectors.
5. **Circles (`circles`)**: Circle (2 pts), Circle (Radius), Circle (3 pts), Circle Tangents.
6. **Polygons (`polygons`)**: Triangle, Polygon, Regular Polygon.
7. **Centers (`centers`)**: Centroid (G), Circumcenter (O), Incenter (I), Orthocenter (H), Circumcircle, Incircle.
8. **Conics (`conics`)**: Conic (5 Points), Parabola (4 Points), General Conic, Parabola (Focus+Directrix), Ellipse, Hyperbola.
9. **Graphs (`graphs`)**: Polar Curve, Implicit Curve, Inequality Region, Slider.
10. **Transform (`transform`)**: Translate, Reflect Line, Reflect Point, Rotate, Dilate.
11. **Measure (`measure`)**: Angle, Distance, Area, Slope.
12. **Annotate (`annotate`)**: Text/LaTeX, Right-Angle Marker, Equal-Length Ticks, Equal-Angle Arcs, Parallel Chevrons.

## Usability Features
- **Last-Used Tool Memory**: Each category split-button remembers the last selected tool in that group for 1-click re-activation.
- **Thai & English Tool Search**: Built-in search input (`toolbar-search-input`) filters all tools by Thai name, English name, category name, or tool ID.
- **Accessibility**: `role="menu"` / `role="menuitem"`, `aria-expanded`, `aria-pressed`, click-outside dismissal, and `Escape` keyboard dismissal.
