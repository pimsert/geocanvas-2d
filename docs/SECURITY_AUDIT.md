# Security Audit Report (Subphase 7D)

## 1. Dependency Vulnerability Audit
- Command: `npm audit --json`
- Result: **0 vulnerabilities** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0` across 281 total dependencies, 16 production dependencies).

## 2. Input & Execution Hardening
- **Zero `eval` / `new Function` in application code**: Expression evaluation uses the custom recursive-descent tokenizer/AST (`src/mathematics/expressionEngine.ts`) with strict depth/node/length bounds.
- **JSXGraph JessieCode Unreachable**: Vite reports a build warning at `node_modules/jsxgraph/src/parser/jessiecode.js:674`; ThaiGeo Studio never instantiates or passes user input to `JXG.JessieCode`.
- **LaTeX Command & Environment Allowlist (`src/mathematics/latexSafety.ts`)**:
  - Enforces both `FORBIDDEN_LATEX_COMMANDS` denylist and `ALLOWED_LATEX_COMMANDS` / `ALLOWED_LATEX_ENVIRONMENTS` allowlists.
  - KaTeX runs with `trust: false`, `maxExpand: 32`, `maxSize: 20`, `throwOnError: true`.
  - `MAX_LATEX_INPUT_LENGTH = 500`, `MAX_DYNAMIC_PLACEHOLDERS = 8`.
  - Single-pass `escapePlainTextForLatex` prevents brace-escaping corruption in TikZ export.
- **Untrusted `.thaigeo` Import Gate (`src/persistence/projectFileFormat.ts`)**:
  - Enforces 5 MB file limit, 2,000 object cap, prototype-pollution key rejection (`__proto__`, `constructor`, `prototype`), Zod v4 schema validation, DAG cycle rejection, AST parsing of all expression fields, AND Subphase 7A validation of every `text_annotation` LaTeX and `{{expr}}` placeholder.
- **SVG & TikZ Export Safety**:
  - Standalone SVG XML-escapes all object names/labels (`<script>` → `&lt;script&gt;`), emits zero `<script>`, zero `onload`/`onclick`, zero `foreignObject`.
  - XeLaTeX compilation verified with `-no-shell-escape`.

## 3. HTTP Security Headers (`vercel.json`)
- Configured: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- **CSP Compatibility Note**: `script-src 'self'` is compatible (no `'unsafe-eval'` required because JessieCode is unused); `style-src 'self' 'unsafe-inline'` is required by JSXGraph inline SVG/DOM positioning and Tailwind/KaTeX styling. Full strict CSP header rollout should be tested on a dedicated preview before enforcing in production.


## Phase A6 Security & Dependency Audit (`v1.1.0-rc.1`)
- `npm audit`: **0 vulnerabilities**
- `npm audit --omit=dev`: **0 vulnerabilities**
- **New npm dependencies added in v1.1.0**: **0**
- **Parser & LaTeX Security**: Zero `eval`/`Function` in project source; bounded recursive-descent AST limits; KaTeX `trust: false` allowlist; untrusted `.thaigeo` import validation for schema `v1–v10` (future `v99` rejected).
- **License & Privacy**: No open-source license added; repository visibility unchanged; `THIRD_PARTY_NOTICES.md` preserved; zero proprietary fonts redistributed; private `quadric-surfaces-3d` source code never copied.


## Phase A6 Security & Privacy Audit (`v1.3.0-rc.1`)
- **`npm audit` (all 289 deps) & `npm audit --omit=dev` (24 prod deps)**: **0 vulnerabilities** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0`).
- **GeoGebra `.ggb` Archive & XML Hardening (`src/persistence/geogebra/archive.ts`, `importer.ts`)**:
  - Enforces 10 MB `.ggb` limit, 4 MB XML limit, 256 entry cap, CRC32 verification, and bounded 1,024-byte chunk streaming `Inflate` against ZIP bombs.
  - Extracts ONLY root `geogebra.xml`; embedded JavaScript, GGBScript, macros, and thumbnails are never extracted or executed.
- **Untrusted `.thaigeodeck` Thumbnail Sanitization (`src/persistence/lessonDeckFormat.ts`)**:
  - `parseLessonDeckFile` discards any untrusted `thumbnailSvg` field from imported `.thaigeodeck` files and always regenerates safe XML-escaped SVG thumbnails locally (verified by automated XSS regression test in `phaseA6ReleaseAuditV13.test.ts`).
- **Repository Privacy & Artifact Hygiene**:
  - Verified `git ls-files` contains zero `.ggb`, `.thaigeo`, `.thaigeodeck`, `.env`, credential, or token files; `/local-fixtures/` remains Git-ignored.
- **Severity Summary**: **0 Critical, 0 High, 0 Medium, 0 Low** release-blocking security findings.
