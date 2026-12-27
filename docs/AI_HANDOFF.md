# ThaiGeo Studio — Authoritative AI Handoff & Project Continuity Guide

This document is the authoritative, provider-independent handoff reference for **ThaiGeo Studio**. It enables any AI coding assistant, technical lead, or human contributor to recover full project context directly from this repository—independent of prior chat history, AI provider, local machine, operating system, or workspace path.

---

## 1. Project Identity, Purpose & Target Users

- **Project Name**: **ThaiGeo Studio** (package name: `thaigeo-studio`, repository: `pimsert/geocanvas-2d`)
- **Purpose**: An independently developed, 100% client-side, browser-based 2D Dynamic Geometry, analytic conic, polar/implicit graphing, Boolean inequality region, numerical calculus, interactive Lesson Deck, GeoGebra `.ggb` import, and publication-grade academic vector export application.
- **Target Users**: Mathematics teachers, university lecturers, high school / Olympiad students, and researchers working in **Thai** and **English**.
- **Scope Boundary**: Pure 2D client-side application (no backend server, no authentication, no cloud sync, no embedded GeoGebra runtime, no 3D geometry). A separate 3D project (`quadric-surfaces-3d`) is independent and MUST NOT be modified from this repository.

---

## 2. Repository & Production URLs

- **GitHub Repository**: https://github.com/pimsert/geocanvas-2d
- **Git Clone URL**: `https://github.com/pimsert/geocanvas-2d.git`
- **Production URL (Vercel)**: https://geocanvas-2d.vercel.app/
- **CI Workflow**: [.github/workflows/ci.yml](../.github/workflows/ci.yml) (GitHub Actions: `verify` + `e2e` matrix across Chromium, Firefox, WebKit)

---

## 3. Technology Stack

Exact pinned versions are maintained in [package.json](../package.json) and [.nvmrc](../.nvmrc):

| Layer | Technology |
| :--- | :--- |
| **Runtime & Build** | Node.js `22.x` LTS (`>=22.13.0 <23.0.0`, `.nvmrc`: `22`), Vite `8.4.2`, TypeScript `5.9.3` (strict) |
| **UI & Styling** | React `19.3.1`, React DOM `19.3.1`, Tailwind CSS `4.3.5` (`@tailwindcss/vite`), Lucide React `1.89.0` |
| **State Management** | Zustand `5.1.0` (`documentStore`, `deckStore`, `projectStore`, `runtimeStore`, `uiStore`, `saveDestinationStore`, `workspaceManager`) |
| **Geometry Engine** | JSXGraph `1.14.4` (strictly isolated behind `src/geometry/adapters/jsxgraph/`) |
| **Math Typography** | KaTeX `0.19.1` (on-screen board & UI), MathJax `3.2.2` (`mathjax-full`, lazy-loaded SVG/PNG/Hybrid PDF export) |
| **Persistence & Archives** | Dexie `4.4.7` (IndexedDB), Zod `4.6.7` (runtime schema validation), `fflate` `0.8.4` (bounded `.ggb` ZIP extraction) |
| **Academic Export** | Standalone SVG, High-DPI PNG (`pHYs` metadata), jsPDF `4.2.1` (Pure Vector ASCII PDF, Hybrid Publication PDF, Multipage Deck PDF), TikZ/PGFPlots (`standalone_xelatex`) |
| **Quality & Testing** | ESLint `10.16.0`, Vitest `5.1.2` (`happy-dom`, `fake-indexeddb`, `@testing-library/react`), Playwright `1.65.2` (Chromium, Firefox, WebKit) |

---

## 4. Architecture Overview

ThaiGeo Studio cleanly separates persistent state, transient runtime state, pure mathematical evaluation, and rendering. See [docs/ARCHITECTURE.md](ARCHITECTURE.md), [docs/GEOMETRY_MODEL.md](GEOMETRY_MODEL.md), [docs/ENGINE_DECISIONS.md](ENGINE_DECISIONS.md), [docs/PERSISTENCE_ARCHITECTURE.md](PERSISTENCE_ARCHITECTURE.md), and [docs/EXPORT_ARCHITECTURE.md](EXPORT_ARCHITECTURE.md) for full details.

