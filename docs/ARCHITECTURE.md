# ARCHITECTURE.md — ThaiGeo Studio System Architecture

## 1. Architectural Philosophy
ThaiGeo Studio separates **what a geometric construction is** (the serializable Geometry Document + DAG) from **how it is evaluated and rendered** (the JSXGraph Engine Adapter) and **how the user interacts with it** (React UI + Tool Controller).

This separation guarantees:
- Deterministic serialization (`.thaigeo` JSON files & IndexedDB autosave).
- Transactional Undo/Redo (1 point drag = 1 command, not hundreds of coordinate frames).
- Testable pure-TypeScript mathematical invariants independent of DOM/Canvas.
- High-precision vector & TikZ export directly from evaluated geometry state.

---

## 2. Layered Architecture Diagram

```mermaid
flowchart TB
  subgraph UI["UI Layer (React + Tailwind + Lucide + KaTeX + i18n)"]
    Toolbar["Top Toolbar & Menu"]
    Explorer["Left Object Explorer"]
    BoardHost["Center Board Container"]
    Inspector["Right Properties Inspector"]
    CmdBar["Bottom Command Input"]
  end

  subgraph Controller["Application Controller Layer"]
    ToolCtrl["Tool Interaction Controller (FSM)"]
    CmdSys["Command & Undo/Redo System (Zustand)"]
    MathParser["Safe Math Expression Parser (AST Allowlist)"]
    ExportSys["Export Engine (SVG / PNG / PDF / TikZ)"]
    Persist["Persistence Layer (Dexie IndexedDB + Zod .thaigeo)"]
  end

  subgraph Core["Pure Geometry Domain Layer (Framework-Agnostic)"]
    DocModel["GeometryDocument (Single Source of Truth)"]
    DepGraph["DAG Dependency Graph (Topological Sort & Cycle Guard)"]
    Validator["Schema & Degeneracy Validator"]
  end

  subgraph Engine["Geometry Engine Adapter Layer"]
    Adapter["JSXGraphAdapter (Reconciler & Lifecycle Manager)"]
    JXG["JSXGraph Runtime Board (SVG / Canvas)"]
  end

  Toolbar --> ToolCtrl
  CmdBar --> MathParser --> CmdSys
  Explorer --> CmdSys
  Inspector --> CmdSys
  ToolCtrl --> CmdSys

  CmdSys --> DocModel
  DocModel --> DepGraph
  DocModel --> Validator
  DocModel --> Persist
  DocModel --> ExportSys

  DocModel --> Adapter
  Adapter <--> JXG
  BoardHost --- JXG
  JXG -- "drag / live coords" --> Adapter
  Adapter -- "transient preview / commit on dragend" --> CmdSys
```

---

## 3. Core Subsystem Responsibilities

