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


## v1.1.0 Rollback Plan (Preserving Stable `v1.0.0` + Sidebar Hotfix)
- **Current Production Baseline (`main`)**: `ee9c8badbbd990b628f470d832d313384ec9f9d8` (`v1.0.0` tag `b35cb8c2b9a24d2b8a29f0a936e65c4bfcd058dd` + sidebar-resize hotfix).
- **If a future `v1.1.0` production release requires rollback**:
  1. Instant traffic rollback via Vercel Dashboard → promote the previous known-good `ee9c8ba` Production deployment.
  2. Git rollback via non-destructive `git revert -m 1 <merge-sha>` on `main` (never `git reset --hard` or force-push).
  3. **User Data / IndexedDB Note**: Schema `v10` documents created in `v1.1.0` will not open in `v1.0.0` (which supports `<= v4`); users should keep `.thaigeo` backups before upgrading.
