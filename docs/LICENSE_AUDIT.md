# LICENSE_AUDIT.md — Third-Party Licenses & IP Boundary Assessment

**Audit Date**: 2026-12-09 (Phase 0)

## 1. Core Dependencies License Matrix (Verified via npm Registry)

| Package | Audited Version | SPDX License | Commercial & Academic Use | Copyleft Risk |
| --- | --- | --- | --- | --- |
| `react` / `react-dom` | `19.3.1` | `MIT` | Allowed | None |
| `typescript` | `7.0.2` | `Apache-2.0` | Allowed | None |
| `vite` | `8.4.2` | `MIT` | Allowed | None |
| `jsxgraph` | `1.14.4` | `MIT OR LGPL-3.0-or-later` | Allowed (**we elect MIT**) | None (under MIT election) |
| `zustand` | `5.1.0` | `MIT` | Allowed | None |
| `tailwindcss` | `4.3.5` | `MIT` | Allowed | None |
| `lucide-react` | `1.89.0` | `ISC` | Allowed | None |
| `katex` | `0.19.1` | `MIT` | Allowed | None |
| `dexie` | `4.4.7` | `Apache-2.0` | Allowed | None |
| `zod` | `4.6.7` | `MIT` | Allowed | None |
| `vitest` | `5.1.2` | `MIT` | Allowed (dev) | None |
| `@playwright/test` | `1.65.2` | `Apache-2.0` | Allowed (dev) | None |

**Verdict**: 100% permissive OSI-approved licenses (`MIT`, `Apache-2.0`, `ISC`). Fully compatible with both open-source academic distribution and future commercial/institutional publishing.

---

## 2. Reference Repositories & GeoGebra IP Boundary Policy

| Reference | URL | Usage Policy |
| --- | --- | --- |
| **JSXGraph** | https://github.com/jsxgraph/jsxgraph & https://jsxgraph.org/docs/ | Primary geometry engine dependency, used under the **MIT License**. Retain MIT copyright notice in final release notices. |
| **GeoGebra** | https://github.com/geogebra/geogebra & https://github.com/geogebra/integration | **Functional reference ONLY.** GeoGebra distributes installers/assets under a Non-Commercial License Agreement alongside GPL/EUPL source components. |

### Strict Compliance Rules
- **NEVER** copy source code, icons, localization/translation files, branding, or trademarks from GeoGebra repositories.
- **NEVER** embed GeoGebra via `iframe` or load GeoGebra CDN binaries (`deployggb.js`).
- All UI icons, Thai/English localization strings, documentation, and architecture in ThaiGeo Studio are authored independently.
- Export libraries evaluated in Phase 6 (e.g., `jspdf` / `svg2pdf.js`) MUST undergo an identical license audit before installation.
