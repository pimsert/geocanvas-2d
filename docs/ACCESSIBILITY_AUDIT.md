# Accessibility Audit (Subphase 7G — WCAG 2.1 AA)

## Implemented Controls & Verified Checks
1. **Keyboard Navigation & Focus**:
   - Global `:focus-visible` high-contrast 2px indigo outline (`src/index.css`) for buttons, inputs, selects, and links.
   - Global shortcuts: `Escape` cancels active tool steps and closes modals (`ExportFigureModal`, `QuickHelpModal`, cascade delete confirmation); `Enter` finishes polygons and submits Command Bar; `Ctrl/Cmd+Z` and `Ctrl/Cmd+Y` for Undo/Redo.
2. **ARIA Semantics & Landmarks**:
   - All modals expose `role="dialog"` and `aria-modal="true"` with localized `aria-label`.
   - Automated Playwright audit (`tests/e2e/phase7Quality.spec.ts`) verified **0 unnamed visible buttons** in `<header>` (every icon button has localized `aria-label` and `title`).
   - Actionable PDF warning banners use `role="alert"`.
3. **Reduced Motion**:
   - Added `@media (prefers-reduced-motion: reduce)` in `src/index.css` to minimize UI animations/transitions.
4. **In-App Quick Help**:
   - Added lazy-loaded `QuickHelpModal` (`btn-help`) with Thai/English keyboard shortcuts, Command Bar examples, and export guidance.

## Remaining Limitations
- Geometry canvas point dragging remains primarily pointer/touch-driven; full keyboard-only coordinate nudging of selected points is recommended for a post-v1.0 accessibility enhancement (object coordinates can already be edited via keyboard in the Properties Inspector and Command Bar).
- Automated `axe-core` scan was not bundled as a dev dependency; manual/Playwright ARIA checks were executed instead.
