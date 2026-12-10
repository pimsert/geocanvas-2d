# GEOMETRY_MODEL.md — Geometry Document Schema, Dynamic Identity & Scale-Aware Tolerance Policy

## 1. Separation of State Layers (Persistent vs. Transient vs. Derived)
ThaiGeo Studio strictly separates three distinct kinds of state:

| Layer | Store / Owner | Serializable? | Contents |
| --- | --- | --- | --- |
| **Persistent Document State** | `documentStore` (`GeometryDocument`) | **Yes (JSON + Zod)** | Stable object IDs, construction definitions, parent IDs, free-point/slider input parameters, style, visibility, lock, metadata, viewport settings. Single Source of Truth. |
| **Transient Runtime State** | `runtimeStore` (`RuntimeSnapshot`) | **No (Ephemeral)** | Live in-flight drag coordinates prior to pointer release, evaluation status (`defined` / `undefined` / `degenerate`), degeneracy reason, current viewport zoom scale, hover/pointer coordinates. |
| **Derived Mathematical Values** | Computed by Engine / Pure Math Helpers | **No (Recomputed)** | Evaluated coordinates of dependent points, segment lengths, circle radii, areas, perimeters, angles, line standard forms `[c, a, b]`. Never persisted as canonical inputs. |

> **Rule**: JSXGraph runtime objects live exclusively inside `JSXGraphAdapter` and are never stored in `documentStore`, Undo/Redo history, or `.thaigeo` files.

---

## 2. Versioned Document Schema (`schemaVersion: 2`, with deterministic `v1 -> v2` migration)

Phase 2 upgrades `GeometryDocument` to `schemaVersion: 2` (with deterministic `migrateV1ToV2()` in `src/geometry/model/document.ts`) and implements all 13 discriminated union construction types (`free_point`, `point_on_object`, `line_two_points`, `segment_two_points`, `ray_two_points`, `vector_two_points`, `circle_center_point`, `circle_center_radius`, `circle_three_points`, `triangle`, `polygon`, `regular_polygon`, `text_annotation`).

- **Dependency Graph**: Derived directly from `GeometryDocument.objects[*].parents` via `DependencyGraph` (`src/geometry/dependencies/dependencyGraph.ts`) cached per immutable document reference in a `WeakMap` (single source of truth).
- **Regular Polygon Ownership**: `regular_polygon` stores only `(p1, p2, sides: 3..24, orientation: 'ccw' | 'cw')`; vertices `V_2..V_{n-1}` are deterministically derived in `evaluateDocument()` and owned by the polygon (no orphaned free points).
- **Screen-Space Hit Priority**: `1. Points > 2. Text > 3. Linear & Circles > 4. Polygons (boundary then interior)`.

```ts
export type ObjectId = string; // Immutable stable ID, e.g. "pt_01..."

export interface GeometryDocument {
  schemaVersion: 1;
  id: string;
  metadata: {
    title: string;
    author?: string;
    locale: 'th' | 'en';
    createdAt: string; // ISO 8601
    updatedAt: string; // ISO 8601
  };
  viewport: {
    boundingBox: [number, number, number, number]; // [xmin, ymax, xmax, ymin]
    showAxes: boolean;
    showGrid: boolean;
    snapToGrid: boolean;
    gridStep: number;
  };
  objects: Record<ObjectId, GeoObjectDefinition>;
  constructionOrder: ObjectId[];
}
```

### Base Object Definition
```ts
export interface GeoObjectBase {
  id: ObjectId;
  name: string;        // Mutable display label (e.g., "A", "P_1")
  kind: GeoObjectKind;
  parents: ObjectId[]; // Explicit direct parent references in DAG
  visible: boolean;
  auxiliary: boolean;
  locked: boolean;
  style: {
    strokeColor: string;
    strokeWidth: number;
    dash: 0 | 1 | 2 | 3;
    fillColor?: string;
    fillOpacity?: number;
    pointSize?: number;
    labelVisible: boolean;
    labelFormat?: 'name' | 'value' | 'name_value' | 'latex';
  };
}
```

Phase 1 implements `free_point` (`{ kind: 'free_point', x: number, y: number, parents: [] }`). Phases 2–4 extend the discriminated union with lines, segments, rays, vectors, circles, polygons, intersections, midpoints, perpendiculars, parallels, triangle centers, angles, transformations, sliders, and functions.

---

## 3. Dynamic Object Identity & Dependency Graph (DAG)
1. **Stable Object IDs**: Generated once on creation and never mutated when the user renames an object's label.
2. **Stable Construction Definitions**: Every derived object records its exact construction type and ordered `parents: ObjectId[]`.
3. **Cycle Prevention**: Before mutating parent references or adding a derived node, DFS/BFS checks that the child is not an ancestor of any of its parents; cycles are rejected cleanly.
4. **Topological Evaluation**: Kahn's algorithm orders nodes so every parent is instantiated and evaluated before its children during load, rebuild, or undo/redo restoration.
5. **Undefined-State Propagation**: If any parent evaluates to `undefined` or `degenerate`, all direct and transitive descendants automatically transition to `status: 'undefined'` (`reason: 'parent_undefined'`) and hide cleanly without throwing exceptions.
6. **Recovery After Degeneracy**: Because construction definitions remain intact in `GeometryDocument`, moving parent points back into a valid configuration restores `status: 'defined'` and re-renders children automatically.
7. **Deterministic Intersection Branch Selection & Continuity Limitations**:
   - Intersections of line-circle and circle-circle store a deterministic `branchIndex: 0 | 1` referencing the ordered roots of the quadratic intersection equation (e.g., sorted by parameter along the directed line, or signed cross-product side relative to the center-to-center vector `C1 -> C2`).
   - **Documented Limitation**: `branchIndex` alone does **not** guarantee continuous geometric identity across all drag paths (specifically when dragged through tangency, when a defining line flips orientation, or near double roots). ThaiGeo Studio documents this limitation explicitly rather than claiming full algebraic continuation; Phase 3 will pair deterministic branch ordering with documented continuity tests and user-visible branch selection.

