# Project Import Security (`src/persistence/projectFileFormat.ts`)

Every imported `.thaigeo` or legacy `GeometryDocument` file is treated as untrusted input and must pass all checks **before** touching the active document:

1. **File Size Limit**: Rejects files > `5 MB` (`MAX_PROJECT_FILE_BYTES`).
2. **Prototype Pollution Guard**: Recursively rejects `__proto__`, `constructor`, and `prototype` keys anywhere in the JSON tree.
3. **Version Guard**: Deterministically migrates v1/v2/v3/v4 documents; rejects unknown future `fileFormatVersion > 1` or `schemaVersion > 4` with an actionable error.
4. **Object Count Limit**: Rejects documents with > `2,000` objects (`MAX_OBJECTS_PER_DOCUMENT`).
5. **Strict Zod + DAG Validation**: Validates every discriminated object union, finite numeric values, parent references, and acyclicity (`validateDocumentGraph`).
6. **AST Re-Validation**: Re-parses every expression string through `parseExpression` enforcing `EXPR_LIMITS` (zero `eval`, `new Function`, or JessieCode reachability).
7. **Filename Sanitization**: `sanitizeProjectFilename` strips path separators and control characters before browser downloads.
