# TikZ, PGFPlots & Thai XeLaTeX Export (`src/export/tikzExporter.ts`)

- Modes: `fragment`, `tikzpicture`, `standalone_xelatex`, `pgfplots`.
- Emits readable native TikZ commands (`\coordinate`, `\draw`, `circle`, `\fill`, `\node`, `>=stealth`) in mathematical coordinates with sanitized node IDs and configurable decimal precision.
- Uses an explicit allowlisted AST-to-PGFPlots translator (`astToPgfPlotsExpression`) — never injecting raw user strings into LaTeX!
- Compiled and verified locally with real `xelatex -no-shell-escape -interaction=nonstopmode` (`thaigeo_sample.pdf`, 1 page, `9,345 bytes`).