---

## 4. Scale-Aware Numerical Tolerance Policy
A single fixed `EPS_DET = 1e-8` fails across extreme coordinate scales (e.g., `1e-5` micro-constructions vs. `1e6` macro-constructions). ThaiGeo Studio uses a **layered, scale-aware tolerance policy** in IEEE-754 double precision (`float64`).

> **Scope Honesty**: ThaiGeo Studio v1.0 uses IEEE-754 `float64` with scale-aware predicates. It does **not** claim exact arbitrary-precision arithmetic or Shewchuk-style adaptive exact geometric predicates.

### 4.1 Tolerance Categories

| Category | Symbol | Formula / Default | Purpose |
| --- | --- | --- | --- |
| **Absolute tolerance** | `EPS_ABS` | `1e-12` | Guard against sub-noise values near exact zero (`|v| <= EPS_ABS`) |
| **Relative tolerance** | `EPS_REL` | `1e-9` | Scale-aware comparison: `|a - b| <= Math.max(EPS_ABS, EPS_REL * Math.max(|a|, |b|, 1))` |
| **Length tolerance** | `EPS_LEN(L)` | `Math.max(EPS_ABS, 1e-9 * Math.max(L, 1))` | Coincident points, zero-length vectors, zero-radius circles relative to characteristic length `L` |
| **Angular tolerance** | `EPS_ANG` | `1e-8` rad (`≈ 5.7e-7°`) | Parallelism (`|sin θ| <= EPS_ANG`), orthogonality (`|cos θ| <= EPS_ANG`), collinearity via normalized sine |
| **Degeneracy tolerance** | `EPS_DEG(L)` | `Math.max(1e-12, 1e-7 * L * L)` for area; `EPS_ANG` for normalized `|u × v| / (|u||v|)` | Classifying collinear triangles, parallel lines, tangent/coincident circles |
| **Screen-space hit-testing** | `HIT_PX` | `10 px` (desktop pointer), `18 px` (touch) | Converted to world units dynamically via `HIT_PX / pixelsPerUnit` so hit precision stays consistent at any zoom level |

### 4.2 Explicit Zero-Length Vector Handling
Before computing any normalized dot product (`cos θ = (u · v) / (|u||v|)`) or normalized cross product (`sin θ = (u × v) / (|u||v|)`):
1. Compute `|u|` and `|v|` using `Math.hypot`.
2. If `|u| <= EPS_LEN(scale)` or `|v| <= EPS_LEN(scale)`, **never divide by zero**; immediately classify the predicate as `degenerate` (`reason: 'zero_length_vector'`).

### 4.3 Expected Behavior for Degenerate & Extreme Configurations

| Configuration | Detection Criterion (Scale-Aware) | Expected Behavior |
| --- | --- | --- |
| **Coincident points (`A = B`)** | `dist(A, B) <= EPS_LEN(scale)` | Reject self-parenting at tool creation; if dragged to coincidence, dependent lines/rays/circles transition to `degenerate` (`reason: 'coincident_points'`). |
| **Collinear / near-collinear points** | `|AB| <= EPS_LEN` or `|AC| <= EPS_LEN` or `|AB × AC| / (|AB||AC|) <= EPS_ANG` | Circumcenter, circumcircle, orthocenter, and 3-point circle transition to `degenerate` (`reason: 'collinear_points'`); centroid `G = (A+B+C)/3` remains `defined`. |
| **Parallel / near-parallel lines** | `|d1 × d2| / (|d1||d2|) <= EPS_ANG` | Line-line intersection transitions to `undefined` (`reason: 'parallel_lines'`); no `Infinity`/`NaN` coordinates emitted. |
| **Tangent circles** | `||C1C2| - (r1 + r2)| <= EPS_LEN(r1 + r2)` or `||C1C2| - |r1 - r2|| <= EPS_LEN(r1 + r2)` | Single point of tangency returned; `branchIndex 0` and `1` coincide without `NaN` from negative discriminant (`Math.max(0, disc)`). |
| **Disjoint circles** | `|C1C2| > r1 + r2 + EPS_LEN` or `|C1C2| < |r1 - r2| - EPS_LEN` | Intersection objects transition to `undefined` (`reason: 'no_intersection'`) and recover when dragged back. |
| **Coincident circles** | `dist(C1, C2) <= EPS_LEN(r1)` and `|r1 - r2| <= EPS_LEN(r1)` | Circle-circle intersection transitions to `degenerate` (`reason: 'coincident_circles'`). |
| **Zero-radius circle** | `r <= EPS_LEN(scale)` | Circle renders as degenerate point or marks tangent/intersection dependents `degenerate` (`reason: 'zero_radius'`). |
| **Extremely small (`1e-5`) or large (`1e6`) scales** | Relative & normalized predicates (`EPS_LEN(L)`, `EPS_ANG`) | Normalized `sin θ` / `cos θ` and relative length tolerances avoid false degeneracy at `1e-5` and false coincidence at `1e6`. |
