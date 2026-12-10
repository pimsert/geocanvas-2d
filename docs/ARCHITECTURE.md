# ARCHITECTURE.md — ThaiGeo Studio System Architecture

## 1. Architectural Philosophy
ThaiGeo Studio separates:
1. **Persistent Document State** (`documentStore` — serializable `GeometryDocument` + DAG),
2. **Transient Runtime State** (`runtimeStore` — live drag coordinates, evaluation status, pointer/zoom state),
3. **Derived Mathematical Values** (evaluated coordinates/lengths/radii/angles computed on demand, never stored as canonical inputs), and
4. **Geometry Rendering Engine** (`JSXGraphAdapter` wrapping JSXGraph behind `GeometryEngine`).

---

## 2. Layered Architecture Diagram

```mermaid
flowchart TB
  subgraph UI["UI Layer (React 19 + Tailwind v4 + Lucide + i18n)"]
    Header["App Header & Menus"]
    Toolbar["Geometry Toolbar"]
    Explorer["Collapsible Object Explorer"]
    BoardHost["Central Board Host"]
    Inspector["Collapsible Properties Inspector"]
    CmdBar["Bottom Command Input"]
    StatusBar["Status Bar (Coords, Zoom, Tool Hint)"]
  end

  subgraph State["Zustand State & Command Layer"]
    DocStore["documentStore (Persistent GeometryDocument)"]
    UIStore["uiStore (Tool, Selection, Theme, Locale, Panels)"]
    RunStore["runtimeStore (Transient Coords, Zoom, Eval Status)"]
    CmdSys["Command & Undo/Redo System (MovePointCommand, etc.)"]
  end

  subgraph Domain["Pure Geometry Domain Layer"]
    Schema["Zod Schema & Validators"]
    Tolerance["Scale-Aware Tolerance & Predicates"]
    DAG["DAG Dependency Graph (Phase 2-3+)"]
  end

  subgraph Engine["Geometry Engine Adapter Layer"]
    Iface["GeometryEngine Interface"]
    Adapter["JSXGraphAdapter (Registry, ID Map, Events, Resize, Theme)"]
    JXG["JSXGraph Runtime Board (Isolated)"]
  end

  Header --> UIStore
  Toolbar --> UIStore
  Explorer <--> DocStore
  Explorer <--> RunStore
  Inspector <--> DocStore
  Inspector <--> RunStore
  UIStore --> Adapter
  CmdSys --> DocStore
  DocStore --> Schema
  Schema --> Tolerance
  DocStore --> Adapter
  Adapter -. implements .-> Iface
  Adapter <--> JXG
  BoardHost --- JXG
  JXG -- "drag move (transient)" --> RunStore
  JXG -- "drag end (single commit)" --> CmdSys
```

---

- **Tool Interaction Controller (`src/tools/toolController.ts`)**: Explicit multi-step FSM holding transient `stagedPoints` and `ToolPreview` outside `GeometryDocument`; cancelling (`Escape` or tool switch) discards staged points with 0 orphans, while completion commits `[...stagedPoints, derivedObject]` as 1 atomic `CreateObjectsCommand`.
- **Pure Topological Evaluator (`src/geometry/evaluation/evaluator.ts`)**: Evaluates all 13 object types in topological order, classifies degeneracies independently of JSXGraph, propagates `undefined` to descendants, and recovers automatically when parents become valid again.

---

## 3. Drag Transaction Lifecycle
1. **Pointer Down / Drag Start**: Adapter records `(x0, y0)` for the dragged point ID and begins a drag session.
2. **Drag Move**: JSXGraph updates the point natively; Adapter publishes transient `(x, y)` to `runtimeStore` without mutating `documentStore` or pushing Undo entries.
3. **Drag Commit (`pointerup`)**:
   - If displacement `hypot(x1 - x0, y1 - y0) <= EPS_LEN(scale)` (no-op drag), clear transient drag state with **0** history entries.
   - Otherwise, dispatch **one** `MovePointCommand(id, from: (x0, y0), to: (x1, y1))` to `CommandSystem`, updating `documentStore` and pushing exactly 1 undo transaction.
4. **Drag Abort (`Escape`, `pointercancel`, lost capture, unmount)**: Revert JSXGraph runtime point to `(x0, y0)` and clear transient drag state with **0** history entries.

> **Performance Policy**: Frame-rate targets (e.g., smooth interactive dragging) are tracked separately from measured benchmarks. Never claim `60fps` unless supported by actual measured timings on the documented test environment.

---

## 4. Repository Structure (Phase 1+)

```text
geocanvas-2d/ (ThaiGeo Studio)
├── .github/workflows/ci.yml
├── docs/
│   ├── ARCHITECTURE.md
│   ├── GEOMETRY_MODEL.md
│   ├── ENGINE_DECISIONS.md
│   ├── TEST_STRATEGY.md
│   ├── DEPLOYMENT.md
│   ├── LICENSE_AUDIT.md
│   ├── PHASE_0_VERIFICATION.md
│   └── PHASE_STATUS.md
├── poc/index.html
├── src/
│   ├── app/
│   ├── components/
│   ├── geometry/
│   │   ├── model/
│   │   ├── engine/
│   │   ├── adapters/jsxgraph/
│   │   └── validation/
│   ├── commands/
│   ├── stores/
│   └── i18n/
├── tests/
│   ├── unit/
│   ├── mathematics/
│   └── e2e/
├── AGENTS.md
├── ROADMAP.md
├── README.md
├── THIRD_PARTY_NOTICES.md
├── .nvmrc
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── playwright.config.ts
└── vercel.json
```
