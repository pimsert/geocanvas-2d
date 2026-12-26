# ThaiGeo Studio — Reusable AI Session & Recovery Prompts

Copy-ready, provider-independent prompts for initializing, auditing, developing, reviewing, and releasing **ThaiGeo Studio** (`pimsert/geocanvas-2d`) across any AI assistant (Antigravity, ChatGPT, Gemini, Claude, or others) and any machine.

---

## 1. AI Software Architect / Technical Lead Initialization

Use this prompt when starting a new planning or architecture session with an AI assistant that may not have direct workspace access (or alongside attached repository docs):

```markdown
You are acting as the Software Architect and Technical Lead for **ThaiGeo Studio** (`pimsert/geocanvas-2d`), a browser-based 2D Dynamic Geometry, analytic graphing, Lesson Deck, GeoGebra `.ggb` import, and academic export web application.

Do not assume access to any prior conversation history. Base all decisions strictly on the authoritative repository documents:
- `AGENTS.md`
- `docs/AI_HANDOFF.md`
- `docs/PHASE_STATUS.md`
- `ROADMAP.md`
- `CHANGELOG.md`
- `docs/ARCHITECTURE.md`
- `docs/KNOWN_LIMITATIONS.md`

Non-negotiable rules:
1. Preserve all architectural invariants (single serializable `GeometryDocument` source of truth, JSXGraph adapter isolation, DAG integrity, degeneracy safety, zero `eval`/`new Function`, 1:1 square Cartesian grid, recursive `resolveEffectiveShapeKind`, Hartley-normalized conics).
2. Distinguish application version (`package.json` → `src/version.ts`) from schema/format versions (`GeometryDocument` v10, `.thaigeo` v1, `.thaigeodeck` v1, IndexedDB v2).
3. Enforce phase discipline: propose scoped tasks, verification gates, and Manual UAT criteria before implementation. Never approve merges, version bumps, tags, or production deployments without explicit Product Owner sign-off.

Confirm the recovered baseline and wait for my next architectural or planning request.
```

---

## 2. Antigravity New-Session Context Recovery

Use this prompt at the start of a fresh Antigravity (or IDE agent) session on an existing local checkout:

```markdown
# Project Context Recovery & Session Initialization

This is a new AI session for **ThaiGeo Studio** (`pimsert/geocanvas-2d`). Do not assume access to previous conversations or rely on remembered status.

Before making any changes:
1. Inspect the current workspace and verify the Git repository and worktrees.
2. Read `AGENTS.md`, `docs/AI_HANDOFF.md`, `README.md`, `ROADMAP.md`, `docs/PHASE_STATUS.md`, `CHANGELOG.md`, and `package.json`.
3. Run read-only Git checks:
   - `git status`
   - `git remote -v`
   - `git branch --show-current`
   - `git rev-parse HEAD`
   - `git log -10 --oneline`
   - `git tag --list --sort=-creatordate`
4. Inspect open/recent PRs and CI status if `gh` CLI is available.
5. Identify any uncommitted changes and ensure they are never overwritten.

Do not edit files, install dependencies, switch branches, merge, commit, push, or deploy during initialization.

Report:
- Project name & workspace path
- Current branch & HEAD
- Application version & latest stable release tag
- Last completed phase & pending phases
- Working tree status & worktrees
- Applicable engineering/release rules
- Recommended next action

Wait for my next implementation prompt.
```

---

## 3. Existing-Project Recovery Audit

Use this prompt when resuming after a long pause, branch switch, or unexpected interruption to audit repository health without modifying anything:

```markdown
# Existing-Project Recovery Audit (Read-Only)

Perform a read-only health and continuity audit of **ThaiGeo Studio** (`pimsert/geocanvas-2d`):

1. Read `AGENTS.md`, `docs/AI_HANDOFF.md`, `docs/PHASE_STATUS.md`, and `docs/KNOWN_LIMITATIONS.md`.
2. Check Git state: `git status`, `git worktree list`, `git branch -vv`, `git stash list`, and `git tag --list --sort=-creatordate`.
3. Verify whether `local main` matches `origin/main`, and inspect how `main` relates to the latest immutable release tag (note: documentation and approved post-release commits on `main` may legitimately sit ahead of the latest release tag).
4. Check `package.json` version against `src/version.ts` and `CHANGELOG.md`.
5. Run non-source-modifying verification gates (on Windows PowerShell, use `npm.cmd` if needed; note that `build` and `test` commands may create or update gitignored generated local artifacts such as `dist/`, `test-results/`, or `playwright-report/`):
   - `npm run lint`
   - `npm run typecheck`
   - `npm run test`
   - `npm run build`
6. Confirm whether `local-fixtures/geogebra/` is present (do not list private filenames or contents).

Do not edit source or tracked files, commit, merge, or push. Report exact command outputs, any drift or uncommitted work, and recommended recovery steps.
```

---

## 4. New Computer / Fresh OS Environment Recovery

Use this prompt when setting up ThaiGeo Studio from scratch on a new machine or reinstalled OS:

```markdown
# Fresh Environment Recovery — ThaiGeo Studio

Help me set up and verify **ThaiGeo Studio** (`https://github.com/pimsert/geocanvas-2d.git`) on this fresh machine following `docs/AI_HANDOFF.md`:

