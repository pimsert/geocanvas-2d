# FEATURE_TEST_MATRIX.md — Feature-to-Test Traceability Matrix (Phases 1–3)

| Feature / Tool | Schema Kind | Unit Tests | Math Invariant Tests | Real Browser E2E | Dragging | Degeneracy & Recovery | Undo/Redo |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Select & Move | `free_point`, `point_on_object` | `documentAndStores.test.ts` | `tolerances.test.ts` | `phase1.spec.ts`, `phase2.spec.ts` | Yes (1 tx) | Yes | Yes |
| Free Point | `free_point` | `documentAndStores.test.ts` | `tolerances.test.ts` | `phase1.spec.ts` | Yes | Yes | Yes |
| Point on Object | `point_on_object` | `phase2GraphAndTools.test.ts` | `phase2Invariants.test.ts` (C1) | `phase2.spec.ts` | Yes | Yes | Yes |
| Line / Segment / Ray / Vector | `*_two_points` | `phase2GraphAndTools.test.ts` | `phase2Invariants.test.ts` (C2) | `phase2.spec.ts` | Yes | Yes | Yes |
| Circle (2-pt, Radius, 3-pt) | `circle_*` | `phase2Hardening.test.ts` | `phase2Invariants.test.ts` (C3, C6) | `phase2.spec.ts` | Yes | Yes | Yes |
| Triangle & Polygon | `triangle`, `polygon` | `phase2GraphAndTools.test.ts` | `phase2Invariants.test.ts` | `phase2.spec.ts` | Yes | Yes | Yes |
| Regular Polygon + Generated Vertices | `regular_polygon`, `polygon_vertex` | `phase3Constructions.test.ts` | `phase2Invariants.test.ts` (C4) | `phase2.spec.ts`, `phase3.spec.ts` | Yes | Yes | Yes |
| Text Annotation | `text_annotation` | `phase2GraphAndTools.test.ts` | — | `phase2.spec.ts` | Yes (anchor) | Yes | Yes |
| Intersections (Line-Line, Line-Circle, Circle-Circle) | `intersection_point` | `phase3Constructions.test.ts` | `phase3Theorems.test.ts` (E4) | `phase3.spec.ts` | Yes | Yes | Yes |
| Midpoint (2 pts / Segment) | `midpoint_*` | `phase3Constructions.test.ts` | `phase3Theorems.test.ts` (E2, E3) | `phase3.spec.ts` | Yes | Yes (coincident valid) | Yes |
| Perpendicular & Parallel Lines | `perpendicular_line`, `parallel_line` | `phase3Constructions.test.ts` | `phase3Theorems.test.ts` (E3, E4) | `phase3.spec.ts` | Yes | Yes | Yes |
| Perpendicular Bisector | `perpendicular_bisector` | `phase3Constructions.test.ts` | `phase3Theorems.test.ts` (E3) | `phase3.spec.ts` | Yes | Yes | Yes |
| Internal & External Angle Bisectors | `angle_bisector` | `phase3Constructions.test.ts` | `phase3Theorems.test.ts` (E3) | `phase3.spec.ts` | Yes | Yes | Yes |
| Orthogonal Projection | `orthogonal_projection` | `phase3Constructions.test.ts` | `phase3Theorems.test.ts` (E2) | `phase3.spec.ts` | Yes | Yes | Yes |
| Circle Tangents & Tangent Points | `tangent_line`, `tangent_point` | `phase3Constructions.test.ts` | `phase3Theorems.test.ts` (E3, E4) | `phase3.spec.ts` | Yes | Yes (ext/on/in) | Yes |
| Triangle Centers (G, O, I, H) | `triangle_center` | `phase3Constructions.test.ts` | `phase3Theorems.test.ts` (E1–E5) | `phase3.spec.ts` | Yes | Yes | Yes |
| Circumcircle & Incircle | `circle_three_points`, `incircle` | `phase3Constructions.test.ts` | `phase3Theorems.test.ts` (E1–E5) | `phase3.spec.ts` | Yes | Yes | Yes |
| Board Lifecycle / Theme / i18n / Responsive | App Shell | `boardLifecycle.test.tsx` | — | `phase1.spec.ts`, `phase3.spec.ts` | — | — | — |
