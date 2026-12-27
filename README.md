# ThaiGeo Studio (`v1.3.0`)

**ThaiGeo Studio** is an independently developed, 100% browser-based interactive 2D dynamic geometry, analytic conic, polar/implicit graphing, inequality region, numerical calculus, and academic vector export application designed for mathematics educators, students, and researchers (Thai & English).

## Highlights
- **61 Active Toolbar Tools (12 Categorized Groups) · 54 Object Kinds · 64 Named Commands (+2 Aliases = 66 Catalog Entries) · 82 Interactive Demos** *(post-`v1.3.0` `main` baseline; immutable `v1.3.0` release tag shipped 79 demos)*
- **Dual Workspaces & GeoGebra Import (`v1.3.0`)**: Dedicated **Geometry Studio** (`.thaigeo`) and **Lesson Deck Studio** (`.thaigeodeck`) workspaces, reviewed dynamic `.ggb` importer & multi-file batch import, standard Save (`Ctrl+S`) / Save As (`Ctrl+Shift+S`), polygon edge references, `ToolParameterDialog`, native Arc/Sector/Compass/Reflex & Directed Angle tools, automatic right-angle markers, right-click to Select/Move, and Presentation View Consistency (`Auto Fit`, `Saved View`, `Uniform Scale`).
- **Mathematical Core**: Unified DAG dependency graph, pure topological evaluator, general rotated conics (`Conic`, `ConicThrough5`, `ParabolaThrough4`), polar & implicit curves, Boolean inequality regions, numerical calculus, transformed-object interoperability, and safe recursive-descent AST expression engine (zero `eval`/`Function`).
- **Coordinate System**: Strictly square Cartesian grid (`gridStepX === gridStepY`, `1:1` isotropic scaling) across zoom, pan, resize, sidebar collapse/expand, mobile viewports, and academic exports.
- **Persistence**: `GeometryDocument` schema `v10` (with deterministic `v1–v9 → v10` migrations), Dexie IndexedDB project library, debounced autosave, crash recovery drafts, multi-tab conflict detection, and validated `.thaigeo` v1 backup files.
- **Academic Export**: Standalone SVG, High-DPI PNG (`pHYs` DPI metadata), Pure Vector ASCII PDF, Hybrid Publication PDF, and TikZ/PGFPlots (`standalone_xelatex`, verified 35/35 with `xelatex -no-shell-escape -halt-on-error`).

## Quick Development Commands
```bash
npm ci
npm run dev          # Development server
npm run lint         # ESLint
npm run typecheck    # TypeScript strict check
npm run test         # Vitest (unit, math invariants & benchmarks)
npm run build        # Production build
npm run test:e2e     # Playwright Chromium E2E
npm run test:e2e:all # Playwright Chromium, Firefox & WebKit E2E
```

## Documentation
- **User Manuals**: [คู่มือภาษาไทย](docs/USER_MANUAL_TH.md) · [English User Manual](docs/USER_MANUAL_EN.md)
- **Quick Start**: [เริ่มต้นใช้งานด่วน (TH)](docs/QUICK_START_TH.md) · [Quick Start (EN)](docs/QUICK_START_EN.md)
- **Reference**: [Command Reference](docs/COMMAND_REFERENCE.md) · [82-Demo Gallery](docs/EXAMPLE_GALLERY.md) · [Tool Coverage Matrix](docs/GEOMETRY_TOOL_COVERAGE_MATRIX.md)
- **AI Handoff & Continuity**: [AI Handoff Guide](docs/AI_HANDOFF.md) · [AI Session Prompts](docs/AI_SESSION_PROMPTS.md) · [Engineering Rules (AGENTS.md)](AGENTS.md)
- **Release & Operations**: [CHANGELOG](CHANGELOG.md) · [Phase Status](docs/PHASE_STATUS.md) · [Roadmap](ROADMAP.md) · [Production Deployment](docs/PRODUCTION_DEPLOYMENT.md) · [Rollback Plan](docs/ROLLBACK_PLAN.md) · [Third-Party Notices](THIRD_PARTY_NOTICES.md)

## Project Status & Roadmap Summary
- **Phase A7 (Completed)**: Official Production Release **`v1.3.0`** (immutable release commit `2bf3cc7`, tag `v1.3.0`, deployed at https://geocanvas-2d.vercel.app/).
- **Phase A7.1 (Completed)**: AI Handoff & Project Continuity (documentation-only; advances `main` development baseline ahead of the immutable `v1.3.0` release commit without changing application version or code).
- **Phase A8 (Next Planned Phase)**: Thai/English Online User Manual & Learning Examples.
- **`v1.4+` (Deferred)**: Advanced Geometry Tools (see [ROADMAP.md](ROADMAP.md) and [Tool Coverage Matrix](docs/GEOMETRY_TOOL_COVERAGE_MATRIX.md)).

## License & Attribution
- **Project-Owned Code**: No open-source license has been granted for project-owned source code (repository visibility preserved as configured by the owner).
- **Third-Party Open-Source Libraries**: All required notices and licenses (JSXGraph, React, KaTeX, jsPDF, Dexie, Zod, Lucide, etc.) are preserved in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). No proprietary fonts are redistributed.
