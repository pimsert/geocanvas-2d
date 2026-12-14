# ThaiGeo Studio — Draggable Labels & LaTeX Mathematical Annotation Architecture (Phase A4)

## 1. Design Principles

1. **Identity Separation**: Internal object `id` and `name` remain stable mathematical identifiers used by the dependency graph and expression parser. Display labels (`labelMode`, `labelCaption`) are strictly decoupled so editing a LaTeX caption (e.g., `$a_1$`, `$f(x)=x^2+3x+5$`, `$\frac{ax+b}{\sin x}$`, `จุดศูนย์กลาง $O=(0,0)$`) never breaks mathematical references.
2. **Single Source of Truth**: Label metadata lives exclusively inside `GeoStyleSchema` on `GeometryDocument` (`schemaVersion: 8`):
   - `labelVisible`, `labelOffsetX`, `labelOffsetY` (`[-400, 400]` CSS px, `+Y` up)
   - `labelMode`: `'name' | 'value' | 'name_value' | 'caption_plain' | 'caption_latex' | 'caption_mixed'`
   - `labelCaption`, `labelPlacementMode` (`'default' | 'auto' | 'manual'`), `labelDirection` (8 compass directions), `labelLocked`, `labelColor`, `fontSize`
3. **Direct Dragging Without Parent Mutation**:
   - `src/components/DraggableLabelsOverlay.tsx` renders interactive geometry object labels over the board container while native duplicate `withLabel` is suppressed in `JSXGraphAdapter.ts`.
   - Pointer-capture dragging updates transient drag state during pointer movement and commits **one atomic `updatePointStyle` Undo/Redo transaction** on pointer release (`Escape` cancels cleanly).
   - Dragging a label NEVER mutates parent point coordinates and NEVER pans the board.
4. **Bounded Deterministic Auto-Placement**:
   - `src/geometry/labels/labelEngine.ts` scores 8 compass directions against nearby object anchors, placed label boxes, and viewport margins.
   - Manual (`labelPlacementMode: 'manual'`) and locked (`labelLocked: true`) labels are NEVER overridden by auto-placement.
5. **Security & Safe KaTeX**:
   - All LaTeX and mixed Thai/English captions are validated by `validateLatexInput` / `validateAnnotationContent` (allowlisted commands only, rejecting `\write18`, `\input`, `\href{javascript:...}`, raw HTML) both in the UI and during `.thaigeo` import (`src/persistence/projectFileFormat.ts`).
   - KaTeX renders strictly with `trust: false` and `strict: 'warn'`.
6. **Publication Export Parity**:
   - `buildExportScene` resolves effective label content and manual offsets for SVG, PNG, PDF (`vector_ascii` / `hybrid_labels`), and TikZ/XeLaTeX (`shift={(ox pt, oy pt)}`).
   - `formatAnnotationForTikz` strips redundant outer `$` / `$$` delimiters in `latex` mode to guarantee valid inline math inside TikZ `\node` commands.
