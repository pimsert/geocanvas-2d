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


## v1.2.0 IndexedDB v1 -> v2 Compatibility & Safe Rollback Strategy
- **Upward Migration (v1 -> v2)**: Non-destructive Dexie v2 upgrade adds `decks` and `deckRecoveryDrafts` object stores while preserving 100% of existing `v1.1.0` `projects`, `snapshots`, `recoveryDrafts`, and `preferences` records intact (verified via isolated Dexie v1 -> v2 probe).
- **Downward Rollback Behavior (v2 -> v1)**: Verified empirically with Dexie `4.4.7`: `v1.1.0` (schema v1) opens an already-upgraded v2 database without throwing `VersionError` and without deleting or corrupting existing `projects` or `decks` records.
- **Recommended Strategy**: Prefer a **forward-fix patch (`v1.2.1`)** that keeps Dexie `version(2)` declared if a Lesson Deck defect is ever discovered; emergency Vercel rollback to `v1.1.0` (`ba170d5`) is also safe and non-destructive. Never delete or reset user IndexedDB databases.


## v1.3.0 Compatibility, Data Recovery & Rollback Plan (`v1.3.0-rc.1`)
- **Database & File Format Continuity**: `v1.3.0` retains `GeometryDocument` `schemaVersion: 10`, `.thaigeo` `fileFormatVersion: 1`, `.thaigeodeck` `fileFormatVersion: 1`, and IndexedDB `ThaiGeoStudioDB` `schemaVersion: 2`. Legacy `v1–v9` `.thaigeo` and `v1.2.0` `.thaigeodeck` files migrate in-memory on open without mutating originals on disk.
- **Emergency Rollback Steps (if a production issue occurs after future `v1.3.0` release)**:
  1. **Instant Rollback (< 1 min)**: In Vercel Dashboard → `geocanvas-2d` → Deployments, promote the previous known-good `v1.2.0` Production deployment.
  2. **Git Revert**: Run `git revert -m 1 <merge-commit-sha>` on `main` and push (never force-push `main`).
  3. **User Data Recovery**: Existing `v1.2.0` projects and decks in IndexedDB remain intact. Projects using new `v1.3.0` object kinds (`circular_arc`, `circular_sector`, `angle_three_points_cw`) or `presentationView` metadata should be backed up as `.thaigeo` / `.thaigeodeck` files before rolling back, as `v1.2.0` will reject unrecognized v1.3-only object kinds until a forward-fix `v1.3.1` is deployed.
