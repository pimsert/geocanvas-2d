# Undo/Redo History Semantics & Subgraph Duplication

- **Transactional Command System** (`src/commands/commandSystem.ts`): Every meaningful user action (`CreateObjectsCommand`, `MovePointCommand`, `MoveConstrainedPointCommand`, `UpdateObjectCommand`, `BatchUpdateObjectsCommand`, `CascadeDeleteCommand`) is an atomic, reversible transaction.
- **Bounded Stack**: `MAX_HISTORY_ENTRIES = 100`.
- **Sequential History Navigation**: `navigateHistoryTo(step)` steps sequentially through `undo()`/`redo()`, guaranteeing no partially applied multi-object transaction.
- **Persistence Policy**: Undo/redo history is in-memory per session and resets cleanly when opening/creating a project; persistent documents and snapshots are stored in IndexedDB.
- **Subgraph Clone (`src/geometry/operations/cloneSubgraph.ts`)**: Generates fresh stable IDs and unique names, includes owned `polygon_vertex` children, remaps internal parent IDs while preserving external parents, and remaps dependent mathematical expressions token-by-token (`renameSymbolInExpression`) respecting bound parameter shadowing.
