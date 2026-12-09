# GEOMETRY_MODEL.md — Geometry Document Schema, DAG & Numerical Tolerances

## 1. Design Principles
1. **Serializable Single Source of Truth**: Every object in a project is represented as a plain JSON-serializable `GeoObjectDefinition`.
2. **Stable Immutable IDs**: Every object receives a stable ID (e.g., `obj_<nanoid>` or deterministic UUID) that never changes when the user renames the display label (e.g., renaming `A` to `P_1`).
3. **Construction-First Representation**: Derived objects store **how** they are constructed (e.g., `kind: "circumcircle"`, `parents: [idA, idB, idC]`), never baked coordinates. Only free/input parameters (`FreePoint`, `Slider`, `CircleByRadius.radiusExpr`) store user-editable values.

---

## 2. Core Document Schema (v1)

```ts
export interface GeometryDocument {
  schemaVersion: 1;
  id: string;
  metadata: {
    title: string;
    author?: string;
    locale: 'th' | 'en';
    createdAt: string;   // ISO 8601
    updatedAt: string;   // ISO 8601
  };
  viewport: {
    boundingBox: [number, number, number, number]; // [xmin, ymax, xmax, ymin]
    showAxes: boolean;
    showGrid: boolean;
    snapToGrid: boolean;
    gridStep: number;
  };
  objects: Record<ObjectId, GeoObjectDefinition>;
  constructionOrder: ObjectId[]; // Explicit creation / protocol order
}
```

### Base Object Definition
```ts
export interface GeoObjectBase {
  id: ObjectId;
  name: string;           // Display label, e.g., "A", "l_1", "c_1"
  kind: GeoObjectKind;
  parents: ObjectId[];    // Direct parent IDs in DAG
  visible: boolean;
  auxiliary: boolean;     // Can be hidden in Presentation / Academic mode
  locked: boolean;
  style: {
    strokeColor: string;
    strokeWidth: number;
    dash: 0 | 1 | 2 | 3;  // Solid, dotted, dashed, dash-dot
    fillColor?: string;
    fillOpacity?: number;
    pointSize?: number;
    labelVisible: boolean;
    labelFormat?: 'name' | 'value' | 'name_value' | 'latex';
  };
}
```

### Discriminated Union of Constructions (Phases 1–4)
- **Free & Constrained Primitives**:
  - `free_point`: `{ x: number; y: number }`
  - `point_on_object`: `{ targetId: ObjectId; parameter: number }`
  - `slider`: `{ value: number; min: number; max: number; step: number }`
- **Linear & Circular Primitives**:
  - `line_two_points`: `{ p1: ObjectId; p2: ObjectId }`
  - `segment`: `{ p1: ObjectId; p2: ObjectId }`
  - `ray`: `{ origin: ObjectId; through: ObjectId }`
  - `vector`: `{ from: ObjectId; to: ObjectId }`
  - `circle_center_point`: `{ center: ObjectId; through: ObjectId }`
  - `circle_center_radius`: `{ center: ObjectId; radiusExpr: string }`
  - `circle_three_points`: `{ p1: ObjectId; p2: ObjectId; p3: ObjectId }`
  - `polygon` / `regular_polygon`: `{ vertices: ObjectId[]; sides?: number }`
- **Dynamic Constructions (Phase 3)**:
  - `intersection`: `{ obj1: ObjectId; obj2: ObjectId; branchIndex: 0 | 1 }`
  - `midpoint`: `{ p1: ObjectId; p2: ObjectId }` or `{ segment: ObjectId }`
  - `perpendicular_line`: `{ line: ObjectId; through: ObjectId }`
  - `parallel_line`: `{ line: ObjectId; through: ObjectId }`
  - `perpendicular_bisector`: `{ p1: ObjectId; p2: ObjectId }`
  - `angle_bisector`: `{ p1: ObjectId; vertex: ObjectId; p2: ObjectId }`
  - `tangent_lines`: `{ circle: ObjectId; through: ObjectId; branchIndex: 0 | 1 }`
  - `projection`: `{ point: ObjectId; line: ObjectId }`
  - `triangle_center`: `{ a: ObjectId; b: ObjectId; c: ObjectId; centerType: 'centroid' | 'circumcenter' | 'incenter' | 'orthocenter' }`
  - `circumcircle` / `incircle`: `{ a: ObjectId; b: ObjectId; c: ObjectId }`
