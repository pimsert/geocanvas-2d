# Construction Protocol & Non-Destructive Playback (`src/components/ConstructionProtocolPanel.tsx`)

- **Authoritative Source**: Derived directly from `getDependencyGraph(doc).getTopologicalOrder()` so parents always precede children and the protocol survives save/reload (never relying on transient undo history).
- **Non-Destructive Playback**: First, Prev, Play/Pause, Next, Last, Step Slider, Speed (`0.5×`, `1×`, `2×`), and Exit Playback drive a transient `playbackVisibleIds` override in `uiStore` → `JSXGraphAdapter.setDisplayOverrides`.
- **Guarantees**: Zero mutations to `GeometryDocument`, zero undo stack entries, zero autosave triggers, full timer cleanup on unmount, and immediate visibility restoration on exit.
