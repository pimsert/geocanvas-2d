# Label Leader Lines

Leader lines (`style.labelLeaderMode`: `'off' | 'auto' | 'always'`) are **presentation-only** visual connectors linking a displayed label to its parent object's mathematical anchor.

## Guarantees
- **Non-Mathematical**: Leader lines are never stored as geometry objects, never enter `DependencyGraph`, and never participate in intersections, distances, or constraints.
- **Ray-AABB Edge Termination**: `resolveLeaderLineGeometry` clips the ray from the object anchor to the label center against the padded label bounding box (`+3 px` margin), ensuring leader lines terminate cleanly at the edge and never draw through mathematical fractions or text.
- **Automatic Threshold**: In `'auto'` mode, leader lines appear only when the Euclidean distance from anchor to label center is `>= 28 px`.
- **Styling**: Supports `solid`, `dashed`, and `dotted` styles, bounded width (`0.5–4 px`), opacity (`0.1–1.0`), and color mode (`inherit_object`, `inherit_label`, `custom`).
- **Full Export Fidelity**: Preserved identically on the live board, standalone SVG (`#layer-leaders`), High-DPI PNG, Hybrid & Vector PDF, and TikZ/XeLaTeX.
