# ThaiGeo Studio — Phase A8 Online Manual & Learning Examples Content Specification

- **Version Applicability**: ThaiGeo Studio `v1.3.0` (`main` baseline `13669bc8111e455f63e395d79c0591023a7978a0`; immutable release commit `2bf3cc777bda94b9c1bfb23c433cc2ee6d4b92f1`)
- **Phase**: A8.1 — Authoritative Markdown Manual & Reference Modernization (Documentation-Only)
- **Status**: Proposed Specification & Canonical Baseline for A8.2–A8.4 Review

---

## 1. Canonical Documentation Policy

1. **Markdown as Canonical Baseline**: [USER_MANUAL_TH.md](USER_MANUAL_TH.md) and [USER_MANUAL_EN.md](USER_MANUAL_EN.md), together with [QUICK_START_TH.md](QUICK_START_TH.md), [QUICK_START_EN.md](QUICK_START_EN.md), [COMMAND_REFERENCE.md](COMMAND_REFERENCE.md), [KEYBOARD_SHORTCUTS.md](KEYBOARD_SHORTCUTS.md), and [EXAMPLE_GALLERY.md](EXAMPLE_GALLERY.md), serve as the single canonical user-facing documentation baseline.
2. **No Duplicate TypeScript Prose in A8.1**: No independently maintained manual prose, Markdown parser, content generator, or Online Manual UI is created during A8.1.
3. **Strict Implementation Truthfulness**: Every documented tool, command, shortcut, export option, and limitation MUST trace to live code in `src/` on `v1.3.0`. Deferred `v1.4+` features (see [GEOMETRY_TOOL_COVERAGE_MATRIX.md](GEOMETRY_TOOL_COVERAGE_MATRIX.md)) MUST NOT be advertised as implemented.
4. **Historical Records Preserved**: Detailed phase/RC evolution remains in [../CHANGELOG.md](../CHANGELOG.md) and [PHASE_STATUS.md](PHASE_STATUS.md); user-facing manuals present a clean, unified `v1.3.0` guide without fragmented RC addenda.
5. **Exact vs. Approximate Distinction**: Exact algebraic/geometric constructions and formulas (`L = rθ`, `A = ½r²θ`, `P = 2r + rθ`, Euler line `GH = 2·OG`) MUST be clearly distinguished from finite-budget numerical approximations (`Integral`, `AreaBetween`, `PolarArea`, `RegionArea`, `DerivativeAt`, `NumericalIntersect`, Marching Squares `Implicit`).

---

## 2. Stable Section Identifiers & Matching Hierarchy

Both [USER_MANUAL_TH.md](USER_MANUAL_TH.md) and [USER_MANUAL_EN.md](USER_MANUAL_EN.md) MUST use identical top-level section order and stable language-independent anchor IDs (`{#sec-...}` / `id="sec-..."`) so future A8.2 deep-links, table-of-contents navigation, and parity tests can map TH ↔ EN 1:1 without brittle heading-text matching:

| # | Stable Section ID | Thai Heading | English Heading |
| :---: | :--- | :--- | :--- |
| 1 | `sec-getting-started` | เริ่มต้นใช้งาน | Getting Started |
| 2 | `sec-workspaces` | Geometry Studio และพื้นที่ทำงานแบบคู่ (Dual Workspaces) | Geometry Studio & Dual Workspaces |
| 3 | `sec-basic-geometry` | การสร้างเรขาคณิตพื้นฐาน | Basic Geometry Construction |
| 4 | `sec-advanced-tools` | เครื่องมือเรขาคณิตเชิงพลวัตขั้นสูง | Advanced Native Geometry Tools |
| 5 | `sec-labels-selection` | ป้ายกำกับ สไตล์ และการเลือกหลายวัตถุ | Labels, Styling & Multi-Selection |
| 6 | `sec-graphing-calculus` | การเขียนกราฟคณิตศาสตร์และแคลคูลัสเชิงตัวเลข | Mathematical Graphing & Numerical Calculus |
| 7 | `sec-lesson-deck` | Lesson Deck Studio (ชุดสื่อการสอนแบบโต้ตอบ) | Lesson Deck Studio |
| 8 | `sec-presentation` | โหมดนำเสนอหน้าชั้นเรียน | Classroom Presentation Mode |
| 9 | `sec-geogebra-import` | การนำเข้าไฟล์ GeoGebra (`.ggb`) และ Batch Import | GeoGebra Import & Batch Import |
| 10 | `sec-save-recovery` | การบันทึก การสำรองข้อมูล และการกู้คืน | Saving, Backups & Recovery |
| 11 | `sec-academic-export` | การส่งออกภาพวิชาการและสิ่งพิมพ์ | Academic & Publication Export |
| 12 | `sec-shortcuts-gestures` | คีย์ลัดและท่าทางบนกระดาน | Keyboard Shortcuts & Canvas Gestures |
| 13 | `sec-limitations-faq` | ข้อจำกัดที่ทราบและคำถามที่พบบ่อย | Known Limitations & FAQ |

