# Feature-to-Test Traceability Matrix (v1.0.0)

| Capability Area | Source Modules | Unit / Math Tests | Browser E2E Tests |
| :--- | :--- | :--- | :--- |
| **Core Geometry (13 kinds)** | `src/geometry/model/document.ts`, `src/tools/toolController.ts` | `documentAndStores.test.ts`, `phase2GraphAndTools.test.ts`, `phase2Invariants.test.ts`, `phase2Hardening.test.ts` | `phase1.spec.ts`, `phase2.spec.ts` |
| **Dynamic Constructions & Intersections** | `src/geometry/constructions/`, `src/geometry/evaluation/evaluator.ts` | `phase3Constructions.test.ts`, `phase3Theorems.test.ts` (540 scenarios), `phase3Hardening.test.ts` | `phase3.spec.ts` |
| **Algebra, Sliders, Functions, Conics & Commands** | `src/mathematics/expressionEngine.ts`, `src/mathematics/commandRegistry.ts` | `phase4Math.test.ts` (520 scenarios), `phase4ParserSecurity.test.ts`, `phase4Hardening.test.ts`, `phase7Robustness.test.ts` | `phase4.spec.ts` |
| **Persistence, `.thaigeo`, Recovery & Groups** | `src/persistence/`, `src/stores/projectStore.ts` | `phase5PersistenceSecurity.test.ts`, `phase5Hardening.test.ts` | `phase5.spec.ts` |
| **KaTeX, Dynamic Labels, Markers, Protocol & Export** | `src/mathematics/latexSafety.ts`, `src/export/` | `phase6AcademicExport.test.ts`, `phase6Hardening.test.ts`, `phase7ExportTypography.test.ts`, `phase7Hardening.test.ts` | `phase6.spec.ts`, `phase7Quality.spec.ts` |
| **Performance, Accessibility & Cross-Browser** | `vite.config.ts`, `src/app/App.tsx`, `src/components/QuickHelpModal.tsx`, `playwright.config.ts` | `phase7Benchmarks.test.ts`, `boardLifecycle.test.tsx` | `phase7Quality.spec.ts`, `phase8BrowserPerfAndA11y.spec.ts` (CI: Chromium, Firefox, WebKit) |


## Phase A1–A6 Feature-to-Test Traceability Addendum (`v1.1.0-rc.1`)
| Capability | Implementation | Unit / Math Tests | Browser E2E Tests | Status |
| --- | --- | --- | --- | --- |
| General Conics (`Conic`, `ConicFeature`) | `generalConic.ts`, `quadraticPolynomial.ts` | `phaseA1GeneralConics.test.ts` (240 seeded), `phaseA1PersistenceAndExport.test.ts` | `phaseA1Conics.spec.ts` | Verified |
| Polar Curves & Polar Grids | `polar.ts`, `polarCurve.ts` | `phaseA2PolarMath.test.ts` (200 seeded), `phaseA2PersistenceAndExport.test.ts` | `phaseA2Polar.spec.ts` | Verified |
| General Implicit Curves | `implicitExpression.ts`, `marchingSquares.ts` | `phaseA3ImplicitCurves.test.ts` (160 seeded), `phaseA3PersistenceAndExport.test.ts` | `phaseA3Implicit.spec.ts` | Verified |
| Inequalities & Draggable LaTeX Labels | `inequalityExpression.ts`, `regionEngine.ts`, `labelEngine.ts` | `phaseA4RegionsAndLabels.test.ts` (120 seeded), `phaseA4PersistenceAndExport.test.ts` | `phaseA4LabelsAndRegions.spec.ts`, `phaseA6ReleaseAudit.spec.ts` | Verified |
| Numerical Calculus & Intersections | `src/mathematics/numerical/*` | `phaseA5NumericalCalculus.test.ts` (120 seeded), `phaseA6HardeningAudit.test.ts` | `phaseA5NumericalCalculus.spec.ts` | Verified |
| 5-Pt Conic & 4-Pt Rotated Parabola | `conicThroughPoints.ts` | `phaseA51UserFeedback.test.ts` (60 seeded), `phaseA6HardeningAudit.test.ts`, `phaseA51PersistenceAndExport.test.ts` | `phaseA51UserFeedback.spec.ts`, `phaseA6ReleaseAudit.spec.ts` | Verified |
| Transformed-Object Interoperability | `document.ts` (`resolveEffectiveShapeKind`), `toolController.ts`, `commandRegistry.ts`, `evaluator.ts` | `phaseA51UserFeedback.test.ts`, `phaseA6HardeningAudit.test.ts` | `phaseA51UserFeedback.spec.ts` | Verified |
| 12-Category Grouped Toolbar & Search | `Toolbar.tsx` | `boardLifecycle.test.tsx` | `phaseA51UserFeedback.spec.ts`, `phaseA6ReleaseAudit.spec.ts`, all historical E2E via `selectTool` | Verified |
| Square Cartesian Grid (Renderer & Exports) | `gridMetrics.ts`, `JSXGraphAdapter.ts`, `svg/pdf/tikzExporter.ts` | `phaseA51UserFeedback.test.ts`, `phaseA51PersistenceAndExport.test.ts` | `phaseA51UserFeedback.spec.ts`, `phaseA6ReleaseAudit.spec.ts` (8 viewports) | Verified |

