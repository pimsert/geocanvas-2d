# ThaiGeo Studio

**ThaiGeo Studio** is an independently developed, browser-based 2D Dynamic Geometry application inspired by GeoGebra Geometry, designed for mathematics teachers, university lecturers, students, and researchers (Thai & English).

> **Current Status**: **Phase 2 (Core Geometry Tools)** completed & locally verified on branch `phase-2-core-geometry` (awaiting remote push authorization & approval before merge to `main`).  
> Phase 0 (`c205094`) and Phase 1 (`4b7d04b`) are locally verified; remote CI/Vercel verification is pending GitHub `workflow` OAuth scope.

## Planned Architecture & Tech Stack (v1.0)
- **Frontend**: React + TypeScript (strict) + Vite + Tailwind CSS + Lucide React
- **Geometry Engine**: JSXGraph (MIT / LGPL-3.0-or-later) behind an isolated Engine Adapter
- **State & Persistence**: Zustand (serializable Geometry Document as Single Source of Truth) + Dexie (IndexedDB) + Zod
- **Mathematics & Academic Export**: KaTeX, safe AST expression parser, SVG / PNG / PDF / TikZ-PGF export
- **Testing & CI/CD**: Vitest (unit & mathematical invariant tests), Playwright (E2E browser tests), GitHub Actions, Vercel

## Key Documentation
- [AGENTS.md](./AGENTS.md) — Engineering rules, architectural invariants, and phase workflow
- [ROADMAP.md](./ROADMAP.md) — Detailed 9-phase plan (Phases 0–8)
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Layered architecture, data flow, and repository structure
- [docs/GEOMETRY_MODEL.md](./docs/GEOMETRY_MODEL.md) — Geometry Document schema, DAG dependency model, and numerical tolerances
- [docs/ENGINE_DECISIONS.md](./docs/ENGINE_DECISIONS.md) — Tech stack decisions, JSXGraph adapter strategy, and alternatives
- [docs/TEST_STRATEGY.md](./docs/TEST_STRATEGY.md) — Mathematical verification, Playwright E2E, and regression policy
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — GitHub branching, GitHub Actions CI, and Vercel deployment guide
- [docs/LICENSE_AUDIT.md](./docs/LICENSE_AUDIT.md) — Third-party license audit and GeoGebra boundary policy
- [docs/PHASE_STATUS.md](./docs/PHASE_STATUS.md) — Live phase tracking and verification evidence

## Phase 0 Proof of Concept
An isolated JSXGraph Proof of Concept demonstrating a draggable triangle, dynamically updated circumcircle, and perpendicular line with real-time mathematical invariant checks is available in [poc/index.html](./poc/index.html).