---

## 3. Thai / English Terminology Glossary

Aligned with `src/i18n/messages.ts`, `src/components/Toolbar.tsx`, and Thai mathematics education conventions:

| English Term | Canonical Thai Term | Context / Notes |
| :--- | :--- | :--- |
| Geometry Studio | Geometry Studio (สตูดิโอเรขาคณิต) | Standalone `.thaigeo` workspace |
| Lesson Deck Studio | Lesson Deck Studio (สตูดิโอชุดสื่อการสอน) | Multi-slide `.thaigeodeck` workspace |
| Select / Move | เลือก / ลาก | Default interaction tool (`select`) |
| Free Point | จุดอิสระ | Independent draggable point (`free_point`) |
| Point on Object | จุดบนวัตถุ | Constrained draggable point (`point_on_object`) |
| Midpoint / Center | จุดกึ่งกลาง / จุดศูนย์กลาง | Midpoint of 2 points/segment/edge or Circle/Conic center |
| Perpendicular Line | เส้นตั้งฉาก | Supports lines, segments, rays, polygon edges (supporting line) |
| Parallel Line | เส้นขนาน | Supports lines, segments, rays, polygon edges |
| Perpendicular Bisector | เส้นแบ่งครึ่งตั้งฉาก | 2 points, segment, or polygon edge |
| Angle Bisector (Internal / External) | เส้นแบ่งครึ่งมุม (ภายใน / ภายนอก) | 3 points |
| Orthogonal Projection | ภาพฉายตั้งฉาก | Point onto linear object or polygon supporting line |
| Segment with Given Length | ส่วนของเส้นตรงตามความยาว | Uses `ToolParameterDialog` (`segment_given_length`) |
| Angle with Given Size | มุมตามขนาดที่กำหนด | Uses `ToolParameterDialog` (`angle_given_size`, 0–360°, CCW/CW) |
| Reflex Angle / Directed Angle | มุมกลับ / มุมแบบมีทิศทาง | `180–360°` reflex; `0–360°` CCW or CW directed |
| Circular Arc / Circumcircular Arc | ส่วนโค้งวงกลม / ส่วนโค้งผ่าน 3 จุด | Native dynamic arc (`circular_arc`) |
| Circular Sector / Circumcircular Sector | ภาควงกลม / ภาควงกลมผ่าน 3 จุด | Native filled dynamic sector (`circular_sector`) |
| Compass | วงเวียน (Compass) | Copies radius from segment, polygon edge, or 2 points |
| Supporting Line | เส้นตรงรองรับด้าน | Infinite line extending a polygon edge (used by altitudes/projections) |
| Soft Halo Selection | ไฮไลต์เงาอ่อน (Soft Halo) | Non-destructive selection highlight preserving true object color |
| Object Context Menu / Bulk Context Menu | เมนูคลิกขวาของวัตถุ / เมนูคลิกขวาหลายวัตถุ | Right-click on object or multi-selection in Select/Move mode |
| Properties Inspector | แถบคุณสมบัติ (Properties Inspector) | Collapsed by default; opens on demand |
| Horizontal Filmstrip | แถบสไลด์แนวนอน (Filmstrip) | Bottom slide rail in Lesson Deck Studio |
| Presentation View Consistency | ความสม่ำเสมอของมุมมองนำเสนอ | `Auto Fit` / `Saved View` / `Uniform Scale` |
| Local Library (IndexedDB) | คลังโครงงานในเครื่อง (IndexedDB) | Browser- and origin-bound `ThaiGeoStudioDB` |
| Hybrid Publication PDF | PDF วิชาการแบบผสม (Hybrid Publication PDF) | 100% vector geometry + 300 DPI raster Thai/LaTeX labels |
| Pure Vector ASCII PDF | PDF เวกเตอร์ล้วน (ASCII) | 100% vector geometry + Helvetica ASCII labels only |
| Degenerate / Undefined | เสื่อมสภาพ / ไม่มีนิยาม | Safe non-throwing state with automatic recovery |