- **Persistent Document Layer** (`src/geometry/model/`, `src/stores/documentStore.ts`, `src/stores/deckStore.ts`): Serializable `GeometryDocument` objects and Lesson Decks.
- **Dependency & Evaluation Layer** (`src/geometry/dependencies/`, `src/geometry/evaluation/`, `src/mathematics/`): Unified DAG dependency graph, topological pure evaluator, safe recursive-descent AST expression engine, conic/polar/implicit/inequality/calculus solvers.
- **Tool & Command Layer** (`src/tools/toolController.ts`, `src/tools/toolSession.ts`, `src/commands/commandSystem.ts`): Multi-step interactive FSM with atomic `CreateObjectsCommand` commits, single-transaction drag commits, and undo/redo history.
- **Engine Adapter Layer** (`src/geometry/adapters/jsxgraph/`): Sole interface to JSXGraph runtime instances; handles mount/unmount lifecycle, resize, theming, square grid synchronization, and soft-halo selection highlights.
- **Dual Workspaces** (`src/stores/workspaceManager.ts`): Isolated **Geometry Studio** (`.thaigeo`) and **Lesson Deck Studio** (`.thaigeodeck`) sharing one geometry engine and persistence layer.
- **Persistence & Importers** (`src/persistence/`): Dexie IndexedDB repositories, `.thaigeo` / `.thaigeodeck` serializers/validators, unified Desktop Save/Save As workflow, and safe in-browser `.ggb` importer (`src/persistence/geogebra/`).
- **Academic Export Pipeline** (`src/export/`): Unified `exportScene.ts` consumed by SVG, PNG, PDF, Multipage Deck PDF, and TikZ/XeLaTeX exporters.

---

## 5. Important Architectural Invariants (Non-Negotiable)

Full governance rules are in [AGENTS.md](../AGENTS.md). Every change MUST preserve:

1. **Single Source of Truth**: Serializable `GeometryDocument` JSON is the sole persistent state. Never store JSXGraph runtime instances in Zustand persistent state, undo/redo history, `.thaigeo`, or `.thaigeodeck` files.
2. **Explicit Construction Definitions**: Every derived object is defined by construction kind + parent IDs and recomputed dynamically—never frozen as static coordinates.
3. **Engine Isolation**: All JSXGraph calls MUST pass through `src/geometry/adapters/jsxgraph/`.
4. **DAG Integrity**: Reject cycles before creation; cascade deletions transactionally with full undo/redo support.
5. **Degeneracy & Undefined Safety**: Collinear, coincident, zero-radius, parallel, or out-of-domain states MUST mark dependents `undefined` without uncaught exceptions or `NaN` corruption, and recover automatically when parents return to valid states.
6. **Zero `eval` / `new Function`**: All user-facing mathematical expressions use the allowlisted AST parser; `.ggb` scripts/macros/JS are strictly excluded.
7. **Strict 1:1 Square Cartesian Grid**: `gridStepX === gridStepY` (`computeSharedSquareGridStep` / `syncSquareGrid`) across zoom, pan, resize, panel toggles, mobile viewports, presentation mode, and exports.
8. **Transformed-Object Interoperability**: Recursive `resolveEffectiveShapeKind` ensures transformed points, lines, segments, circles, and polygons compose natively with downstream constructions.
9. **Hartley-Normalized Conic Analysis**: Preserved in `conicThroughPoints.ts`.
10. **Licensing & Notices**: No open-source license has been added to project-owned code (owner policy); preserve [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) and never redistribute proprietary fonts.

---

## 6. Latest Stable Release, Immutable Tag & `main` Baseline

- **Latest Stable Release**: **ThaiGeo Studio `v1.3.0`** (Published `2026-12-25`)
- **Annotated Git Tag (Immutable)**: `v1.3.0` (tag object `e2811709a9431365909a4f100505b20ea224dd8a`)
- **Immutable `v1.3.0` Release Commit**: `2bf3cc777bda94b9c1bfb23c433cc2ee6d4b92f1` (`Merge pull request #18 from pimsert/feat/v1.3-ggb-import`)
- **Latest Development Baseline on `main`**: Always use the current `origin/main` HEAD (which advances ahead of the immutable `v1.3.0` release commit whenever post-release documentation or approved phase PRs—such as Phase A7.1—are merged into `main`).
- **Release Notes**: [docs/RELEASE_NOTES_1.3.0.md](RELEASE_NOTES_1.3.0.md)
- **Previous Stable Releases**: `v1.2.0` (`2026-12-17`), `v1.1.0` (`2026-12-17`), `v1.0.0` (`2026-12-13`)

