# ROADMAP.md — ThaiGeo Studio Development Roadmap (Phases 0–8)

This roadmap defines the 9-phase delivery plan for **ThaiGeo Studio v1.0**. Each phase is developed on its own branch, verified against explicit acceptance criteria, and requires approval before merging into `main`.

---

## Phase 0 — Research & Architecture (`phase-0-architecture`)
- **Goal**: Establish engineering governance, architecture, geometry data model, dependency graph design, numerical tolerance strategy, license audit, and an isolated JSXGraph Proof of Concept.
- **Deliverables**:
  - `AGENTS.md`, `README.md`, `ROADMAP.md`
  - `docs/ARCHITECTURE.md`, `docs/GEOMETRY_MODEL.md`, `docs/ENGINE_DECISIONS.md`, `docs/TEST_STRATEGY.md`, `docs/DEPLOYMENT.md`, `docs/LICENSE_AUDIT.md`, `docs/PHASE_STATUS.md`
  - Isolated JSXGraph PoC (`poc/index.html`) with draggable triangle, dynamic circumcircle, and perpendicular line + live invariant readout.
- **Acceptance Criteria**: All documents authored and consistent; PoC verified in real browser showing live dynamic updates when dragging vertices.

## Phase 1 — Foundation & Deployment (`phase-1-foundation`)
- **Goal**: Production-ready React + strict TypeScript + Vite + JSXGraph + Zustand + Tailwind CSS application shell, CI pipeline, and Vercel deployment compatibility.
- **Key Features**: Responsive layout (top toolbar, left object explorer, center JSXGraph board, collapsible right properties inspector, bottom command bar), axes/grid toggle, pan/zoom/reset, light/dark themes, Thai/English i18n infrastructure, basic point creation & dragging integration test, proper JSXGraph mount/unmount lifecycle.
- **Acceptance Criteria**: `build`, `typecheck`, `lint`, Vitest, and Playwright pass; zero uncaught browser errors; board survives resize & theme switch without duplicated instances; GitHub Actions CI green; Vercel preview ready.

## Phase 2 — Core Geometry Tools (`phase-2-core-geometry`)
- **Goal**: Complete Euclidean primitives and unified multi-step tool controller.
- **Key Features**: Select/Move, Free Point, Point-on-Object, Line, Segment, Ray, Vector, Circle (center+point, center+radius, 3-point), Triangle, Polygon, Regular Polygon, Text/Labels, Delete/Hide/Show, selection highlighting, snapping, previews, Escape cancel, touch support, basic styling properties (color, stroke, fill opacity, name).
- **Acceptance Criteria**: Stable IDs & serializable definitions; numerical assertions for core constructions; Playwright tests for interactive construction & dragging; degenerate cases handled safely.

## Phase 3 — Dynamic Construction Engine (`phase-3-dynamic-construction`)
- **Goal**: Full DAG dependency engine and classical Euclidean dynamic constructions.
- **Key Features**: Intersections (line-line, line-circle, circle-circle with stable branch identity), Midpoint, Perpendicular Line, Parallel Line, Perpendicular Bisector, Angle Bisector, Circle Tangents, Point Projection, Centroid, Circumcenter, Incenter, Orthocenter, Circumcircle, Incircle.
- **Acceptance Criteria**: Cycle prevention, topological update order, cascade deletion, automatic undefined/recovery on degeneracies; deterministic randomized mathematical tests (perpendicularity dot product, parallelism cross product, circumradius equality, inradius equality, Euler line collinearity & `GH = 2·OG`, Nine-Point Circle); Playwright dragging demos.

## Phase 4 — Advanced Mathematical Tools (`phase-4-advanced-mathematics`)
- **Goal**: Measurements, geometric transformations, parametric sliders, safe expression parser, and command bar.
- **Key Features**: Distance, Angle (deg/rad), Perimeter/Area, Slope, Coordinates; Translation, Line/Point Reflection, Rotation, Dilation; Numeric Sliders; Safe allowlisted AST math parser (no `eval`); Function plotting `f(x)`, Parametric curves, Basic conics; Command input with autocomplete (`Point`, `Line`, `Midpoint`, `Circle`, `Intersect`, `PerpendicularLine`, `Rotate`, `f(x) = ...`).
- **Acceptance Criteria**: Transformation invariant tests, discontinuity/singularity safety, slider propagation tests, security tests ensuring arbitrary JS cannot execute.