- **Measurements, Transformations & Functions (Phase 4)**:
  - `angle`: `{ p1: ObjectId; vertex: ObjectId; p2: ObjectId; unit: 'deg' | 'rad' }`
  - `transform`: `{ source: ObjectId; op: 'translate' | 'reflect_line' | 'reflect_point' | 'rotate' | 'dilate'; params: ... }`
  - `function_plot`: `{ expression: string; domain?: [number, number] }`

---

## 3. Directed Acyclic Graph (DAG) Dependency Model
- **Edges**: Directed from `parent -> child`. Every `GeoObjectDefinition.parents` list is the canonical source of edges.
- **Cycle Prevention**: Before adding or modifying an object, run DFS/BFS from the proposed child to verify none of its ancestors are reachable as descendants. Reject cycles with a localized error.
- **Topological Evaluation Order**: When loading a `.thaigeo` file or rebuilding the JSXGraph board, sort `objects` topologically using Kahn's algorithm so parents are always instantiated before children.
- **Cascade Deletion**: Deleting an object `X` computes the transitive closure of descendants `desc(X)` and removes `{X} ∪ desc(X)` inside a single undoable transaction (recording all removed definitions so Undo restores the entire subgraph intact).

---

## 4. Runtime Evaluation State & Degeneracy Policy
Separate from `GeometryDocument`, the adapter maintains a transient `EvaluatedObjectState`:

```ts
export type EvaluationStatus = 'defined' | 'undefined' | 'degenerate';

export interface EvaluatedObjectState {
  id: ObjectId;
  status: EvaluationStatus;
  reason?: 'collinear_points' | 'parallel_lines' | 'no_intersection' | 'zero_radius' | 'parent_undefined';
  coords?: [number, number];
  length?: number;
  radius?: number;
  area?: number;
  perimeter?: number;
  angleRad?: number;
  lineStdForm?: [number, number, number]; // c + a*x + b*y = 0
}
```

### Handling Degeneracies Safely
- **Propagation**: If any parent has `status !== 'defined'`, all children automatically transition to `status: 'undefined'` (`reason: 'parent_undefined'`) and are hidden cleanly without crashing.
- **Automatic Recovery**: Because construction definitions remain intact in `GeometryDocument`, moving parent points back into a valid configuration immediately restores `status: 'defined'` and re-renders the children.
- **Intersection Branch Stability**: For line-circle and circle-circle intersections (`branchIndex: 0 | 1`), JSXGraph's continuous intersection tracking (`otherintersection` / indexed intersection) is used and validated so branches do not unexpectedly swap during smooth dragging.

---

## 5. Numerical Tolerance Strategy

| Quantity / Test | Default Tolerance | Rationale |
| --- | --- | --- |
| General IEEE-754 coordinate equality | `EPS_COORD = 1e-9` | Safe margin above float64 machine epsilon (`2.22e-16`) after algebraic ops |
| Collinearity / Parallelism determinant | `EPS_DET = 1e-8` | Scaled relative to segment lengths (`|u × v| <= EPS_DET * |u| * |v|`) |
| Orthogonality dot product | `EPS_ORTHO = 1e-8` | Normalized (`|u · v| <= EPS_ORTHO * |u| * |v|`) |
| Near-zero radius / coincident points | `EPS_DIST = 1e-7` | Prevents division by zero in circumcenter / tangent denominators |
| UI display rounding | 2 decimals (coords/lengths), 1 decimal (angles) | Clean classroom readability while keeping full float64 precision internally |
| Mathematical test suite assertions | `1e-6` to `1e-9` (documented per invariant) | Accounts for multi-step derived constructions (e.g., Nine-Point Circle) |
