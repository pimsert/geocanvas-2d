# Autosave, Crash Recovery & Multi-Tab Coordination

- **Debounced Autosave**: Only meaningful persistent document revisions (`currentRevision > lastSavedRevision`) trigger debounced saves (`1800ms` for saved projects, `600ms` for recovery drafts). Pointermove events, dragging previews, and animation frames never trigger IndexedDB writes.
- **Revision-Aware Writes**: `saveCurrentProject` compares `currentRevision === targetRev` on completion so async writes never falsely mark newer edits as Saved.
- **Crash Recovery**: On app startup, `checkRecoveryDraft()` inspects `recoveryDrafts`, ignores stale drafts older than a newer saved revision, and displays `ProjectBanners` offering **Recover Draft** or **Discard**.
- **Multi-Tab Conflict Detection**: `BroadcastChannel('thaigeo-project-sync')` + optimistic `expectedRevision` checks in `ProjectRepository.saveProject` detect simultaneous edits to the same `projectId`, prevent silent last-writer-wins overwrites, and offer **Save As Copy** or **Reload Latest**.
- **Storage Failure Fallback**: Quota exceeded or unavailable IndexedDB surfaces an actionable banner with **Retry** and **Download .thaigeo**.
