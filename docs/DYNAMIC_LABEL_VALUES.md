# Dynamic Mathematical Label Values

All dynamic label values are formatted directly from the authoritative `EvaluatedObject` computed by the pure topological evaluator (`src/geometry/evaluation/evaluator.ts`) via `formatDynamicValueLatex` in `src/geometry/labels/labelEngine.ts`.

## Supported Modes (`style.labelValueDisplayMode`)
- `label_only`: Custom LaTeX/plain caption or object reference name.
- `value_only`: Live dynamically evaluated mathematical value.
- `label_and_value`: Custom caption (including LaTeX or Thai) + separator (`=` or `\approx`) + live value.
- `hidden`: Hides the label cleanly on board and in all exports.

## Object-Specific Value Capabilities
- **Points (including transformed & polar points)**: Cartesian `(x, y)` or Polar `(r, \theta)`.
- **Segments**: Euclidean length.
- **Infinite Lines**: Equation or finite slope (vertical line slope reports `\text{undefined}`, never `0`; finite length is never exposed).
- **Rays**: Origin and unit direction (finite total length is never exposed).
- **Vectors**: Components `\langle dx, dy \rangle` or magnitude.
- **Angles**: Degrees (`^\circ`) or Radians (`\text{rad}`).
- **Circles**: Radius, diameter, circumference, or area.
- **Triangles & Polygons**: Geometric area or perimeter.
- **General Conics**: Classification or canonical equation (unbounded conics never expose total area/length).
- **Functions & Curves**: Defining equation.
- **Sliders & Measurements**: Evaluated scalar value (`\approx` prefix preserved for numerical approximations; unavailable values always display `\text{undefined}`, never `0`).
