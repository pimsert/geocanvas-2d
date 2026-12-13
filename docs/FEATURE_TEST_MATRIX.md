# Feature-to-Test Traceability Matrix (v1.0.0-rc.1)

| Capability Area | Source Modules | Unit / Math Tests | Browser E2E Tests |
| :--- | :--- | :--- | :--- |
| **Core Geometry (13 kinds)** | `src/geometry/model/document.ts`, `src/tools/toolController.ts` | `documentAndStores.test.ts`, `phase2GraphAndTools.test.ts`, `phase2Invariants.test.ts`, `phase2Hardening.test.ts` | `phase1.spec.ts`, `phase2.spec.ts` |
| **Dynamic Constructions & Intersections** | `src/geometry/constructions/`, `src/geometry/evaluation/evaluator.ts` | `phase3Constructions.test.ts`, `phase3Theorems.test.ts` (540 scenarios), `phase3Hardening.test.ts` | `phase3.spec.ts` |
| **Algebra, Sliders, Functions, Conics & Commands** | `src/mathematics/expressionEngine.ts`, `src/mathematics/commandRegistry.ts` | `phase4Math.test.ts` (520 scenarios), `phase4ParserSecurity.test.ts`, `phase4Hardening.test.ts`, `phase7Robustness.test.ts` | `phase4.spec.ts` |
| **Persistence, `.thaigeo`, Recovery & Groups** | `src/persistence/`, `src/stores/projectStore.ts` | `phase5PersistenceSecurity.test.ts`, `phase5Hardening.test.ts` | `phase5.spec.ts` |
| **KaTeX, Dynamic Labels, Markers, Protocol & Export** | `src/mathematics/latexSafety.ts`, `src/export/` | `phase6AcademicExport.test.ts`, `phase6Hardening.test.ts`, `phase7ExportTypography.test.ts`, `phase7Hardening.test.ts` | `phase6.spec.ts`, `phase7Quality.spec.ts` |
| **Performance, Accessibility & Cross-Browser** | `vite.config.ts`, `src/app/App.tsx`, `src/components/QuickHelpModal.tsx`, `playwright.config.ts` | `phase7Benchmarks.test.ts`, `boardLifecycle.test.tsx` | `phase7Quality.spec.ts`, `phase8BrowserPerfAndA11y.spec.ts` (CI: Chromium, Firefox, WebKit) |
