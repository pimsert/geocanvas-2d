# Rollback Plan & Post-Release Recovery (Subphase 8J)

## 1. Instant Vercel Rollback (< 1 minute)
- In Vercel Dashboard → `geocanvas-2d` → **Deployments**, select the previous known-good Production deployment and click **Instant Rollback**.

## 2. Git Revert on `main`
- Because PR #9 uses a single merge commit into `main`, revert cleanly without rewriting history:
  ```bash
  git checkout main
  git pull origin main
  git revert -m 1 <merge-commit-sha>
  git push origin main
  ```
- Never force-push `main`.

## 3. IndexedDB & `.thaigeo` Compatibility Warning
- Rolling back application code **does not roll back** a user's browser IndexedDB schema version (`ThaiGeoStudioDB` currently `schemaVersion: 1`, `GeometryDocument` `schemaVersion: 4`, `.thaigeo` `fileFormatVersion: 1`).
- Future releases must avoid destructive IndexedDB migrations so users can always export `.thaigeo` backups safely.
- If a broken GitHub Release tag was published, mark it as deprecated/superseded and publish a patch release (`v1.0.1`) rather than silently force-moving `v1.0.0`.
