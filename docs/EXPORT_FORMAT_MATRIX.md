# Export Format Compatibility Matrix

| Object Family | SVG (`svgExporter.ts`) | PNG (`pngExporter.ts`) | Vector PDF (`pdfExporter.ts`) | TikZ / XeLaTeX (`tikzExporter.ts`) |
| :--- | :--- | :--- | :--- | :--- |
| Points & Labels | Native `<circle>` + `<text>` | High-DPI anti-aliased | Native vector circle + ASCII text | Native `\coordinate`, `\fill`, `\node` |
| Lines / Rays / Segments / Vectors | Clipped `<line>` + arrow marker | High-DPI anti-aliased | Native vector lines + arrow | Native `\draw` + `->` |
| Circles & Incircle/Circumcircle | Native `<circle>` | High-DPI anti-aliased | Native vector `pdf.circle` | Native `\draw (cx,cy) circle (r);` |
| Polygons (Triangle, Poly, Regular) | Native `<polygon>` | High-DPI anti-aliased | Native vector `pdf.lines` | Native `\draw ... -- cycle;` |
| Transformed Objects | Concrete evaluated shape | High-DPI anti-aliased | Concrete vector shape | Native TikZ concrete shape |
| Functions & Parametric Curves | Discontinuity-segmented `<path>` | High-DPI anti-aliased | Segmented vector lines | Safe AST-to-PGFPlots or sampled plot |
| Conics (Parabola, Ellipse, Hyperbola) | Segmented `<path>` | High-DPI anti-aliased | Segmented vector lines | Evaluated TikZ `plot coordinates` |
| Academic Markers & Angle Arcs | Vector `<path>` | High-DPI anti-aliased | Vector lines | Native TikZ `\draw` |
| Thai & LaTeX Annotations | Escaped Unicode `<text>` | Rendered via browser fonts | ASCII text (use XeLaTeX for Thai/LaTeX PDF) | Escaped text + validated `$...$` + `fontspec` |
| Numeric Sliders / Expressions | Nonvisual (evaluates dependents) | Nonvisual | Nonvisual | Nonvisual |
| Undefined / Degenerate | Safely excluded | Safely excluded | Safely excluded | Safely excluded |
