# ThaiGeo Studio (`v1.0.0`)

**ThaiGeo Studio** is an independently developed, 100% browser-based interactive 2D dynamic geometry, algebra, function plotting, and academic vector export application designed for mathematics educators, students, and researchers (Thai & English).

## Highlights
- **46 Tools · 41 Object Kinds · 36 Commands · 24 Interactive Demos**
- **Mathematical Core**: Unified DAG dependency graph, pure topological evaluator, fixed-slot intersection branch identity, scale-aware tolerances, and safe recursive-descent AST expression engine (zero `eval`/`Function`).
- **Persistence**: Dexie IndexedDB project library, debounced autosave, crash recovery drafts, multi-tab conflict detection, and validated `.thaigeo` v1 backup files.
- **Academic Export**: Standalone SVG, High-DPI PNG (`pHYs` DPI metadata), Pure Vector ASCII PDF (with pre-export warnings), Hybrid Publication PDF (100% vector geometry + 300 DPI Thai/LaTeX label patches), and TikZ/PGFPlots (`standalone_xelatex`).

## Quick Development Commands
```bash
npm ci
npm run dev          # Development server
npm run lint         # ESLint
npm run typecheck    # TypeScript strict check
npm run test         # Vitest (unit, math invariants & benchmarks)
npm run build        # Production build
npm run test:e2e     # Playwright Chromium E2E
npm run test:e2e:all # Playwright Chromium, Firefox & WebKit E2E
```

## Documentation
- **User Manuals**: [คู่มือภาษาไทย](docs/USER_MANUAL_TH.md) · [English User Manual](docs/USER_MANUAL_EN.md)
- **Quick Start**: [เริ่มต้นใช้งานด่วน (TH)](docs/QUICK_START_TH.md) · [Quick Start (EN)](docs/QUICK_START_EN.md)
- **Reference**: [Command Reference](docs/COMMAND_REFERENCE.md) · [24-Demo Gallery](docs/EXAMPLE_GALLERY.md)
- **Release & Operations**: [CHANGELOG](CHANGELOG.md) · [Integration Strategy](docs/INTEGRATION_STRATEGY.md) · [Production Deployment](docs/PRODUCTION_DEPLOYMENT.md) · [Rollback Plan](docs/ROLLBACK_PLAN.md) · [Third-Party Notices](THIRD_PARTY_NOTICES.md)

## License & Attribution
- **Project-Owned Code**: No open-source license has been granted for project-owned source code (repository visibility preserved as configured by the owner).
- **Third-Party Open-Source Libraries**: All required notices and licenses (JSXGraph, React, KaTeX, jsPDF, Dexie, Zod, Lucide, etc.) are preserved in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). No proprietary fonts are redistributed.
