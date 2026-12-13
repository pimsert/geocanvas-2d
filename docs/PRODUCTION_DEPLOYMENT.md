# Production Deployment Plan — Stage B (Not Yet Executed)

> **Authorization Gate**: Execute ONLY after explicit owner approval of the exact Release Candidate commit SHA and repository `LICENSE` choice.

## 1. Pre-Merge Verification (Subphase 8G)
1. Confirm exact approved RC commit SHA on `phase-8-production-release` and current `main` SHA.
2. Confirm all GitHub Actions jobs (`verify`, `e2e (chromium)`, `e2e (firefox)`, `e2e (webkit)`) are **SUCCESS**.
3. Merge PR #9 (`phase-8-production-release` → `main`) via **merge commit** (no force-push, no branch deletion).

## 2. Production Vercel Deployment (Subphase 8H)
1. Verify Vercel project `geocanvas-2d` production branch is `main`, Framework `Vite`, Install `npm ci`, Build `npm run build`, Output `dist`, Node `22.x`.
2. Wait for Production deployment to reach `READY` on the production URL.
3. Verify HTTP response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`).
4. Run full post-deployment smoke test on Production origin (create/drag geometry, save to IndexedDB, reload, `.thaigeo` download/import, SVG/PNG/Hybrid PDF/TikZ export).

## 3. Important User Data Notice (IndexedDB Origin Isolation)
- Browser IndexedDB storage is strictly isolated per origin. Projects saved on a Vercel **Preview URL** (`*.vercel.app`) will **NOT** automatically migrate to the **Production URL**.
- Users with projects on a preview URL must export `.thaigeo` files from the preview origin and import them into the production origin.

## 4. Final GitHub Release `v1.0.0` (Subphase 8I)
1. Bump version from `1.0.0-rc.1` → `1.0.0` in `src/version.ts`, `package.json`, and `package-lock.json` on an approved final release commit.
2. Verify CI green on `main`, tag `v1.0.0` on that exact commit, and publish GitHub Release with finalized `docs/RELEASE_NOTES_1.0.0.md`.