| Subsystem | Location | Responsibility |
| --- | --- | --- |
| **Geometry Document Model** | `src/geometry/model/` | Immutable/serializable definitions of every object (`id`, `kind`, `construction`, `parents`, `style`, `metadata`). |
| **Dependency Graph (DAG)** | `src/geometry/dependencies/` | Adjacency list, cycle detection, topological ordering, cascade delete resolution. |
| **Geometry Engine Adapter** | `src/geometry/adapters/jsxgraph/` | Maps `GeometryDocument` nodes to JSXGraph elements, manages board init/disposal, reconciles diffs, reads live evaluated geometry back without mutating persistent state on every frame. |
| **Construction Catalog** | `src/geometry/constructions/` | Pure descriptors & mathematical verification helpers for primitives and derived constructions. |
| **Validation & Tolerance** | `src/geometry/validation/` | Zod schemas, numerical tolerance constants, degeneracy & undefined-state handling. |
| **Tool Interaction Controller** | `src/tools/` | Finite-state machine (FSM) per tool (e.g., 2-point line, 3-point angle, polygon closing), snapping, live preview, `Esc` cancellation. |
| **Command & Undo/Redo System** | `src/commands/` | Transactional commands (`CreateObject`, `MovePoint`, `DeleteObjects`, `UpdateStyle`). Dragging updates transient runtime positions and commits a single `MovePointCommand` on pointer release. |
| **Mathematical Expression Parser** | `src/mathematics/` | Safe recursive-descent/AST parser with explicit allowlist (`sin`, `cos`, `sqrt`, `pi`, etc.). Zero `eval` / `new Function`. |
| **Persistence & Migrations** | `src/persistence/` | Versioned `.thaigeo` JSON import/export, Zod validation, schema migrations, Dexie IndexedDB autosave & crash recovery. |
| **Export System** | `src/export/` | SVG, high-DPI PNG, PDF (A4 presets), Clipboard, and TikZ/PGF (with XeLaTeX Thai support). |
| **State Store** | `src/stores/` | Zustand stores split cleanly into `documentStore` (serializable), `uiStore` (active tool, selection, theme, locale), and `runtimeStore` (transient live measurements). |
| **Localization (i18n)** | `src/i18n/` | Thai (`th`) and English (`en`) dictionaries, tool hints, mathematical labels, and error messages. |

---

## 4. Recommended Repository Structure (Phase 1+)

```text
geocanvas-2d/ (ThaiGeo Studio)
├── .github/
│   └── workflows/
│       └── ci.yml
├── docs/
│   ├── ARCHITECTURE.md
│   ├── GEOMETRY_MODEL.md
│   ├── ENGINE_DECISIONS.md
│   ├── TEST_STRATEGY.md
│   ├── DEPLOYMENT.md
│   ├── LICENSE_AUDIT.md
│   └── PHASE_STATUS.md
├── poc/                       # Phase 0 isolated JSXGraph PoC
│   └── index.html
├── src/
│   ├── app/                   # App shell, layout, providers
│   ├── components/            # Toolbar, Explorer, BoardHost, Inspector, CommandBar
│   ├── geometry/
│   │   ├── model/             # GeometryDocument & node types
│   │   ├── engine/            # Engine interface (abstract)
│   │   ├── adapters/jsxgraph/ # JSXGraph concrete adapter
│   │   ├── constructions/     # Construction definitions & math helpers
│   │   ├── dependencies/      # DAG, topological sort, cycle check
│   │   └── validation/        # Zod schemas & degeneracy rules
│   ├── tools/                 # Tool FSMs & pointer handlers
│   ├── commands/              # Command pattern & Undo/Redo stack
│   ├── mathematics/           # Safe AST expression parser & command grammar
│   ├── stores/                # Zustand stores
│   ├── persistence/           # Dexie IndexedDB, .thaigeo serializer, migrations
│   ├── export/                # SVG, PNG, PDF, TikZ exporters
│   └── i18n/                  # th / en translations
├── examples/                  # Canonical academic .thaigeo projects
├── tests/
│   ├── unit/                  # Store, DAG, parser, serialization tests
│   ├── mathematics/           # Deterministic & randomized invariant tests
│   └── e2e/                   # Playwright real-browser interaction tests
├── AGENTS.md
├── ROADMAP.md
├── README.md
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── playwright.config.ts
└── vercel.json
```

---

## 5. Drag & Update Data Flow (60fps Performance)
1. **Pointer Down on Free Point `A`**: Adapter records initial coordinates `(x0, y0)` from `GeometryDocument`.
2. **Pointer Move (dragging)**: JSXGraph updates `A` and all dependent runtime objects natively at 60fps; Adapter emits throttled (`requestAnimationFrame`) evaluated snapshots to `runtimeStore` so Explorer/Inspector measurements update live without triggering React re-reconciliation of the whole board.
3. **Pointer Up**: Adapter dispatches a single `MovePointCommand(id: A, from: (x0, y0), to: (x1, y1))` to `CommandSystem`, updating `GeometryDocument` and pushing **one** Undo entry.
