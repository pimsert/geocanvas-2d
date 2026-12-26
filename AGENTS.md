# AGENTS.md — Engineering Rules & Governance for ThaiGeo Studio

This document is the authoritative engineering contract for all AI agents and human contributors working on **ThaiGeo Studio** (hosted in repository `pimsert/geocanvas-2d`). Every agent MUST read this file, `docs/AI_HANDOFF.md`, `docs/PHASE_STATUS.md`, `ROADMAP.md`, `CHANGELOG.md`, and relevant `docs/*.md` files before modifying code.

---

## 0. Mandatory Session Initialization & AI Continuity Protocol
At the beginning of every new AI session (regardless of AI provider, tool, or machine):
1. **Read Authoritative Docs First**: Read `AGENTS.md`, `docs/AI_HANDOFF.md`, `docs/PHASE_STATUS.md`, `ROADMAP.md`, and `CHANGELOG.md`.
2. **Verify Live Repository State**: Inspect the current Git branch (`git branch --show-current`), commit (`git rev-parse HEAD`), working tree (`git status`), and worktrees before proposing or making any changes.
3. **Identify Approved Scope**: Confirm the exact authorized development phase or task scope before editing any file.
4. **No Memory Assumptions**: Never assume access to previous AI conversations or rely on unverified session memory.
5. **Protect User Work**: Never overwrite, reset, or discard unrelated uncommitted changes.
6. **Maintain Handoff Continuity**: Update `docs/PHASE_STATUS.md` and `docs/AI_HANDOFF.md` whenever a phase is completed or the project baseline changes.
7. **Preserve Quality Gates & UAT**: Preserve all automated verification gates (`lint`, `typecheck`, `test`, `test:e2e`, `build`) and the Product Owner Manual UAT process.
8. **Release Authorization Gate**: Never merge into `main`, bump application version, create/modify release tags, or deploy to production without explicit Product Owner authorization.

---

## 1. Project Identity & Mission
- **Project**: ThaiGeo Studio
- **Goal**: A production-quality, independently developed, browser-based 2D Dynamic Geometry application inspired by GeoGebra Geometry, tailored for mathematics teachers, university lecturers, students, and researchers (Thai & English).
- **Non-goals (v1.0)**: No backend server, no user accounts, no embedded GeoGebra iframe, no copying of GeoGebra restricted assets, trademarks, or incompatible source code.

---

## 2. Architectural Invariants (Non-Negotiable)
1. **Single Source of Truth**: Maintain a serializable `GeometryDocument` (plain JSON-compatible TypeScript objects) as the sole persistent application state. **Never** store JSXGraph runtime instances in Zustand persistent state, undo/redo history, or `.thaigeo` files.
2. **Explicit Construction Definitions**: Every derived geometric object (midpoint, intersection, circumcircle, perpendicular line, etc.) MUST be defined by its construction type and parent IDs, and recomputed from its definition rather than stored as static coordinates.
3. **Engine Isolation**: All JSXGraph interactions MUST pass through the Geometry Engine Adapter (`src/geometry/adapters/jsxgraph/`). UI components must not directly manipulate JSXGraph internals.
4. **DAG Dependency Graph**: Constructions form a Directed Acyclic Graph (DAG). Cycles must be rejected before creation. Deletions must cascade cleanly and transactionally.
5. **Degeneracy & Undefined Safety**: Missing intersections, collinear 3-point circles, zero-radius circles, or parallel-line intersections MUST mark dependent objects as `undefined` without throwing uncaught exceptions or corrupting the document. When parents return to valid positions, dependents MUST recover automatically.
6. **No `eval` / `new Function`**: Mathematical expression parsing (Phase 4+) MUST use a safe AST parser with an explicit allowlist of functions and constants.

---

## 3. Mandatory Workflow & Git Rules
- **Phase Discipline**: Implement ONLY the currently approved phase. Never start the next phase or merge into `main` without explicit user approval.
- **Branch per Phase**: Every phase MUST be developed on its own branch:
  - Phase 0: `phase-0-architecture`
  - Phase 1: `phase-1-foundation`
  - Phase 2: `phase-2-core-geometry`
  - Phase 3: `phase-3-dynamic-construction`
  - Phase 4: `phase-4-advanced-mathematics`
  - Phase 5: `phase-5-project-management`
  - Phase 6: `phase-6-academic-export`
  - Phase 7: `phase-7-quality-performance`
  - Phase 8: `phase-8-production-release`
- **No Shortcuts**:
  - Never ship fake buttons, placeholder handlers, or mocked math as completed features.
  - Never replace previously working features without documented justification and regression tests.
  - Never force-push, bypass CI, commit secrets/credentials, or deploy untested code.
  - Never relax test assertions just to make failing tests pass.
- **Honest Reporting**: Always report actual command outputs, test results, known limitations, and unimplemented features. Update `docs/PHASE_STATUS.md` at the end of every phase.

---

## 4. Environment Notes (Windows PowerShell)
- If PowerShell script execution policy blocks `npm`, invoke `npm.cmd` and `npx.cmd` instead of `npm` / `npx`.
- Commit `package-lock.json` once Phase 1 initializes the Vite/React project.

---

## 5. Verification Checklist Before Finishing Any Phase
1. `npm.cmd run typecheck` (TypeScript strict mode) passes with 0 errors.
2. `npm.cmd run lint` passes with 0 errors.
3. `npm.cmd run test` (Vitest unit & mathematical invariant tests) passes.
4. `npm.cmd run test:e2e` (Playwright real browser tests) passes.
5. `npm.cmd run build` (Vite production build) succeeds.
6. Manual visual verification in browser (including dragging parent points to confirm dynamic updates).
7. `docs/PHASE_STATUS.md` updated.


## v1.3.0 Baseline & Guardrails
- Single authoritative version source: `package.json` → `src/version.ts` (`1.3.0`).
- Schema & format versions (distinct from application version): `GeometryDocument` schema `v10` (deterministic migrations `v1–v9 → v10`); `.thaigeo` `fileFormatVersion: 1`; `.thaigeodeck` `fileFormatVersion: 1`; IndexedDB `ThaiGeoStudioDB` `schemaVersion: 2`.
- Mandatory invariants: square Cartesian grid (`computeSharedSquareGridStep` / `syncSquareGrid`), recursive `resolveEffectiveShapeKind` for transformed-object interoperability, Hartley-normalized conic analysis in `conicThroughPoints.ts`, zero `eval`/`Function`, and preserved `THIRD_PARTY_NOTICES.md`.
