# Academic Geometry Markers (`src/geometry/model/document.ts`, `evaluator.ts`)

Four persistent, dependency-tracked academic marker kinds (total **41 object kinds**, **46 active tools**):
1. **`right_angle_marker`**: 3 points (`p1`, `vertex`, `p2`). Computes exact corner square geometry AND independently checks `|dot(u1, u2)| <= 1e-4` (`verifiedPerpendicular`), explicitly distinguishing user-asserted markers from numerically verified perpendicularity.
2. **`equal_length_marker`**: Attached to a segment/linear object (`tickCount: 1 | 2 | 3`), centered at the midpoint perpendicular to the segment.
3. **`equal_angle_marker`**: 3 points (`arcCount: 1 | 2 | 3`), concentric arcs with clean orientation.
4. **`parallel_marker`**: Attached to a linear object (`chevronCount: 1 | 2`), direction-aligned chevrons.

All markers update dynamically when parents move, hide safely when parents become undefined, never delete their parent when deleted, and survive Save/Reload/`.thaigeo`/Undo/Redo/Clone.
