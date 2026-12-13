# Portable Project File Format (`.thaigeo`)

Implemented in `src/persistence/projectFileFormat.ts`.

## Version Separation
- **Project File Format Version**: `fileFormatVersion: 1` (`format: "thaigeo.project"`)
- **GeometryDocument Schema Version**: `document.schemaVersion: 4` (deterministically migrates v1, v2, v3, v4)
- **IndexedDB Database Version**: `THAIGEO_DB_SCHEMA_VERSION = 1`

## Envelope Fields
- `format`: `"thaigeo.project"`
- `fileFormatVersion`: `1`
- `appVersion`: `"0.1.0"`
- `projectId`, `title`, `description`, `createdAt`, `updatedAt`, `revision`
- `viewSettings`: project-level viewport (`boundingBox`, `showAxes`, `showGrid`, `snapToGrid`, `gridStep`)
- `document`: canonicalized `GeometryDocument` v4 (stable IDs, construction definitions, parent references, styles, optional UI `groups`)

Global user preferences (`theme`, `locale`) are stored in IndexedDB `preferences` and are **not** forced by imported project files. Runtime JSXGraph handles, DOM elements, and transient overrides are never serialized.
