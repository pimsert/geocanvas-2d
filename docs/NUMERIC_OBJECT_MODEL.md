# Unified Numeric Object Model & Sliders (Schema v4)

`GeometryDocument` schemaVersion `4` unifies geometry, algebra, numeric sliders, measurements, and functions in a **single DAG**:

- **`numeric_slider`**: Stores `{ value, min, max, step, animate, speed, animationMode: 'oscillate' | 'repeat' }`.
  - **Dragging Transaction**: During slider scrubbing, transient values write exclusively to `runtimeStore.transientOverrides` (`JSXGraphAdapter.syncTransientOverrides`), producing zero history spam. On `pointerup`/`blur`, `documentStore.commitSliderValue` records exactly **one** undoable `UpdateObjectCommand`.
  - **Animation Loop**: Managed by a single bounded `requestAnimationFrame` loop in `ObjectExplorer.tsx` that cleanly cancels on pause or unmount and commits the final value on pause.
- **`numeric_expression`**: Stores a safe expression string (`expression`) with explicit `parents` extracted from AST symbol references.
- **`point_expression`**: Evaluates `(xExpr, yExpr)` using document variables and user functions (e.g., `Point(2, f(2))`).
- **Deterministic Migrations**: `parseDocument` deterministically migrates `schemaVersion` 1, 2, and 3 documents into v4 without data loss.
