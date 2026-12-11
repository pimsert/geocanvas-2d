# Persistence Architecture & IndexedDB Design

- **Database Engine**: `dexie@4.4.7` (Apache-2.0) over browser-native IndexedDB (`ThaiGeoStudioDB`).
- **Repository Service**: `src/persistence/projectRepository.ts` (`ProjectRepository`) isolates all database transactions from React UI components and returns typed `RepoResult<T>` values (`not_found`, `revision_conflict`, `quota_exceeded`, `storage_unavailable`, `corrupted_record`).
- **Store Layer**: `src/stores/projectStore.ts` tracks active project metadata, `currentRevision`, `lastSavedRevision`, `dbRevision`, `saveStatus`, `recoveryDraft`, and `conflict`.
- **Origin Limitation**: Browser-local IndexedDB is strictly scoped per origin (scheme + host + port). Different Vercel Preview deployment URLs do not share IndexedDB state; `.thaigeo` downloads provide portable backups.