---

## 4. Verified Documentation Coverage Inventory (`v1.3.0`)

Recounted directly from live source registries (correcting stale counts in `README.md` and `v1.0` docs):

| Registry / Source | Verified Count | Source File & Symbol | Discrepancy vs. Older Docs |
| :--- | :---: | :--- | :--- |
| **Toolbar Groups** | **12** | `src/components/Toolbar.tsx` (`TOOL_GROUPS`) | Matches A8.0 (`12`) |
| **Active Toolbar Tools** | **61** | `src/components/Toolbar.tsx` (`TOOL_GROUPS[].tools`) | Older `README.md` listed `52` (missed 9 tools added in A5.1/A5.2: `angle_given_size`, `segment_given_length`, `compass`, `semicircle`, `circular_arc`, `circumcircular_arc`, `circular_sector`, `circumcircular_sector`, `perimeter`) |
| **Document Object Kinds** | **54** | `src/geometry/model/document.ts` (`GeoObjectDefinitionSchema`) | Older `README.md` / `AI_HANDOFF.md` listed `52` (missed `circular_arc` and `circular_sector` added in `v1.3`) |
| **Command Catalog Entries** | **66** (**64** distinct + **2** aliases) | `src/mathematics/commandRegistry.ts` (`COMMAND_CATALOG`, `switch (cmdName)`) | Older `README.md` listed `55` & `COMMAND_REFERENCE.md` header listed `36` (missed 11 entries added in A5.2: `ReflexAngle`, `DirectedAngle`, `InteriorAngles`, `Semicircle`, `CircularArc`, `CircleArc`, `CircumcircularArc`, `CircularSector`, `CircleSector`, `CircumcircularSector`, `Compass`) |
| **Built-in Interactive Demos** | **82** *(79 in immutable `v1.3.0` tag + 3 added in Phase A8.3b)* | `src/examples/demos.ts` (`DEMO_PROJECTS`) | Synchronized to `82` across live current-version docs; historical `v1.3.0` release records preserve `79` |
| **Persistence Formats** | **4** | `src/persistence/database.ts` (IndexedDB `v2`), `projectFileFormat.ts` (`.thaigeo` `v1`), `lessonDeckFormat.ts` (`.thaigeodeck` `v1`), `document.ts` (`GeometryDocument` `v10`) | Application version (`1.3.0`) kept strictly distinct from schema/format versions |

---

## 5. Feature-to-Documentation Traceability

