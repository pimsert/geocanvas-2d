# Mathematical Typography & Safe KaTeX Rendering (`src/mathematics/latexSafety.ts`)

- **Library**: `katex@0.19.1` (MIT) with locally bundled KaTeX fonts (`katex/dist/katex.min.css`).
- **Explicit Content Types**: `text_annotation.contentType`: `'plain' | 'latex' | 'mixed'` (never guessing arbitrarily).
- **Dynamic Labels**: `{{expr}}` segments evaluate safely through the Phase 4 AST interpreter (`resolveDynamicLabelText`) with configurable decimal precision (0–6 digits).
- **Security Restrictions**: `trust: false`, `maxExpand: 32`, `maxSize: 20`, `MAX_LATEX_INPUT_LENGTH = 500`, strict denylist blocking `\input`, `\include`, `\write18`, `\def`, `\catcode`, `\usepackage`, `\href`, `\url`, `\html*`, `\includegraphics`, `\directlua`, and raw HTML tags.
