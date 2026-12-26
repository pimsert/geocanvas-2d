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
| **Command Catalog Entries** | **66** (**64** distinct + **2** aliases) | `src/mathematics/commandRegistry.ts` (`COMMAND_CATALOG`, `switch (cmdName)`) | Older `README.md` listed `55` & `COMMAND_REFERENCE.md` header listed `36` (missed 11 entries added in A5.2: `ReflexAngle`, `DirectedAngle`, `InteriorAngles`, `Semicircle`, `CircularArc`, `CircleArc`, `CircumcircularArc`, `CircularSector`, `CircleSector`, `CircumcircularSector`, `Compass`) |
| **Built-in Interactive Demos** | **79** | `src/examples/demos.ts` (`DEMO_PROJECTS`) | Matches A8.0 (`79`); `EXAMPLE_GALLERY.md` previously documented only `24` |
| **Persistence Formats** | **4** | `src/persistence/database.ts` (IndexedDB `v2`), `projectFileFormat.ts` (`.thaigeo` `v1`), `lessonDeckFormat.ts` (`.thaigeodeck` `v1`), `document.ts` (`GeometryDocument` `v10`) | Application version (`1.3.0`) kept strictly distinct from schema/format versions |

---

## 5. Feature-to-Documentation Traceability

| Feature Area | Source Modules | Manual Section ID | Supporting Reference |
| :--- | :--- | :--- | :--- |
| Workspaces & Layout | `workspaceManager.ts`, `Header.tsx`, `Toolbar.tsx`, `ObjectExplorer.tsx`, `PropertiesInspector.tsx` | `sec-workspaces` | `QUICK_START_*.md` |
| Core Primitives & DAG | `toolController.ts`, `dependencyGraph.ts`, `evaluator.ts` | `sec-basic-geometry` | `EXAMPLE_GALLERY.md` (#1–14) |
| Native `v1.3` Tools & Parameters | `ToolParameterDialog.tsx`, `parameterConstructions.ts`, `intersections.ts` | `sec-advanced-tools` | `COMMAND_REFERENCE.md`, `GEOMETRY_TOOL_COVERAGE_MATRIX.md` |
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

## 6. Future Phase A8.2 Content Integration Constraints & Sync Strategy

*(For external Software Architect review before A8.2; NOT implemented in A8.1.)*

1. **Architecture**: Option A — lazy-loaded in-app Online Manual (`React.lazy()`) triggered from the Header Help button (`helpOpen` in `uiStore.ts`), preserving existing `QuickHelpModal` test selectors or upgrading cleanly with `0 kB` impact on the initial entry bundle.
2. **Zero New Runtime Dependencies**: Must NOT add `react-router-dom`, Markdown-to-HTML runtime parsers with raw HTML injection, or external search libraries.
3. **Content Synchronization Strategy (Proposed for A8.2)**:
   - Store canonical prose in `docs/USER_MANUAL_TH.md` and `docs/USER_MANUAL_EN.md` segmented by the stable `sec-*` IDs defined in Section 2.
   - In A8.2, consume those canonical Markdown files directly via Vite static `?raw` imports (zero new dependencies, zero duplicate prose) parsed by a small, strict, allowlisted subset renderer (headings, paragraphs, lists, tables, code spans, and `$...$` math routed through existing `latexSafety.ts` + KaTeX with `trust: false` — zero raw HTML).
   - Pair with an automated Vitest parity test (`A8.4`) verifying that every `sec-*` ID in `USER_MANUAL_TH.md` matches `USER_MANUAL_EN.md`, every `DEMO_PROJECTS` ID in `src/examples/demos.ts` appears in `EXAMPLE_GALLERY.md`, and every `COMMAND_CATALOG` entry appears in `COMMAND_REFERENCE.md`.
4. **Safety & Isolation**: Never mount the manual viewer during Presentation Mode; respect `Escape` modal dismissal order in `App.tsx`; preserve Unsaved Changes Guard before launching any example into the canvas.

---

## 7. Learning Tutorial Metadata Specification (for Phase A8.3)

*(Specification only — no new demos or tutorial TypeScript modules are created in A8.1.)*

In Phase A8.3, curated learning tutorials (T1–T8, reusing existing demos from `DEMO_PROJECTS` plus 3 targeted `v1.3` demos: `demo-v13-arc-sector-angles`, `demo-v13-polygon-edge-ops`, `demo-v13-parameter-constructions`) shall conform to:

```ts
export interface LearningTutorialMeta {
  id: string;                     // Stable ID, e.g., 'tutorial-arc-sector-angles'
  sectionId: string;              // Maps to canonical manual section ID (sec-*)
  titleTh: string;
  titleEn: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  demoIds: string[];              // Verified IDs in DEMO_PROJECTS (empty for workflow-only guides)
  objectivesTh: string[];
  objectivesEn: string[];
  mathPrereqsTh: string;
  mathPrereqsEn: string;
  stepsTh: string[];
  stepsEn: string[];
  expectedObservationTh: string;
  expectedObservationEn: string;
  limitationsTh?: string;
  limitationsEn?: string;
  requiresUnsavedGuard: boolean;  // true whenever loading replaces active canvas
}
```
