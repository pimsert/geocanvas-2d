# Phase A5.1 Hardening Report (Subphase A6.0–A6.5)

- **Hardened A5.1 Commit**: `ab7a1d41891485c4d057a8c6b42e591729585c68` on `feat/v1.1-a5.1-user-feedback` (stacked on `a649ac2e4d092cdf993a967341b18a3cbc45b62f`).

## Defects Discovered & Fixed During Independent A6 Audit

1. **High — Extreme Coordinate Scale Misclassification in 5-Point Conics (`src/geometry/constructions/conicThroughPoints.ts`)**:
   - *Finding*: At large coordinate magnitudes ($10^5$), un-normalized quadratic coefficients $A, B, C \sim 10^{-10}$ fell below `analyzeGeneralConic`'s relative quadratic norm threshold compared to $F \sim 1$, causing valid ellipses to misclassify as `single_line`.
   - *Fix*: Added `analyzeNormalizedConicInWorld(...)` to perform conic analysis in Hartley-normalized coordinates ($O(1)$ coefficients) and map all geometric features (`center`, `vertex`, `vertices`, `foci`, `principalAxes`, `directrices`, `asymptotes`, `semiMajor`, `semiMinor`, `radius`, `focalParameter`) back to world coordinates via the exact inverse similarity transform. Verified across $10^{-4}$ to $10^{5}$ in `tests/mathematics/phaseA6HardeningAudit.test.ts`.
2. **Medium — Near-Merging Branch Identity & Conditioning Disclosure (`src/geometry/constructions/conicThroughPoints.ts`, `PropertiesInspector.tsx`)**:
   - *Finding*: Sorting two 4-point parabola candidates by canonical axis angle in $[0, \pi)$ can swap `branchIndex` 0 and 1 near merging configurations or across $0/\pi$.
   - *Fix*: Added explicit condition-number warning (`conditionEstimate > 1e6`) and near-merging branch warning (`angleDiff < 0.08 rad`), surfaced directly in the Inspector (`data-testid="inspector-conic-warnings"`).
3. **Medium — Toolbar Keyboard Focus Restoration & Narrow-Viewport Popover Containment (`src/components/Toolbar.tsx`)**:
   - *Fix*: Pressing `Escape` to close a category dropdown restores keyboard focus to the opening `tool-group-*` trigger button (`requestAnimationFrame(() => trigger.focus())`), and right-side category menus (`transform`, `measure`, `annotate`) align `right-0` with `max-w-[90vw]` to prevent horizontal viewport overflow.

## Historical Test Integrity Review (A5.1)
- All 13 historical test files modified in A5.1 were audited:
  - 9 unit test files (`phase2GraphAndTools`, `phase3Constructions`, `phase4Hardening`, `phase4ParserSecurity`, `phaseA1–A5PersistenceAndExport`): updated `schemaVersion` expectations from `9 → 10` and `DEMO_PROJECTS` count from `76 → 79`. Zero mathematical, migration, or security assertions were weakened.
  - 5 E2E test files (`phase2`, `phase3`, `phaseA1Conics`, `phaseA3Implicit`, `phaseA4LabelsAndRegions`): switched direct toolbar clicks to `selectTool(page, toolId)` so historical browser tests genuinely exercise the 12-category grouped dropdown toolbar.
