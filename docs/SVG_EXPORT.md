# Standalone SVG Export (`src/export/svgExporter.ts`)

- Self-contained XML with `xmlns="http://www.w3.org/2000/svg"`, explicit physical `width`/`height` in `mm`, `viewBox`, `<clipPath>`, and `<marker>` arrowheads.
- Native vector primitives (`<circle>`, `<line>`, `<polygon>`, segmented `<path>` for discontinuous curves).
- Zero `<script>`, zero event handlers, zero external URLs, zero `<foreignObject>`, full XML escaping.
