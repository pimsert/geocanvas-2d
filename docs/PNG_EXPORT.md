# High-Resolution PNG Export (`src/export/pngExporter.ts`)

- Supports `150`, `300`, `600`, and `1200` DPI with exact pixel formula `round(mm * DPI / 25.4)`, transparent or solid background, and `await document.fonts.ready`.
- Injects a real CRC32-verified **PNG `pHYs` chunk** (`pixelsPerMeter = round(DPI / 0.0254)`) directly into the binary PNG output (`injectPngPhysChunk`), independently verified via `readPngMetadata`.
- Enforces safety limits (`MAX_PNG_DIMENSION = 10,000px`, `MAX_PNG_PIXELS = 40,000,000`) to prevent browser OOM crashes.
