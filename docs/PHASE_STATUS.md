# ThaiGeo Studio — Phase Status

| Phase | Branch | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Phase 0** | `phase-0-architecture` | Complete (PR #1 Draft) | Hardened PoC, tolerances, licenses |
| **Phase 1** | `phase-1-foundation` | Complete (PR #2 Draft, CI Green, Preview Ready) | React/TS/Vite/JSXGraph foundation |
| **Phase 2** | `phase-2-core-geometry` | Complete (PR #3 Draft, CI Green, Preview Ready) | 13 core object kinds, DAG, ToolController |
| **Phase 3** | `phase-3-dynamic-construction` | Complete (PR #4 Draft, CI Green, Preview Ready) | Intersections, derived constructions, 540 math scenarios |
| **Phase 4** | `phase-4-advanced-mathematics` | Complete (PR #5 Draft, CI Green, Preview Ready) | Measurements, transforms, sliders, AST, conics, 520 scenarios |
| **Phase 5** | `phase-5-project-management` | Complete (PR #6 Draft, CI Green, Preview Ready) | `.thaigeo` v1, Dexie IndexedDB, autosave/recovery, groups |
| **Phase 6** | `phase-6-academic-export` | Complete & Hardened (`b9f717b`, PR #7 Draft) | KaTeX, 4 markers, Protocol playback, SVG/PNG/PDF/TikZ |
| **Phase 7** | `phase-7-quality-performance` | Complete & Hardened (`71ba320`, PR #8 Draft) | Hybrid PDF, 8/8 XeLaTeX, -89% entry bundle, 2,000-obj benchmarks |
| **Phase 8 (Stage A)** | `phase-8-production-release` | **Approved (`9bc37a4`, RC `1.0.0-rc.1`)** | Chromium/Firefox/WebKit 24/24, browser FPS bench, TH/EN manuals |
| **Phase 8 (Stage B1)** | `phase-8-production-release` | **Final `1.0.0` Prepared (PR #9 Draft → `main`)** | Version `1.0.0`, no OSS license added per owner, awaiting final SHA approval |
| **Phase 8 (Stage B2)** | *(Pending Final SHA Approval)* | Not Executed | Merge to `main`, Production deploy, `v1.0.0` release tag |

| **v1.3 Import Preview** | `feat/v1.3-ggb-import` | Beta — Phase A2.1–A5.4 complete (`v1.3.0-beta.5`) | A2.1–A5.3 verified (27/27 real corpus 1,059/1,059 + 6-file core 338/338); **Phase A5.4 (`v1.3.0-beta.5`)**: Context-aware Right-click to cancel construction & switch to Select/Move (`toolSession.ts`) with consistent Escape ordering, plus verified Arc Length (`L = rθ`), Sector Area (`½r²θ`), and Sector Perimeter (`2r + rθ`) across Canvas Tools, `ArcLength(arc)` / `Perimeter` / `Area` Command Bar, dynamic dragging, Save/Load, and Export |