| Adaptive Smooth Conics (A6.1A) | `generalConic.ts` (`adaptiveSampleParametric`), `tikzExporter.ts` | `phaseA61SmoothConicsAndLabels.test.ts` (`<0.5px` chord error) | `phaseA61UatCorrections.spec.ts` | Verified |
| Simplified Single-Field Label UX & Export Fidelity (A6.1B–F) | `labelEngine.ts` (`inferDisplayLabelMode`), `MathematicalLabelEditor.tsx`, `PropertiesInspector.tsx`, `exportScene.ts`, `pdfExporter.ts` | `phaseA61SmoothConicsAndLabels.test.ts` | `phaseA61UatCorrections.spec.ts` (`B'` → `$\frac{A}{B}$`) | Verified |


| Phase A6.2 | MathJax SVG export (10 formulas), Dynamic values, Color inheritance, Leader lines, Geometry stroke styles, TikZ Thai fallback, Save UX clarity | `tests/mathematics/phaseA62DynamicLabelsAndExport.test.ts`, `tests/e2e/phaseA62ExportFidelityAndDynamicLabels.spec.ts` | Implemented & Verified (`1.1.0-rc.3`) |


## v1.3.0-rc.1 Feature-to-Test Traceability Addendum (Phases A2.1–A6)
| Capability | Implementation | Unit / Math Tests | Browser E2E Tests | Status |
| --- | --- | --- | --- | --- |
| GeoGebra `.ggb` Import, Fidelity & Axis/Transform/Arc/Sector Support | `src/persistence/geogebra/{archive,xml,importer}.ts`, `circularArc.ts` | `geogebraImport.test.ts` (338/338 core), private 27-file suite (1,059/1,059) | `geogebraImport.spec.ts`, `phaseA5GeoGebraImport.spec.ts` | Verified |
| Separate Workspaces, Unified Save / Save As & Batch Import | `uiStore.ts`, `unifiedSave.ts`, `batchImporter.ts`, `UnifiedSaveModal.tsx`, `BatchImportModal.tsx` | `phaseA3WorkspaceAndSave.test.ts`, `phaseA42PresentationAndSave.test.ts` | `phaseA3WorkspaceAndSave.spec.ts`, `phaseA4BatchImport.spec.ts`, `phaseA42PresentationAndSave.spec.ts` | Verified |
| Minimal Workspace, Horizontal Filmstrip, Presentation Views & Live Thumbnails | `DeckSlideRail.tsx`, `DeckPresentationBar.tsx`, `deckStore.ts`, `GeometryBoard.tsx` | `phaseA43FilmstripAndLayout.test.ts`, `phaseA46WorkspaceAndPresentationFixes.test.ts`, `phaseA47PolishAndPolygonEdges.test.ts` | `phaseA43MinimalWorkspace.spec.ts`, `phaseA46WorkspaceAndPresentationFixes.spec.ts`, `phaseA47PolishAndPolygonEdges.spec.ts` | Verified |
| Context Menu, On-Demand Inspector, LaTeX Labels & Bulk Selection | `ObjectContextMenu.tsx`, `PropertiesInspector.tsx`, `JSXGraphAdapter.ts` | `phaseA44ContextMenuAndInspector.test.ts`, `phaseA45LabelsAndBulkSelection.test.ts` | `phaseA44ContextMenuAndInspector.spec.ts`, `phaseA45LabelsAndBulkSelection.spec.ts` | Verified |
| Polygon Edge References & Boundary Intersections | `evaluator.ts`, `intersections.ts`, `toolController.ts`, `commandRegistry.ts` | `phaseA47PolishAndPolygonEdges.test.ts` | `phaseA47PolishAndPolygonEdges.spec.ts` | Verified |
| Right-Angle Markers, ToolParameterDialog, Dynamic Radius & Angle Given Size | `ToolParameterDialog.tsx`, `parameterConstructions.ts`, `JSXGraphAdapter.ts`, `exportScene.ts` | `phaseA51NativeParameters.test.ts` | `phaseA51NativeConstruction.spec.ts` | Verified |
| Reflex/Directed Angles, Segment Given Length, Native Arc/Sector/Compass, Center | `document.ts`, `evaluator.ts`, `toolController.ts`, `commandRegistry.ts` | `phaseA52EssentialTools.test.ts` | `phaseA52EssentialTools.spec.ts` | Verified |
| Implicit Curve Accuracy, Constrained Arc/Sector Endpoint & Midpoint/Center | `implicitContour.ts`, `evaluator.ts`, `toolController.ts`, `Toolbar.tsx` | `phaseA53BugFixes.test.ts`, `phaseA3ImplicitCurves.test.ts` (160 seeded) | `phaseA53BugFixes.spec.ts` | Verified |
| Right-Click to Select/Move, Escape Ordering & Arc/Sector Measurement Verification | `src/tools/toolSession.ts`, `GeometryBoard.tsx`, `App.tsx`, `commandRegistry.ts` | `phaseA54WorkflowAndMeasurements.test.ts` | `phaseA54WorkflowAndMeasurements.spec.ts` | Verified |
| Release Candidate Audit (Degeneracies, Migrations, XSS Sanitization, Export, Perf) | Full pipeline | `phaseA6ReleaseAuditV13.test.ts`, `phase7Benchmarks.test.ts` | Full Cross-Browser CI (Chromium, Firefox, WebKit) | Verified |
