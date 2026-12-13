# IndexedDB Database Schema (`src/persistence/database.ts`)

- **Database Name**: `ThaiGeoStudioDB`
- **Database Schema Version**: `1`

| Table | Primary Key & Indexes | Purpose |
| :--- | :--- | :--- |
| `projects` | `projectId, title, updatedAt, createdAt, revision` | Active saved projects with canonical `GeometryDocument` v4 and optimistic `revision` counter |
| `snapshots` | `++id, projectId, revision, createdAt` | Bounded revision snapshots (last 8 per project) written atomically alongside `projects` |
| `recoveryDrafts` | `projectId, baseRevision, updatedAt` | Per-project unsaved recovery drafts for crash recovery |
| `preferences` | `key` | Global user preferences (`theme`, `locale`) |
