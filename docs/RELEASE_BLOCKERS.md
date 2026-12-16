# Release Blockers Assessment (`v1.1.0-rc.1` — End of Phase A6)

## Critical Blockers
- **None (0 Critical)**

## High Blockers
- **None (0 High)** — All mandatory A5.1/A6 blockers are resolved and independently verified:
  - Dilation & transformed-object intersection interoperability (`A5.1C`, `A6.2`): **RESOLVED**
  - Square Cartesian grid across all 8 viewports, zoom/pan/reset, sidebar collapse, and exports (`A5.1E`, `A6.3`): **RESOLVED**
  - Extreme-scale ($10^5$) 5-point conic misclassification (`A6.1` Hardening `ab7a1d4`): **RESOLVED**

## Remaining Low / Informational Limitations
- **Physical mobile device testing**: Verified across 8 emulated viewports on Chromium/Firefox/WebKit; physical iOS/Android hardware testing remains manual.
- **4-point parabola branch identity**: Sorted by canonical axis angle in $[0, \pi)$ with explicit near-merging branch warning (`inspector-conic-warnings`); topological homotopy tracking across continuous drag is not guaranteed.
- **Pure Vector ASCII PDF**: Non-ASCII Thai/LaTeX labels require Hybrid Publication PDF or XeLaTeX TikZ export.

- **UAT Blockers Resolved in `1.1.0-rc.2` (Phase A6.1)**: Angular 4-point parabola rendering, dual competing label inputs, and transformed point `B'` custom LaTeX export fallback (`B'` instead of `$\frac{A}{B}$`) are all resolved and independently verified.