## Phase 5 — Editor & Project Management (`phase-5-project-management`)
- **Goal**: Full document lifecycle, transactional Undo/Redo, and local persistence.
- **Key Features**: New/Open/Save/Save As, versioned `.thaigeo` JSON format with Zod validation & schema migration, IndexedDB autosave (Dexie), recent projects, crash recovery, transactional Undo/Redo (1 drag = 1 transaction), rename, group, lock, multi-select, duplicate with remapped dependencies, keyboard shortcuts, teaching templates.
- **Acceptance Criteria**: Save/open round-trip preserves dynamic behavior; corrupted files safely rejected; reload recovery verified in Playwright.

## Phase 6 — Academic Tools & Professional Export (`phase-6-academic-export`)
- **Goal**: Publication-grade academic annotation, presentation tools, and multi-format export.
- **Key Features**: KaTeX math labels, Thai/English annotations, right-angle/tick/angle/parallel markers, dashed construction lines, arrowheads, Construction Protocol & step-by-step playback, Presentation Mode, hide auxiliary objects, textbook presets.
- **Exports**: SVG vector, High-res PNG, PDF (A4 presets), Clipboard copy, **TikZ/PGF** (with XeLaTeX Thai support).
- **Acceptance Criteria**: Real exported files validated (SVG DOM, PNG dimensions, PDF dimensions, TikZ syntax/compilation check where TeX is available) across 6 canonical academic figures.

## Phase 7 — Quality, Accessibility & Performance (`phase-7-quality-performance`)
- **Goal**: Production hardening, stress testing, accessibility, and cross-browser QA.
- **Key Features**: Benchmarks at 100 / 500 / 1,000 objects, memory leak & lifecycle audit, mobile/touch polish, WCAG keyboard accessibility, Thai localization audit, Dark mode audit, XSS & import security hardening, Chromium/Firefox/WebKit testing, property-based mathematical stress tests.
- **Acceptance Criteria**: Critical & High defects resolved; real measured benchmarks documented; zero crashes on malformed inputs or deep dependency chains.

## Phase 8 — Production Release v1.0 (`phase-8-production-release`)
- **Goal**: Final audit, complete Thai & English documentation, release packaging, and production deployment.
- **Deliverables**: Final README, Thai & English user manuals, command reference, math engine docs, license notices, `CHANGELOG.md`, release notes, example projects, PR to `main`, v1.0.0 tag & GitHub Release, verified Vercel production deployment.

---

## Post-v1.0 Future Vision
- **v1.1**: Geometric locus & animation
- **v1.2**: Geometry worksheet generator
- **v1.3**: Student construction auto-grader
- **v1.4**: Embeddable interactive widget
- **v2.0+**: 3D Geometry, CAS, Automatic Geometry Theorem Proving, AI-assisted construction


## v1.1.0-rc.1 — Advanced Graphing & Analytic Geometry Edition (Phases A1–A6 Complete)
- **Phase A1**: General conic analysis ($Ax^2+Bxy+Cy^2+Dx+Ey+F=0$) & dynamic `ConicFeature`.
- **Phase A2**: Polar coordinates, explicit & squared-radius polar curves, polar grids, `PolarPoint`.
- **Phase A3**: Bounded Marching Squares general implicit curves $F(x,y)=0$.
- **Phase A4**: Boolean 2D inequality regions with holes/hatching & draggable KaTeX/Thai labels.
- **Phase A5**: Numerical calculus (`Integral`, `AreaBetween`, `PolarArea`, `RegionArea`, `ArcLength`, `DerivativeAt`, `TangentAt`, `NormalAt`, `NumericalIntersect`).
- **Phase A5.1**: Dynamic 5-point conic (`ConicThrough5`), 4-point rotated parabola (`ParabolaThrough4`), transformed-object interoperability, 12-category grouped toolbar with search, and shared square Cartesian grid.
- **Phase A6**: Independent QA hardening (`ab7a1d4`), 8-viewport rendered SVG grid verification, 35/35 XeLaTeX recompilation, and `1.1.0-rc.1` Release Candidate preparation.

