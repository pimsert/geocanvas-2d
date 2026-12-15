# DEPLOYMENT.md — GitHub Workflow, CI & Vercel Deployment

## 1. Repository & Hosting Topology
- **GitHub Repository**: `https://github.com/pimsert/geocanvas-2d`
- **Production Hosting**: Vercel (`https://geocanvas-2d.vercel.app`)
- **Backend / Secrets**: None required for v1.0 (100% client-side execution).

---

## 2. Branching & Release Workflow
1. `main` is the protected production branch deployed automatically by Vercel.
2. Each phase is built on a dedicated branch (`phase-0-architecture`, `phase-1-foundation`, ..., `phase-8-production-release`).
3. Every phase branch opens a Pull Request to `main`, triggering:
   - **GitHub Actions CI** (`.github/workflows/ci.yml`, introduced in Phase 1): `npm ci` → `lint` → `typecheck` → `test` (Vitest) → `test:e2e` (Playwright) → `build`.
   - **Vercel Preview Deployment**: Automatic unique preview URL per PR for interactive browser verification before merging.
4. Merging into `main` requires explicit user approval after independent verification.

---

## 3. Vercel Project Configuration (Phase 1+ Vite App)

| Setting | Phase 0 (Current v0 Static on `main`) | Phase 1+ (Vite + React + TS) |
| --- | --- | --- |
| **Framework Preset** | Other | `Vite` |
| **Root Directory** | `./` | `./` |
| **Install Command** | *(none)* | `npm ci` |
| **Build Command** | *(none)* | `npm run build` |
| **Output Directory** | `./` | `dist` |
| **Production Branch** | `main` | `main` |
| **Environment Variables** | None | None (v1.0) |

> **Important Transition Note**: When Phase 1 merges into `main`, update the Vercel project's **Framework Preset** to `Vite` (or include `vercel.json` specifying `buildCommand` and `outputDirectory: "dist"`) so Vercel builds and serves the compiled Vite bundle cleanly.

---

## 4. Local Development Commands (Windows PowerShell)
- If PowerShell execution policy blocks `npm.ps1`, use `npm.cmd` and `npx.cmd`.
- Standard commands (starting Phase 1):
  - `npm.cmd ci` — clean install from lockfile
  - `npm.cmd run dev` — local Vite dev server
  - `npm.cmd run typecheck` — strict TypeScript check
  - `npm.cmd run lint` — ESLint check
  - `npm.cmd run test` — Vitest unit & math invariant tests
  - `npm.cmd run test:e2e` — Playwright E2E tests
  - `npm.cmd run build` — production build (`dist/`)


## v1.1.0-rc.1 Local Preview & Vercel Trigger Policy
- **Local Preview**:
  ```bash
  git checkout feat/v1.1-a6-release-candidate
  npm ci
  npm run build
  npx vite preview --port 4173
  ```
  Then open `http://localhost:4173` in your browser.
- **Vercel Preview**: Pushing `feat/v1.1-a6-release-candidate` triggers an isolated Vercel Preview deployment without modifying Production (`https://geocanvas-2d.vercel.app`, which tracks `main` only).