---

## 7. Current Development Status

- **Completed**:
  - **Phase A7 — Official Production Release (`v1.3.0`)**: Merged into `main` (`2bf3cc777bda94b9c1bfb23c433cc2ee6d4b92f1`), tagged `v1.3.0`, published on GitHub Releases, and deployed to production (`https://geocanvas-2d.vercel.app/`).
  - **Phase A7.1 — AI Handoff & Project Continuity**: Completed (`13669bc8111e455f63e395d79c0591023a7978a0`, PR #19 merged).
  - **Phase A8.0 — Manual Preflight & Architecture Audit**: Completed.
  - **Phase A8.1 — Authoritative Thai/English Manual & Reference Modernization**: Product Owner Accepted (UAT 5/5 PASS), merged via PR #20 (`4ffd77d881e08683831cb35a46474aa62848a2fc`), post-merge CI `51928615718` green, and closed.
  - **Phase A8.2 — Integrated Online Manual UI**: Product Owner Accepted (UAT **14/14 PASS**), merged via PR #21 (`a40c076b22d3a83209c68724289b5e90927c3b66`), `52/52` Vitest files (`222/222` tests), `60/60` Chromium, post-merge Cross-Browser CI `51947196238` green, and closed.
  - **Phase A8.3a — Safe Example Launch Foundation**: Formally accepted and **CLOSED** via PR #23 (`0de5c93532cc84d26b6c19a6dbd690ef850d7d8d`, approved feature HEAD `189154a7f05bda624ca086730223e516974f5eb0`); Independent Targeted Preview Re-UAT **8/8 PASS**; post-merge CI `52060097987` green (`53/53` Vitest files / `254/254` CI tests; `204/204` E2E: `68/68` Chromium, `68/68` Firefox, `68/68` WebKit); Production deployed (`84P8fWn1zGM2mEJu6MHMNvAkZUfD`).
- **Next Planned Phases**: **Phase A8.3b** (Mathematical Content & Demos — **Not Started / Next**), **Phase A8.3c** (Tutorial UI Integration — **Not Started**), and **Phase A8.4** (Final Integration & Cross-Browser QA — **Planned**).

---

## 8. Completed Phases & Major Features

See [docs/PHASE_STATUS.md](PHASE_STATUS.md) and [CHANGELOG.md](../CHANGELOG.md) for the full timeline:

- **Phases 0–8 → `v1.0.0`**: Core 2D dynamic geometry, DAG engine, classical Euclidean constructions, measurements, transformations, sliders, safe AST parser, command bar, `.thaigeo` v1 + Dexie IndexedDB persistence, KaTeX annotations, construction protocol, SVG/PNG/PDF/TikZ export, benchmarks, and production release.
- **Phases A1–A6.2 → `v1.1.0`**: General rotated conics, polar curves & grids, Marching Squares implicit curves, Boolean inequality regions, numerical calculus, 5-point conics & 4-point rotated parabolas, 12-group toolbar, square Cartesian grid, MathJax SVG/PNG/Hybrid PDF typography, and XeLaTeX Thai font fallback.
- **Phase A6.3 → `v1.2.0`**: Interactive Lesson Decks (`.thaigeodeck`), IndexedDB `v2` upgrade, Classroom Presentation Mode, and Multipage Hybrid Publication PDF.
- **Phases A2.1–A7 → `v1.3.0`**: Reviewed dynamic GeoGebra `.ggb` importer & multi-file batch import, separated Geometry Studio & Lesson Deck Studio workspaces, desktop-grade Save (`Ctrl+S`) / Save As (`Ctrl+Shift+S`), horizontal filmstrip with live thumbnails, Soft Halo selection, Object & Bulk Context Menus, on-demand Properties Inspector, Presentation View Consistency (`Auto Fit`, `Saved View`, `Uniform Scale`), polygon edge references & boundary intersections, unified `ToolParameterDialog`, automatic right-angle markers, reflex/directed angles, native Arc/Sector/Compass/Segment-Given-Length tools, right-click to Select/Move, and upgraded implicit curve accuracy (`61` active toolbar tools across `12` groups, `54` object kinds, `64` distinct named commands + `2` aliases = `66` catalog entries, `79` interactive demos).

---

## 9. Pending Phases & Recommended Next Action

- **Phase A8 (A8.0–A8.3a Closed; A8.3b–A8.4 Planned)**: **Thai/English Online User Manual & Learning Examples** — A8.1 (`main` @ `4ffd77d`, PR #20), A8.2 (`main` @ `a40c076`, PR #21), and A8.3a (`main` @ `0de5c93`, PR #23) are closed; **A8.3b** (Mathematical Content & Demos — **Not Started / Next**), **A8.3c** (Tutorial UI Integration — **Not Started**), and **A8.4** (Final Integration & Cross-Browser QA — **Planned**, including targeted non-blocking investigation of an observed initial `NaN %` zoom display at `1280 × 800`, which did not reproduce in real Chrome at `1363 × 936` where startup zoom showed `100%`).
- **`v1.4+` (Deferred / Future Backlog)**:
  - **Advanced Geometry Tools**: Polygon × Conic intersections, dynamic slider `n` for Regular Polygons, Locus, Circle Inversion, Rigid/Vector Polygon, Polyline, Attach/Detach Point, Vector from Point shortcut, and embeddable interactive widget (see [docs/GEOMETRY_TOOL_COVERAGE_MATRIX.md](GEOMETRY_TOOL_COVERAGE_MATRIX.md) and [ROADMAP.md](../ROADMAP.md)).
  - **`FR-GRID-01` — Adaptive Grid Snapping** *(Proposed / Not Started — Post-A8 / v1.4+ Geometry UX Enhancement, High Priority within Geometry UX)*: Current snapping uses `doc.viewport.gridStep || 1` independently of visible adaptive square-grid spacing (`src/tools/toolController.ts`, `src/geometry/adapters/jsxgraph/JSXGraphAdapter.ts`, `src/geometry/validation/gridMetrics.ts`). Proposed modes: `Off`, `Integer`, and `Adaptive` (snapping consistently across point creation and dragging to visible square-grid spacing without moving existing geometry on zoom and preserving exact Command Bar input; floating-point cleanup, negative-coordinate rounding policy, and legacy document/preference precedence require architecture review before implementation).
- **`v2.0+` (Future Vision)**: 3D Geometry (separate app), CAS, Automatic Geometry Theorem Proving, AI-assisted construction.
- **Recommended Next Action**: Await external Software Architect specification and explicit Product Owner authorization before starting **Phase A8.3b — Mathematical Content & Demos**.

---

## 10. Known Limitations

Full details are documented in [docs/KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md), [docs/GEOGEBRA_IMPORT.md](GEOGEBRA_IMPORT.md), and [docs/GEOMETRY_TOOL_COVERAGE_MATRIX.md](GEOMETRY_TOOL_COVERAGE_MATRIX.md):

- **GeoGebra `.ggb` Import**: Verified 100% on the tested corpus (`338/338` core + `1,059/1,059` extended), not universal `.ggb` compatibility. Scripts, JS, custom macros, 3D objects, spreadsheets, CAS, Locus, and unsupported commands are omitted with explicit diagnostics.
- **Implicit Curves**: Non-sign-changing zero sets (e.g., isolated points like `x^2 + y^2 = 0`) cannot be extracted by marching squares and report `possible_unresolved_zero_set`.
- **4-Point Parabola Branches**: Sorted by canonical axis angle in `[0, π)`; near-merging branches or continuous rotation across `0/π` can swap branch indices `0` and `1` (disclosed via inspector warnings).
- **PDF Typography**: `Pure Vector ASCII PDF` omits Thai/LaTeX labels with warnings; `Hybrid Publication PDF` rasterizes Thai/LaTeX labels at 300 DPI (non-searchable); use **TikZ/XeLaTeX** for fully searchable vector Thai + LaTeX PDFs.
- **Device Testing**: Verified across Chromium, Firefox, and WebKit desktop and emulated responsive viewports; physical iOS/Android hardware touch testing has not been performed.
- **Upstream JSXGraph Bundle**: `vendor-jsxgraph` contains an internal `eval` in `jessiecode.js` that is unreachable from ThaiGeo Studio.

---

## 11. Mathematical Correctness Requirements

See [docs/TEST_STRATEGY.md](TEST_STRATEGY.md), [docs/GEOMETRY_MODEL.md](GEOMETRY_MODEL.md), [docs/NUMERICAL_GEOMETRY.md](NUMERICAL_GEOMETRY.md), and [docs/NUMERICAL_ANALYSIS.md](NUMERICAL_ANALYSIS.md):

- **Independent Reference Verification**: Never trust rendered engine labels alone; verify geometric invariants using independent pure-TypeScript formulas.
- **Scale-Aware Tolerances**: Use `EPS_ABS`, `EPS_REL`, `EPS_LEN(L)`, and `EPS_ANG` across extreme coordinate scales (`1e-4` to `1e5`).
- **Degeneracy & Recovery Testing**: Every construction must test valid, degenerate (`undefined`), and post-drag recovery states.
- **No Relaxed Assertions**: Never loosen tolerances or assertions to hide a mathematical defect.

---

## 12. Data Persistence & Backward Compatibility Rules

**Distinction between Application Version and Schema/Format Versions**:

| Artifact / Store | Identifier | Current Version | Compatibility Rule |
| :--- | :--- | :--- | :--- |
| **Application Version** | `package.json` → `src/version.ts` | `1.3.0` | Single authoritative SemVer release version; only bumped during approved release preparation |
| **Document Schema** | `GeometryDocument.schemaVersion` | `v10` | Deterministic in-memory migrations `v1–v9 → v10`; never mutate legacy files on disk during load |
| **Project File (`.thaigeo`)** | `format: 'thaigeo.project'` | `fileFormatVersion: 1` | Zod + DAG + AST validated; limits: `5 MB`, `2,000` objects max (`src/persistence/projectFileFormat.ts`) |
| **Lesson Deck File (`.thaigeodeck`)** | `format: 'thaigeo.lesson_deck'` | `fileFormatVersion: 1` | Zod + DAG + AST validated; limits: `20 MB`, `100` slides, `500` objects/slide; thumbnails regenerated locally to prevent SVG XSS (`src/persistence/lessonDeckFormat.ts`) |
| **IndexedDB (`ThaiGeoStudioDB`)** | `THAIGEO_DB_SCHEMA_VERSION` | `2` | Non-destructive Dexie upgrade (`v1 → v2`) preserving all existing `projects`, `snapshots`, `recoveryDrafts`, `preferences`, plus `decks` and `deckRecoveryDrafts` (`src/persistence/database.ts`) |

---

## 13. Latest Verified Automated Test Results

### Post-A8.3a `main` CI Baseline (`0de5c93`, Run `52060097987` — Authoritative CI)
- **ESLint (`npm run lint`)**: `0` errors
- **TypeScript Strict (`npm run typecheck`)**: `0` errors
- **Production Build (`npm run build`)**: Passed
- **Vitest (`npm run test`)**: `53/53` test files, **`254/254`** public CI tests passing *(local runs with the 7 `.gitignore`d private `.ggb` corpus tests in `tests/unit/geogebraImport.test.ts` execute `261/261` tests across the same `53/53` files)*
- **Playwright Cross-Browser E2E**: **`204/204`** total passing (**`68/68`** Chromium, **`68/68`** Firefox, **`68/68`** WebKit)

### Historical `v1.3.0` Official Release Baseline (`2bf3cc7`)
Recorded in [docs/RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) and [docs/RELEASE_NOTES_1.3.0.md](RELEASE_NOTES_1.3.0.md):

- **ESLint (`npm run lint`)**: `0` errors
- **TypeScript Strict (`npm run typecheck`)**: `0` errors
- **Production Build (`npm run build`)**: Passed
- **Vitest (`npm run test`)**: `51/51` test files, `210/210` tests passing (including `phaseA6ReleaseAuditV13.test.ts` and `phase7Benchmarks.test.ts`)
- **Playwright E2E**: `57/57` local Chromium + full Cross-Browser CI matrix (**Chromium, Firefox, WebKit**) green on `main` (`2bf3cc7`)
- **Security Audit (`npm audit` & `npm audit --omit=dev`)**: `0` vulnerabilities across `289` total / `24` production dependencies
- **GeoGebra `.ggb` Corpus**:
  - Core Olympiad Corpus: `6/6` files, `338/338` objects (`0` omissions)
  - Extended Private Corpus: `27/27` files, `1,059/1,059` source objects (`0` omissions, `0` notes)

---

## 14. Product Owner Manual UAT Results

- **Phase A8.3a (`189154a`, PR #23) Independent Targeted Preview Re-UAT**: **8/8 PASS** (Normal Autosave, Delete-All-Objects Guard + Wait + Discard preserving 9-object rev 2, Escape resuming Autosave, `Ctrl+S`/`Ctrl+Shift+S` isolation, Focus trap & non-`BODY` restoration, Header Save & Continue, Library Template nested modal handling, Both-Workspaces-Dirty Slide 2 preservation). *(Native File Picker and download-only fallback were not manually revalidated in the final Preview session and rely on reviewed automated coverage.)*
- **Phase A8.2 (`a40c076`, PR #21) Preview UAT**: **14/14 PASS** (Integrated Bilingual Online Manual UI).
- **Phase A8.1 (`4ffd77d`, PR #20) Documentation UAT**: **5/5 PASS**.
- **`v1.3.0-rc.1` (`f1ff2e3`) Final Manual UAT**: **10/10 PASS, 0 FAIL** across Geometry & GeoGebra, Save & Recovery, Lesson Deck, Hybrid Publication PDF, and Multipage Deck PDF — **GO Approved** for official `v1.3.0` release.
- **Historical `v1.3` Milestone UATs**: Phase A5.4 (`9/9 PASS`), Phase A5.3 Arc/Sector (`17/17 PASS`), Phase A4.7 (`21/21 PASS`), Phase A4.1 (`9/9 PASS`).
- **Prior Release UATs**: `v1.2.0-rc.1` (`17/17 PASS`), `v1.1.0-rc.3` (`13/13 PASS`).

---

## 15. Development & Testing Commands

On **Windows PowerShell**, if execution policy blocks `npm` / `npx`, use `npm.cmd` and `npx.cmd` instead.

```bash
npm ci                 # Clean install exact versions from package-lock.json
npm run dev            # Start Vite dev server
npm run lint           # ESLint strict check
npm run typecheck      # TypeScript strict check (tsc --noEmit)
npm run test           # Vitest unit, math invariant & benchmark suite
npm run build          # Vite production build (dist/)
npm run preview        # Local production preview of dist/
npm run test:e2e       # Playwright Chromium E2E suite
npm run test:e2e:all   # Playwright Chromium, Firefox & WebKit E2E suite
```

---

## 16. Git Branching, PR & Release Policies

1. **Branch per Phase**: Create a new descriptive branch from `main` (e.g., `docs/v1.3-ai-handoff`, `feat/v1.4-...`). Never commit directly to `main`.
2. **Draft Pull Requests**: Open a new Draft PR targeting `main` for each phase. Never reuse an already-merged PR (e.g., PR #18 is closed/merged).
3. **Authorization Gates**: Never merge to `main`, bump `package.json` version, create/modify release tags, or deploy to production without explicit Product Owner authorization after CI passes and Manual UAT is signed off.
4. **Safety**: Never force-push, bypass CI, delete historical release branches/tags without instruction, or commit credentials, tokens, or private user fixtures.

---

## 17. Local Environment Requirements & Fresh Machine Recovery

To recover the development environment on a new computer or fresh OS:

1. **Prerequisites**:
   - Git
   - Node.js `22.x` LTS (`>=22.13.0 <23.0.0`, matching [.nvmrc](../.nvmrc))
   - npm `11.x` (bundled with Node 22)
   - Optional (for TikZ PDF compilation tests): TeX Live / MiKTeX with `xelatex`
2. **Clone Repository**:
   ```bash
   git clone https://github.com/pimsert/geocanvas-2d.git
   cd geocanvas-2d
   git checkout main
   ```
3. **Install Dependencies from Lockfile**:
   - macOS / Linux:
     ```bash
     npm ci
     ```
   - Windows PowerShell (use `npm.cmd` if script execution policy blocks `npm`):
     ```powershell
     npm.cmd ci
     ```
4. **Install Playwright Browsers** (required for E2E tests):
   - macOS / Linux:
     ```bash
     npx playwright install chromium
     # Or all browsers:
     npx playwright install chromium firefox webkit
     ```
   - Windows PowerShell:
     ```powershell
     npx.cmd playwright install chromium
     # Or all browsers:
     npx.cmd playwright install chromium firefox webkit
     ```
5. **Run Local Dev Server or Production Preview**:
   ```powershell
   npm.cmd run dev        # Development server (http://localhost:5173)
   npm.cmd run build      # Build production bundle into dist/
   npm.cmd run preview    # Preview production bundle locally
   ```
6. **Verify Full Local Gates**:
   ```powershell
   npm.cmd run lint; if ($LASTEXITCODE -eq 0) { npm.cmd run typecheck }; if ($LASTEXITCODE -eq 0) { npm.cmd run test }; if ($LASTEXITCODE -eq 0) { npm.cmd run build }
   ```

---

## 18. Private GeoGebra Fixture Restoration

- **Not in GitHub**: Private `.ggb` teaching/Olympiad test fixtures are excluded from Git via `/local-fixtures/` in [.gitignore](../.gitignore). Cloning the repository does **NOT** restore them.
- **How to Restore Locally**: Copy your private `.ggb` files from your offline/private backup into:
  ```text
  local-fixtures/geogebra/
  ```
- **Test Integration**: `tests/unit/geogebraImport.test.ts` automatically detects `local-fixtures/geogebra/*.ggb` when present and runs private corpus verification; when absent (such as on GitHub Actions CI or a fresh clone), those private corpus tests are skipped cleanly without failing the public suite.
- **Privacy Rule**: Never commit, stage, paste, or publish private `.ggb` files, student data, credentials, or tokens to GitHub or AI transcripts.

---

## 19. User Data Backup & Recovery Considerations

> **CRITICAL**: Cloning this GitHub repository restores **only application source code and documentation**. It does **NOT** restore browser-local user data or private fixtures.

- **IndexedDB & Local Library Limitations**:
  - Saved projects, Lesson Decks, revision snapshots, and crash recovery drafts live in the browser's `ThaiGeoStudioDB` IndexedDB storage.
  - IndexedDB is strictly **browser-specific, profile-specific, and origin-isolated** (data on `http://localhost:5173`, Vercel preview URLs, and `https://geocanvas-2d.vercel.app/` are completely separate).
  - Clearing browser site data, reinstalling the OS, or switching computers/browsers permanently erases Local Library data unless exported.
- **Recommended Backup Workflow**:
  - Periodically save important figures and Lesson Decks as portable **`.thaigeo`** and **`.thaigeodeck`** files to synced/backed-up storage (e.g., local drive backup, external drive, or private cloud storage outside Git).
  - To restore on a new machine or browser, open ThaiGeo Studio and import the `.thaigeo` / `.thaigeodeck` files via **File → Open** or **Batch Import**.

---

## 20. Initializing Future AI Sessions

At the start of every new AI session:

1. Read [AGENTS.md](../AGENTS.md), this file (`docs/AI_HANDOFF.md`), [docs/PHASE_STATUS.md](PHASE_STATUS.md), [ROADMAP.md](../ROADMAP.md), and [CHANGELOG.md](../CHANGELOG.md).
2. Run read-only Git checks (`git status`, `git branch --show-current`, `git rev-parse HEAD`, `git log -10 --oneline`, `git tag --list`) to confirm the live repository state.
3. Never assume access to previous chat sessions or overwrite uncommitted user work.
4. Use the copy-ready templates in [docs/AI_SESSION_PROMPTS.md](AI_SESSION_PROMPTS.md) for consistent session initialization, audits, phase execution, reviews, and release approvals.