## Post-v1.2 Delivery Status & Upcoming Phases
- **v1.3.0 — Phase A7 (Completed, `2026-12-25`)**: Safe, editable GeoGebra `.ggb` import, Dual Workspaces (Geometry Studio & Lesson Deck Studio), Desktop Save/Save As, Presentation View Consistency, Polygon Edge Operations, and Native Arc/Sector/Compass/Angle tools. Merged to `main` (`2bf3cc777bda94b9c1bfb23c433cc2ee6d4b92f1`), tagged `v1.3.0`, and deployed to Production.
- **Phase A7.1 (Completed — Documentation Only)**: **AI Handoff & Project Continuity** — provider-independent handoff guide (`docs/AI_HANDOFF.md`), reusable recovery prompts (`docs/AI_SESSION_PROMPTS.md`), updated `AGENTS.md`, environment/fixture recovery guidance, and aligned roadmap/status docs (merged to `main` as a post-`v1.3.0` documentation baseline without modifying application code or the immutable `v1.3.0` tag).
- **Phase A8 — Thai/English Online User Manual & Learning Examples**:
  - **A8.0 (Completed)**: Spec-driven preflight & documentation architecture audit.
  - **A8.1 (Completed — PR #20 merged to `main` @ `4ffd77d881e08683831cb35a46474aa62848a2fc`)**: Authoritative Thai/English manuals, quick starts, command reference, keyboard shortcuts, and 79-demo gallery modernized for `v1.3.0`.
  - **A8.2 (Completed — PR #21 merged to `main` @ `a40c076b22d3a83209c68724289b5e90927c3b66`)**: Integrated lazy-loaded bilingual Online Manual UI (PO UAT 14/14 PASS; `222/222` Vitest tests across 52 files; `60/60` Chromium; Cross-Browser CI `51947196238` green).
  - **A8.3a — Safe Example Launch Foundation (Closed — PR #23 merged to `main` @ `0de5c93532cc84d26b6c19a6dbd690ef850d7d8d`, approved HEAD `189154a7f05bda624ca086730223e516974f5eb0`)**: Unified request-scoped example launcher for Header Demos and Project Library Templates, transactional Save-and-Continue, Autosave suspension/resumption, inactive Geometry snapshot protection, and deterministic focus restoration (Independent Preview Re-UAT **8/8 PASS**; Post-merge CI `52060097987` green: `53/53` Vitest files / `254/254` CI tests, `204/204` E2E across Chromium/Firefox/WebKit `68/68` each; Production deployed `84P8fWn1zGM2mEJu6MHMNvAkZUfD`).
  - **A8.3b — Mathematical Content & Demos (Not Started / Next)**: Eight bilingual curated learning tutorials (`T1–T8`), 3 targeted `v1.3` demos (`79 → 82`), mathematical correctness verification, and live demo-count synchronization.
  - **A8.3c — Tutorial UI Integration (Not Started)**: Lazy-loaded third Tutorials tab inside `OnlineManualModal` with bilingual search/filter and safe launch actions.
  - **A8.4 — Final Integration & Cross-Browser QA (Planned)**: Final integration, accessibility, and cross-browser QA, including targeted non-blocking investigation of the observed initial `NaN %` zoom display at `1280 × 800` (startup zoom displayed `100%` in real Chrome at `1363 × 936`). *(Replaces the previously deferred generic in-app Help Center entry.)*
- **v1.4+ (Deferred / Future Backlog)**:
  - **Advanced Geometry Tools**: Polygon × Conic intersections, dynamic slider `n` for Regular Polygons, Locus, Circle Inversion, Rigid/Vector Polygon, Polyline, Attach/Detach Point, Vector from Point shortcut, and embeddable interactive widget (see `docs/GEOMETRY_TOOL_COVERAGE_MATRIX.md`).
  - **`FR-GRID-01` — Adaptive Grid Snapping** *(Proposed / Not Started — Post-A8 / v1.4+ Geometry UX Enhancement, High Priority within Geometry UX)*: Offer `Off`, `Integer`, and `Adaptive` snapping modes where `Adaptive` snaps consistently across point creation and dragging to the currently visible square-grid spacing (shared with `src/geometry/validation/gridMetrics.ts`, `src/tools/toolController.ts`, and `src/geometry/adapters/jsxgraph/JSXGraphAdapter.ts`) without moving existing geometry on zoom and preserving exact Command Bar coordinate entry; floating-point cleanup, negative-coordinate rounding policy, and legacy document/preference precedence require architecture review before implementation.