| Feature Area | Source Modules | Manual Section ID | Supporting Reference |
| :--- | :--- | :--- | :--- |
| Workspaces & Layout | `workspaceManager.ts`, `Header.tsx`, `Toolbar.tsx`, `ObjectExplorer.tsx`, `PropertiesInspector.tsx` | `sec-workspaces` | `QUICK_START_*.md` |
| Core Primitives & DAG | `toolController.ts`, `dependencyGraph.ts`, `evaluator.ts` | `sec-basic-geometry` | `EXAMPLE_GALLERY.md` (#1–14) |
| Native `v1.3` Tools & Parameters | `ToolParameterDialog.tsx`, `parameterConstructions.ts`, `intersections.ts` | `sec-advanced-tools` | `COMMAND_REFERENCE.md`, `GEOMETRY_TOOL_COVERAGE_MATRIX.md`, `EXAMPLE_GALLERY.md` (#80–82) |
| Context Menus, Labels & Selection | `ObjectContextMenu.tsx`, `MathematicalLabelEditor.tsx`, `DraggableLabelsOverlay.tsx`, `JSXGraphAdapter.ts` | `sec-labels-selection` | `KEYBOARD_SHORTCUTS.md` |
| Conics, Polar, Implicit, Inequalities, Calculus | `src/mathematics/*`, `ConicAnalysisSection.tsx`, `PolarCurveSection.tsx`, `ImplicitCurveSection.tsx`, `InequalityRegionSection.tsx`, `NumericalMethodInspector.tsx` | `sec-graphing-calculus` | `COMMAND_REFERENCE.md`, `EXAMPLE_GALLERY.md` (#15–20, #25–79) |
| Lesson Deck Studio | `deckStore.ts`, `DeckSlideRail.tsx`, `LessonDeckModal.tsx`, `lessonDeckFormat.ts` | `sec-lesson-deck` | `QUICK_START_*.md` |
| Classroom Presentation | `DeckPresentationBar.tsx`, `presentationViewport.ts` | `sec-presentation` | `KEYBOARD_SHORTCUTS.md` |
| GeoGebra `.ggb` & Batch Import | `src/persistence/geogebra/importer.ts`, `archive.ts`, `batchImporter.ts`, `BatchImportModal.tsx` | `sec-geogebra-import` | `GEOGEBRA_IMPORT.md` |
| Save, Save As & Recovery | `saveWorkflow.ts`, `saveDestinationStore.ts`, `UnifiedSaveModal.tsx`, `database.ts`, `ProjectBanners.tsx` | `sec-save-recovery` | `AI_HANDOFF.md` (§12, §19) |
| Academic Export | `exportScene.ts`, `svgExporter.ts`, `pdfExporter.ts`, `tikzExporter.ts`, `ExportFigureModal.tsx` | `sec-academic-export` | `EXPORT_FORMAT_MATRIX.md`, `KNOWN_LIMITATIONS.md` |
| Shortcuts & Gestures | `App.tsx`, `GeometryBoard.tsx`, `toolSession.ts`, `DeckPresentationBar.tsx` | `sec-shortcuts-gestures` | `KEYBOARD_SHORTCUTS.md` |
| Limitations & Deferred Scope | `KNOWN_LIMITATIONS.md`, `GEOMETRY_TOOL_COVERAGE_MATRIX.md` | `sec-limitations-faq` | `KNOWN_LIMITATIONS.md` |

---

## 6. Phase A8.2 Architecture Decision Record (ADR) & Integration Constraints

*(Approved in principle for A8.2 specification review; NOT implemented in A8.1.)*

### 6.1 Approved-in-Principle Architectural Constraints
1. **Single Canonical Prose Source**: `docs/USER_MANUAL_TH.md` and `docs/USER_MANUAL_EN.md` remain the single canonical source of user manual prose—no duplicated manual prose in TypeScript.
2. **Preferred Content Consumption**: Lazy-loaded Vite `?raw` imports of the canonical Markdown files (`React.lazy()` triggered from the existing Help entry `helpOpen` in `uiStore.ts`).
3. **Safe React Element Rendering**: Render supported Markdown constructs (headings, paragraphs, lists, tables, code spans/blocks, and links) into safe React elements.
4. **Zero Arbitrary Raw HTML**: Do **not** inject arbitrary raw HTML (`dangerouslySetInnerHTML` for Markdown prose is prohibited).
5. **Explicit Anchor Allowlist**: Recognize only explicitly supported stable section anchors (`<a id="sec-..."></a>` matching Section 2) and ignore/diagnose any unrecognized HTML tags.
6. **Safe Mathematical Rendering**: Route `$...$` mathematical expressions exclusively through the existing `latexSafety.ts` allowlist + KaTeX (`trust: false`).
7. **Unsupported Syntax Diagnostics**: Report unsupported Markdown/HTML syntax explicitly via test/dev diagnostics rather than silently dropping content.
8. **Zero Unapproved Runtime Dependencies**: Do not add new runtime dependencies (e.g., `react-router-dom`, runtime Markdown/HTML sanitizers, external search libraries) without separate approval.
9. **Zero Unapproved Routing / Deep-Links**: Do not add client-side routing, `vercel.json` rewrites, or URL deep-links without separate approval.
10. **Workspace & Modal Safety**: Never mount the manual viewer during Presentation Mode; preserve `Escape` modal dismissal ordering in `App.tsx`; route any future example-launch action through the Unsaved Changes Guard.

### 6.2 Measurable Performance Acceptance Criteria (A8.2)
Instead of assuming an unverified `0 kB` initial bundle delta, Phase A8.2 MUST verify performance empirically:
- **Before/After Production Build Comparison**: Record exact `npm run build` output before and after A8.2 changes.
- **Raw & Gzip Initial JS Sizes**: Report exact raw and gzip sizes of the initial entry chunk (`index-*.js`) and vendor chunks.
- **Chunk Composition & Dependency Analysis**: Verify manual prose and renderer code emit into a separate lazy chunk and do not pull unexpected dependencies into the entry bundle.
- **Deferred Download Confirmation**: Confirm manual content is not eagerly downloaded on initial application load (loaded only when the user opens the Online Manual).
- **No Material Regression**: Confirm no material, unexplained initial-load regression.

### 6.3 Mandatory Automated Validation & Tests in Phase A8.2
Phase **A8.2** MUST ship with its own automated unit/component test suite (Phase **A8.4** remains the final integration, cross-browser, and regression QA phase—not the first testing phase):
- **TH/EN Section ID Parity**: Automated test asserting exact 1:1 matching `sec-*` IDs and section hierarchy across `USER_MANUAL_TH.md` and `USER_MANUAL_EN.md`.
- **Anchor Integrity**: Automated detection of duplicate, missing, or invalid section anchors.
- **Supported Markdown Syntax Validation**: Verify all constructs used in canonical manuals parse cleanly without silent drops.
- **Safe Relative Link Handling**: Verify internal section links and relative doc links resolve safely (blocking `javascript:` and unsafe schemes).
- **Safe Mathematical Rendering**: Verify every `$...$` expression in both manuals passes `latexSafety.ts` validation and KaTeX rendering (`trust: false`).
- **Unsupported Syntax Diagnostics**: Verify unrecognized HTML/Markdown syntax triggers explicit diagnostics instead of silent omission.
- **Renderer Security Tests**: XSS payload tests confirming raw `<script>`, `<img onerror=...>`, `<svg onload=...>`, and unsafe links are never executed or injected.
- **Search & Navigation Tests**: Unit/component tests verifying TH/EN search filtering, section jumping, keyboard navigation, and `Escape` dismissal.

---

## 7. Learning Tutorial Metadata Specification (for Phase A8.3)

*(Specification only — no new demos or tutorial TypeScript modules are created in A8.1. All user-facing fields MUST maintain Thai/English semantic parity.)*

In Phase A8.3, curated learning tutorials (T1–T8, reusing existing demos from `DEMO_PROJECTS` plus 3 targeted `v1.3` demos: `demo-v13-arc-sector-angles`, `demo-v13-polygon-edge-ops`, `demo-v13-parameter-constructions`) shall conform to:

```ts
export interface BilingualText {
  th: string;
  en: string;
}

export interface LearningTutorialMeta {
  id: string;                              // Stable ID, e.g., 'tutorial-arc-sector-angles'
  sectionId: string;                       // Maps to canonical manual section ID (sec-*)
  title: BilingualText;                    // Thai & English tutorial title
  level: 'beginner' | 'intermediate' | 'advanced';
  demoIds: string[];                       // Verified IDs in DEMO_PROJECTS (empty for workflow-only guides)
  objectives: BilingualText[];             // Learning objectives (TH/EN parity)
  mathPrerequisites: BilingualText[];      // Required mathematical background
  toolPrerequisites: BilingualText[];      // Required ThaiGeo Studio tools / workspace features
  constructionSteps: BilingualText[];      // Step-by-step construction or setup actions
  explorationTasks: BilingualText[];       // Interactive dragging / slider exploration prompts
  expectedMathResults: BilingualText[];    // Exact invariants or expected numerical bounds
  expectedObservations: BilingualText[];   // What the learner should observe on canvas/inspector
  challengeQuestions: BilingualText[];     // Extension or conceptual verification questions
  knownLimitations: BilingualText[];       // Explicit mathematical/tool limitations for this tutorial
  dataPreservationNote: BilingualText;     // Explicit backup / unsaved-work preservation guidance
  requiresUnsavedGuard: boolean;           // true whenever launching replaces active canvas
}
```
