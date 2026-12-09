# LICENSE_AUDIT.md — Third-Party Licenses & IP Boundary Assessment

**Audit Date**: 2026-12-09 (Stage A Hardening)

## 1. Phase 1 Mutually Compatible Dependency Matrix (Verified via npm Registry)

| Package | Selected Version | SPDX License | Scope | Copyleft Risk |
| --- | --- | --- | --- | --- |
| `react` / `react-dom` | `19.3.1` | `MIT` | Runtime | None |
| `jsxgraph` | `1.14.4` | `MIT OR LGPL-3.0-or-later` | Runtime (**MIT elected**) | None |
| `zustand` | `5.1.0` | `MIT` | Runtime | None |
| `lucide-react` | `1.89.0` | `ISC` | Runtime | None |
| `zod` | `4.6.7` | `MIT` | Runtime | None |
| `vite` / `@vitejs/plugin-react` | `8.4.2` / `6.3.1` | `MIT` | Dev/Build | None |
| `tailwindcss` / `@tailwindcss/vite` | `4.3.5` | `MIT` | Dev/Build | None |
| `typescript` | `5.9.3` | `Apache-2.0` | Dev/Build | None |
| `eslint` / `@eslint/js` | `10.16.0` | `MIT` | Dev/Lint | None |
| `typescript-eslint` | `8.75.0` | `MIT` | Dev/Lint | None |
| `eslint-plugin-react-hooks` | `7.1.1` | `MIT` | Dev/Lint | None |
| `vitest` / `happy-dom` / `@testing-library/react` | `5.1.2` / `21.0.4` / `16.3.3` | `MIT` | Dev/Test | None |
| `@playwright/test` | `1.65.2` | `Apache-2.0` | Dev/E2E | None |

### Deferred Dependencies (Audited, Installed in Later Phases)
- `katex@0.19.1` (`MIT`) — Phase 4/6
- `dexie@4.4.7` (`Apache-2.0`) — Phase 5

### Transitive License Policy
- All direct dependencies use permissive OSI-approved licenses (`MIT`, `Apache-2.0`, `ISC`).
- After `npm ci` in Phase 1, transitive dependencies in `package-lock.json` are audited to ensure no unexpected GPL/AGPL runtime dependencies enter the browser bundle.
- Required copyright notices are preserved in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

---

## 2. GeoGebra IP Boundary Policy
- GeoGebra (`geogebra/geogebra`, `geogebra/integration`) is used **solely as a functional reference**.
- Never copy GeoGebra source code, icons, localization files, or trademarks, and never embed GeoGebra via iframe.
