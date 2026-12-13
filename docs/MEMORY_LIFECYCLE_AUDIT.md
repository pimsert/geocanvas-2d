# Memory & Lifecycle Audit (Subphase 7F)

## Audited Lifecycles
1. **JSXGraph Board Lifecycle (`src/geometry/engine/JSXGraphAdapter.ts`)**:
   - Verified under React 19 `StrictMode` (`tests/unit/boardLifecycle.test.tsx`): single SVG board mounted, zero duplicate boards, full `JXG.JSXGraph.freeBoard` + ResizeObserver/pointer listener cleanup on unmount.
2. **Dependency Graph WeakMap Cache (`src/geometry/dependencies/dependencyGraph.ts`)**:
   - Keyed by immutable `GeometryDocument` reference (`WeakMap<GeometryDocument, DependencyGraph>`); automatically garbage-collected when older document revisions leave undo/redo history.
   - Verified under 50 consecutive evaluation/graph cycles (`37.83 ms` total, linear scaling).
3. **In-Flight Async Persistence (`src/stores/projectStore.ts`)**:
   - Guarded against project-switch races (`if (get().projectId !== targetProjectId)`) and stale revision overwrites (`dbRevision` optimistic concurrency).
   - Autosave timers (`600 ms` draft, `1,800 ms` save) cleared cleanly in React `useEffect` cleanup.
4. **Blob URL & Animation Cleanup**:
   - `exportSceneToPng` and `ExportFigureModal.triggerDownload` revoke every `URL.createObjectURL` in `finally` / immediately after click.
   - Slider animation loops and Construction Protocol playback timers cancel cleanly on stop/unmount.
