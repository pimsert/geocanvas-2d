# ENGINE_DECISIONS.md — Technology Stack, Compatibility Audit & Mathematical Risks

## 1. Geometry Engine Selection: JSXGraph
Use **JSXGraph** (`jsxgraph@1.14.4`, dual-licensed `MIT OR LGPL-3.0-or-later`; we elect **MIT**) wrapped behind an isolated `GeometryEngine` interface and `JSXGraphAdapter`.

### Alternatives Considered
| Option | Pros | Cons | Verdict |
| --- | --- | --- | --- |
| **JSXGraph (Selected)** | Purpose-built 2D dynamic geometry engine; SVG/Canvas rendering; touch support; permissive MIT license. | Imperative API requires a strict React lifecycle adapter. | **Selected** |
| **Custom Engine + Konva/SVG** | Full algorithmic control. | High effort & bug risk duplicating proven Euclidean/conic/hit-testing algorithms. | Rejected |
| **Forking / Embedding GeoGebra** | Feature-rich out of the box. | Non-Commercial / GPL / EUPL licensing restrictions on binaries, assets, and translations; violates independent-app objective. | Rejected |
| **Desmos API** | Polished graphing UX. | Proprietary commercial API; cannot be self-hosted freely. | Rejected |

---

## 2. Mutually Compatible Dependency Set (Phase 1 Baseline — Verified via npm Registry)

All packages below were audited directly against `npm view <pkg> version engines peerDependencies` with **zero peer dependency conflicts** (no `--force` or `--legacy-peer-deps` required).

- **Target Node.js Runtime**: **Node 22 LTS** (`>=22.13.0 <23.0.0`, `.nvmrc`: `22`) — compatible with local environment (`v22.20.0`), GitHub Actions (`22`), and Vercel Node 22.x runtime.

### Runtime Dependencies (Phase 1)
| Package | Selected Version | License | Node Engine | Peer Compatibility Notes |
| --- | --- | --- | --- | --- |
| `react` | `19.3.1` | `MIT` | `>=0.10.0` | Compatible with React DOM 19.3, Zustand 5, Lucide, RTL 16.3 |
| `react-dom` | `19.3.1` | `MIT` | `>=0.10.0` | Matches `react@19.3.1` |
| `jsxgraph` | `1.14.4` | `MIT OR LGPL-3.0-or-later` | `>=20.19.0` | Bundled locally (JS + CSS), MIT elected |
| `zustand` | `5.1.0` | `MIT` | `>=12.20.0` | Peer `react >=18.0.0` satisfied |
| `lucide-react` | `1.89.0` | `ISC` | — | Peer `react ^19.0.0` satisfied |
| `zod` | `4.6.7` | `MIT` | — | Zero runtime deps; validates `GeometryDocument` |

### Development & Testing Dependencies (Phase 1)
| Package | Selected Version | License | Why This Exact Version |
| --- | --- | --- | --- |
| `vite` | `8.4.2` | `MIT` | Latest stable Vite; native Vercel support; compatible with `@vitejs/plugin-react@6.3.1`, `@tailwindcss/vite@4.3.5`, `vitest@5.1.2` |
| `@vitejs/plugin-react` | `6.3.1` | `MIT` | Peer `vite ^8.0.0`, `node >=22.12.0` |
| `tailwindcss` + `@tailwindcss/vite` | `4.3.5` | `MIT` | Bundled Tailwind v4 CSS via Vite plugin (no CDN) |
| `typescript` | `5.9.3` | `Apache-2.0` | **Chosen over `7.0.2`** because `typescript-eslint@8.75.0` requires `typescript >=4.8.4 <6.1.0` |
| `eslint` + `@eslint/js` | `10.16.0` | `MIT` | Node `>=22.13.0`; flat config |
| `typescript-eslint` | `8.75.0` | `MIT` | Peer `eslint ^10.0.0`, `typescript <6.1.0` |
| `eslint-plugin-react-hooks` | `7.1.1` | `MIT` | Peer `eslint ^10.0.0` |
| `vitest` | `5.1.2` | `MIT` | Peer `vite ^8.0.0`, `node ^22.12.0` |
| `happy-dom` | `21.0.4` | `MIT` | **Chosen over `jsdom@31.0.1`** because `jsdom@31.0.1` requires `node ^22.22.2` while `happy-dom@21.0.4` supports `node >=20.0.0` |
| `@testing-library/react` | `16.3.3` | `MIT` | Peer `react ^19.0.0` |
| `@playwright/test` | `1.65.2` | `Apache-2.0` | Node `>=20`; real browser dragging & viewport tests |
| `@types/react` / `@types/react-dom` | `19.3.3` / `19.3.0` | `MIT` | Exact React 19 types |
| `@types/node` | `^22.15.0` | `MIT` | Matches Node 22 LTS & Vitest peer `^22.0.0` |

> **Deferred Until Needed**: `katex` (Phase 4/6) and `dexie` (Phase 5) are audited in `LICENSE_AUDIT.md` and will be installed in the exact phase that uses them so Phase 1 carries zero unused dependencies.

---

## 3. JSXGraph Adapter & Lifecycle Rules
- **React StrictMode Safety**: In `useEffect`, initialize the JSXGraph board once per mount and unconditionally call `JXG.JSXGraph.freeBoard(board)` + remove all DOM/ResizeObserver listeners in the cleanup function.
- **No Board Recreation on React State Changes**: Updating points, theme colors, axes/grid visibility, or locale updates attributes on the existing board instance rather than destroying and recreating the board.
- **Equal Mathematical Axis Scaling**: Enforce `keepaspectratio: true` on board initialization and on resize so circles always render circular under default viewport scaling.

---

## 4. Mathematical & Engineering Risks
1. **Collinear & Extreme-Scale Degeneracies**: Addressed by scale-aware tolerances (`EPS_ABS`, `EPS_REL`, `EPS_LEN(L)`, `EPS_ANG`) documented in `docs/GEOMETRY_MODEL.md`.
2. **Intersection Branch Continuity**: `branchIndex` is deterministic but cannot guarantee continuous identity through tangency; documented explicitly in `GEOMETRY_MODEL.md`.
3. **Drag Transaction Integrity**: Pointer cancellation (`pointercancel`), `Escape`, lost pointer capture, no-op drags, and unmount mid-drag must never leave orphan transactions or corrupt `documentStore`.
4. **Expression Security & JSXGraph `eval` Audit (Phase 2 B12)**: Vite surfaces a build warning for `node_modules/jsxgraph/src/parser/jessiecode.js:674` (`eval`). ThaiGeo Studio **never** calls `board.jc.parse`, passes only typed numeric closures to JSXGraph, sets `{ parse: false, useMathJax: false, useKatex: false }` on all text annotations, and escapes HTML (`escapeHtml`). Phase 4 will use a dedicated AST allowlist parser.
5. **Thai Text & Math Export (Phase 6)**: Bundled/measured fonts for SVG/PNG/PDF and XeLaTeX preambles for TikZ.
