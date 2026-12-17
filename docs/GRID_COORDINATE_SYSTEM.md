# Square Cartesian Grid & Coordinate System (`A5.1E`)

## Root Cause of Rectangular Grid Cells

Even with JSXGraph `keepaspectratio: true` (`board.unitX === board.unitY`), JSXGraph's default automatic tick insertion (`insertTicks: true`) computes X-axis and Y-axis tick spacing independently. On wide desktop viewports or after collapsing sidebars, X and Y axes chose different tick distances (e.g., X step = 2, Y step = 1), rendering visually rectangular grid cells.

## Shared Square Grid Policy (`src/geometry/validation/gridMetrics.ts`)

1. **Single Shared Step (`computeSharedSquareGridStep`)**:
   Computes one unified world step $s \in \{1, 2, 5\} \times 10^k$ targeting ~64 px per cell based on the board's equal pixels-per-unit scale.
2. **Synchronized Axes & Grid (`JSXGraphAdapter.syncSquareGrid`)**:
   Applies `insertTicks: false, ticksDistance: s, minorTicks: 0` identically to BOTH `defaultAxes.x.defaultTicks` and `defaultAxes.y.defaultTicks`, and `majorStep: [s, s]` to `board.grids`.
   Because `board.unitX === board.unitY` and `gridStepX === gridStepY === s`:
   $$\text{gridCellWidthPx} = s \cdot \text{unitX} = s \cdot \text{unitY} = \text{gridCellHeightPx}.$$
3. **Lifecycle Coverage**:
   `syncSquareGrid()` runs on initial mount, zoom in/out, pan, viewport reset, window resize, and sidebar collapse/expand, and publishes `data-grid-step-x`, `data-grid-step-y`, `data-unit-x`, `data-unit-y`, `data-grid-cell-width-px`, and `data-grid-cell-height-px` on the board container for automated verification.
4. **Academic Export Parity**:
   `svgExporter.ts`, `pdfExporter.ts`, and `tikzExporter.ts` all use `computeSharedSquareGridStep` so exported SVG, PDF, and TikZ (`grid[step=...]`) figures render strictly square Cartesian grids.