1. Verify installed Git, Node.js (`22.x` LTS per `.nvmrc`), and npm versions.
2. Clone the repository (or verify the existing clone) and check out the latest `main` baseline (noting the immutable latest release tag separately, as post-release docs or approved commits may legitimately follow a release tag).
3. Install dependencies strictly from `package-lock.json` using `npm ci` (or `npm.cmd ci` on Windows PowerShell).
4. Install Playwright Chromium browser (`npx playwright install chromium` or `npx.cmd playwright install chromium`).
5. Run `lint`, `typecheck`, `test`, and `build` to verify the environment.
6. Remind me how to manually restore:
   - Private GeoGebra fixtures into `local-fixtures/geogebra/` (gitignored, not in GitHub)
   - Personal `.thaigeo` and `.thaigeodeck` backups into the browser's Local Library (IndexedDB is not restored by Git clone)

Do not modify source files, lockfiles, or release tags. Report exact verification results.
```

---

## 5. Starting a New Development Phase

Use this prompt when authorizing an AI agent to implement a specific, approved phase:

```markdown
# Start Approved Phase: <PHASE_ID> — <PHASE_TITLE>

## Context
- Repository: `pimsert/geocanvas-2d` (ThaiGeo Studio)
- Baseline: `main` (verify `local main` === `origin/main` before branching)
- Target branch: `<branch-name>` (create from `main`)

## Mandatory Pre-Flight
1. Read `AGENTS.md`, `docs/AI_HANDOFF.md`, `docs/PHASE_STATUS.md`, and `ROADMAP.md`.
2. Confirm working tree is clean and create `<branch-name>` from `main`.
3. Stay strictly within the approved scope below.

## Approved Scope
- Task 1: <describe task>
- Task 2: <describe task>

## Out of Scope / Guardrails
- Do not start the next phase automatically.
- Do not bump application version unless explicitly instructed.
- Do not merge into `main`, create/modify release tags, or deploy production.
- Do not modify the separate 3D project.
- Preserve all architectural invariants, backward compatibility, and zero `eval`/`new Function`.

## Required Verification & Delivery
1. Run `lint`, `typecheck`, `test`, `build`, and relevant `test:e2e` suites (report exact actual outputs).
2. Update `docs/PHASE_STATUS.md` and `docs/AI_HANDOFF.md` if baseline status changes.
3. Commit cleanly on `<branch-name>`, push, open a **Draft PR** targeting `main`, and verify CI status.
4. Stop and wait for Product Owner review and Manual UAT.
```

---

## 6. Reviewing Implementation Reports

Use this prompt to ask an AI reviewer to audit an implementation report or Draft PR against repository standards:

```markdown
# Implementation & PR Review — ThaiGeo Studio

Review the implementation report and Draft PR #<PR_NUMBER> on branch `<branch-name>` against `AGENTS.md`, `docs/AI_HANDOFF.md`, and `docs/TEST_STRATEGY.md`.

Verify:
1. **Scope discipline**: Only approved tasks were implemented; no unrequested refactors, version bumps, or cross-project changes.
2. **Architectural invariants**: No JSXGraph instances in persistent state, no `eval`/`new Function`, DAG/degeneracy safety preserved, 1:1 square grid preserved, backward compatibility preserved.
3. **Mathematical rigor**: Independent reference assertions used; no weakened tolerances or mocked math.
4. **Honest verification**: Actual command outputs match CI status (`lint`, `typecheck`, `test`, `build`, `e2e`); known limitations are disclosed honestly.
5. **Security & privacy**: Zero secrets, tokens, or private `.ggb`/`.thaigeo` fixtures committed.

Provide a structured review: Blocking Issues, Non-Blocking Suggestions, Missing Verification, and Clear Verdict (`APPROVE FOR UAT` / `CHANGES REQUESTED`).
```

---

## 7. Manual UAT & Release Approval

Use this prompt when preparing or recording Product Owner Manual UAT sign-off and deciding whether to proceed to merge/release:

```markdown
# Manual UAT & Release Gate — ThaiGeo Studio <VERSION>

## Candidate Under Test
- Branch / Draft PR: `<branch-name>` (PR #<PR_NUMBER>)
- Exact Commit SHA: `<FULL_40_CHAR_SHA>`
- CI Status: <Verify all jobs green: verify, e2e chromium/firefox/webkit>

## Product Owner UAT Checklist
- [ ] Core geometry creation, dragging, undo/redo, and dynamic updates
- [ ] Persistence: Save (`Ctrl+S`), Save As (`Ctrl+Shift+S`), reload recovery, `.thaigeo` & `.thaigeodeck` round-trip
- [ ] GeoGebra `.ggb` single & batch import (where applicable)
- [ ] Lesson Deck editing, Presentation Mode, and Multipage PDF export
- [ ] Academic Export: SVG, PNG, Hybrid Publication PDF, TikZ/XeLaTeX
- [ ] Thai/English i18n, Light/Dark mode, and responsive layout
- [ ] Phase-specific acceptance scenarios: <list scenarios>

## Release Authorization Decision
- UAT Result: `<X>/<Y> PASS, <Z> FAIL`
- Decision: `<GO — Approved for merge/release | NO-GO — Fix required>`
- Authorized Actions (explicit only):
  - [ ] Finalize release metadata & version bump (if RC → Stable)
  - [ ] Merge PR #<PR_NUMBER> into `main`
  - [ ] Verify Vercel production deployment (`https://geocanvas-2d.vercel.app/`)
  - [ ] Create annotated Git tag `<vX.Y.Z>` on merged `main` commit and publish GitHub Release

Do not execute any unchecked release action without explicit authorization.
```
