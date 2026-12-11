# Measurement Semantics

All measurements are first-class numeric objects in `GeometryDocument` (`kind: 'measurement'`) and participate directly in the unified dependency DAG (e.g., `d = Distance(A, B)` → `r = d / 2` → `Circle(C, r)`).

- **Distances & Lengths**: Euclidean distance `Math.hypot(dx, dy)` for `distance_points`, `segment_length`, `vector_magnitude`; orthogonal point-to-supporting-line distance for `distance_point_line`.
- **Angles**: `angle_three_points` (`A-B-C` with vertex `B`) uses `atan2` on unit ray directions. Stored numeric `value` is in **radians** (SI standard for `sin(ang)`, `cos(ang)`), while `angleDeg` holds degrees `[0°, 180°]` for UI display and angle arc rendering. Coincident arms yield `undefined`.
- **Area & Perimeter**: `polygon_area` uses translated Shoelace summation (centered at vertex 0 for numerical stability at large coordinates); `circle_area = πr²`, `circle_circumference = 2πr`.
- **Slope**: `line_slope = dy / dx`; vertical lines (`|dx| <= epsLen(scale)`) are classified as `undefined`.
