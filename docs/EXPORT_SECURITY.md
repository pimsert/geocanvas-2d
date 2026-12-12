# Export & Mathematical Annotation Security

1. **KaTeX Strict Mode**: `trust: false`, `maxExpand: 32`, `maxSize: 20`, `MAX_LATEX_INPUT_LENGTH = 500`, blocking `\input`, `\write18`, `\def`, `\catcode`, `\usepackage`, `\href`, `\url`, `\html*`, `\includegraphics`, `\directlua`, and raw HTML.
2. **SVG/XML Safety**: Every attribute and text node is XML-escaped; zero `<script>`, zero `on*` handlers, zero external URLs.
3. **PNG Memory Guard**: Rejects requests exceeding `10,000px` per side or `40M` total pixels before canvas allocation.
4. **LaTeX/TikZ Escaping**: Plain-text annotations escape all 10 LaTeX special characters; PGFPlots uses allowlisted AST translation; XeLaTeX tests always run with `-no-shell-escape`.
