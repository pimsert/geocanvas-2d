# Transformation Interoperability (`A5.1C`)

## Root Cause of the Dilation Intersection Defect

Prior to Phase A5.1, `evaluator.ts` and `JSXGraphAdapter.ts` already evaluated and hit-tested `transformed_object` shapes (points, lines, segments, rays, vectors, circles, polygons), including nested transforms. However, `toolController.ts` and `commandRegistry.ts` checked raw `obj.kind` predicates (`isLinearKind`, `isCircleKind`, `isPointKind`, `isPolygonKind`) instead of resolving the effective geometric kind of a `transformed_object`. As a result, selecting or passing a dilated circle or transformed line into `Intersect`, `Tangent`, `Distance`, `Area`, `Slope`, `Perpendicular`, or `Parallel` failed validation.

## Resolution

1. **Recursive Effective-Kind Resolver (`src/geometry/model/document.ts`)**:
   Added `resolveEffectiveShapeKind(doc, obj)` along with `isEffectivePoint`, `isEffectiveLinear`, `isEffectiveCircle`, and `isEffectivePolygon`, recursively unwrapping arbitrary chains of `transformed_object` (with cycle protection) to determine the true underlying geometric capability.
2. **ToolController & CommandRegistry Integration**:
   Updated `intersect`, `point_on_object`, `perpendicular`, `parallel`, `projection`, `tangent`, `distance`, `area`, `slope`, `reflect_line`, `reflect_point`, `rotate`, and `dilate` in `toolController.ts`, and `reqPoint`, `reqLinear`, `reqCircle`, `Intersect`, `Area`, and `Perimeter` in `commandRegistry.ts` to use the effective capability helpers.
3. **Negative & Zero-Scale Dilation Semantics (`src/geometry/evaluation/evaluator.ts`)**:
   - Negative dilation ($k < 0$) reflects through the center and scales radius by $|k|$, preserving valid circle/line intersections.
   - Zero-scale dilation ($|k| < 10^{-12}$) on non-point objects is explicitly marked `status: 'degenerate', reason: 'zero_scale_dilation'`, propagating `undefined` cleanly to dependent intersections and recovering automatically when $k$ becomes nonzero.
