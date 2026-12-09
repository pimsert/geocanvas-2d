# ENGINE_DECISIONS.md — Technology Decisions, Alternatives & Mathematical Risks

## 1. Geometry Engine Selection: JSXGraph
### Decision
Use **JSXGraph** (`jsxgraph@1.14.4`, dual-licensed `MIT OR LGPL-3.0-or-later`; we elect **MIT**) as the primary 2D dynamic geometry and rendering engine, wrapped behind `JSXGraphAdapter`.

### Alternatives Considered
| Option | Pros | Cons | Verdict |
| --- | --- | --- | --- |
| **JSXGraph (Selected)** | Purpose-built for 2D dynamic geometry; native SVG & Canvas rendering; touch support; mature Euclidean primitives (circumcircle, perpendicular, intersections, conics); permissive MIT license. | Imperative API requires careful React lifecycle adapter; some internal naming/typing quirks need a strict wrapper. | **Selected** |
| **Custom Geometry Engine + Konva/Pixi/SVG** | Complete control over every algorithm. | High risk of subtle bugs in circle-circle intersections, branch continuity, curve plotting, and hit-testing; massive engineering effort duplicating proven math. | Rejected |
| **Forking / Embedding GeoGebra** | Feature-complete out of the box. | Heavy GWT/Java codebase; complex Non-Commercial / GPL / EUPL licensing restrictions on binaries, assets, and translations; violates independent-app objective. | Rejected |
| **Desmos API** | Polished graphing UI. | Proprietary commercial API; not open-source; cannot be self-hosted independently. | Rejected |

---

## 2. Core Frontend & Tooling Stack (Verified Versions)
Package versions audited directly against the npm registry during Phase 0:

| Category | Library | Latest Verified Version | License | Notes |
| --- | --- | --- | --- | --- |
| UI Framework | `react` / `react-dom` | `19.3.1` | MIT | Mature concurrent UI |
| Language | `typescript` | `7.0.2` (pin compatible 5.x/7.x with Vite/ESLint in Phase 1) | Apache-2.0 | `strict: true`, `noUncheckedIndexedAccess: true` |
| Build Tool | `vite` | `8.4.2` | MIT | Fast HMR, native Vercel detection |
| Geometry Engine | `jsxgraph` | `1.14.4` | MIT / LGPL-3.0-or-later | Elect MIT |
| State Management | `zustand` | `5.1.0` | MIT | Minimal boilerplate, clean store slicing |
| Styling | `tailwindcss` | `4.3.5` | MIT | Utility-first responsive & dark mode |
| Icons | `lucide-react` | `1.89.0` | ISC | Clean vector icons + custom SVG for geometry tools |
| Math Rendering | `katex` | `0.19.1` | MIT | Fast client-side LaTeX rendering |
| Local DB | `dexie` | `4.4.7` | Apache-2.0 | IndexedDB autosave & crash recovery |
| Schema Validation | `zod` | `4.6.7` | MIT | `.thaigeo` project validation & migrations |
| Unit / Math Tests | `vitest` | `5.1.2` | MIT | Fast Vite-native test runner |
| E2E Browser Tests | `@playwright/test` | `1.65.2` | Apache-2.0 | Real dragging & cross-browser tests |

> **Compatibility Note for Phase 1**: Because `typescript@7.0.2` and `vite@8.4.2` are very recent major releases, Phase 1 installation will verify peer dependency compatibility across `eslint`, `typescript-eslint`, `@vitejs/plugin-react`, and `vitest`, pinning stable compatible versions in `package.json` and committing `package-lock.json`.

---

## 3. JSXGraph Adapter Guidelines
- **Single Board Instance**: Strictly guard board creation in React `useEffect` (including React StrictMode double-mount in dev) by calling `JXG.JSXGraph.freeBoard(board)` on cleanup so no orphaned listeners or duplicate SVG roots ever occur.
- **No Duplication Without Justification**: Delegate standard Euclidean constructions (lines, circles, perpendiculars, intersections, circumcircle, incircle) to JSXGraph. Write pure TypeScript math utilities only for:
  1. Independent verification in tests (cross-checking JSXGraph outputs).
  2. Export formatting (e.g., computing exact TikZ coordinates/arcs).
  3. Specialized checks (e.g., DAG cycle detection, degeneracy classification).

---

## 4. Mathematical & Engineering Risks
1. **Collinear & Near-Degenerate Triangles**: Circumcenter shoots to infinity as triangle area approaches 0. *Mitigation*: Check normalized area `|AB × AC| / (|AB||AC|) < EPS_DET` and transition circumcenter/circumcircle to `degenerate`/`undefined` gracefully.
2. **Intersection Branch Jumping**: Two circles or a line and circle have 2 intersection points that can swap indices when dragged through tangency. *Mitigation*: Use deterministic branch indexing + nearest-neighbor continuity checks where appropriate and document behavior in Phase 3 tests.
3. **Coincident Points**: Creating a line/segment/circle from two identical points causes `NaN` slopes or zero-radius circles. *Mitigation*: Reject self-parenting at tool level and mark runtime state `degenerate` if dragged onto the same coordinate.
4. **Undo/Redo Explosion During Dragging**: Recording every `mousemove` frame breaks Undo UX. *Mitigation*: Capture start position on `down`, commit a single `MovePointCommand` on `up`.
5. **Expression Injection (Phase 4)**: Plotting `f(x)` with `eval`/`new Function` creates XSS vulnerabilities. *Mitigation*: Dedicated AST parser with explicit function allowlist only.
6. **Thai Text & Math in Exports (Phase 6)**: SVG-to-PNG/PDF and TikZ exports often drop Thai glyphs or misplace KaTeX symbols. *Mitigation*: Embed/measure fonts properly for SVG/PNG/PDF and emit XeLaTeX (`fontspec` + Thai font) preambles for TikZ when Thai text is present.
