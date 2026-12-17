# ThaiGeo Studio 2D — Polar Coordinates & Polar Curves Engine (`v1.1.0` Phase A2)

## 1. Coordinate Conversion & Angle Conventions (`src/mathematics/polar.ts`)

- **Internal Canonical Angle Unit**: Radians (`rad`). Matches `expressionEngine.ts` where trigonometric functions take radians and the degree postfix (`45°`) converts degrees to radians — avoiding double conversion.
- **Polar to Cartesian**: $x = r\cos\theta$, $y = r\sin\theta$. Preserves negative radii naturally: $(r, \theta) \equiv (-r, \theta + \pi)$ without replacing $-r$ with $|r|$.
- **Cartesian to Polar**: $r = \operatorname{hypot}(x, y)$, $\theta = \operatorname{atan2}(y, x)$ normalized into $[0, 2\pi)$ (`unsigned`) or $(-\pi, \pi]$ (`signed`). At the origin ($r \le 10^{-12}$), `angleDefined` is explicitly `false` and `thetaRad` is `null`.
- **Angle Labels**: Supports radians as exact $\pi$-fractions (`0`, `π/6`, `π/4`, ..., `11π/6` and LaTeX `\frac{5\pi}{6}`) or degrees (`0°`, `30°`, ...).

## 2. Supported Polar Equation Variants (`src/geometry/constructions/polarCurves.ts`)

1. **Explicit Polar (`variant: 'explicit'`)**: $r = f(\theta)$ over an explicit finite domain $[\theta_{\min}, \theta_{\max}]$.
2. **Squared-Radius Polar (`variant: 'r_squared'`)**: $r^2 = g(\theta)$.
   - Strictly evaluates the real domain $g(\theta) \ge 0$ and rejects negative radicands ($g(\theta) < 0$, reason `negative_radicand`) rather than taking $|g(\theta)|$.
   - Emits separate `positive` ($+\sqrt{g(\theta)}$) and `negative` ($-\sqrt{g(\theta)}$) branches without bridging undefined intervals.
3. General implicit equations in polar coordinates are intentionally deferred to Phase A3.

## 3. Bounded Singularity-Aware Sampling & Traversal Semantics

- **Resource Budgets (`POLAR_LIMITS`)**:
  - `MAX_DOMAIN_SPAN_RAD = 40π`, `sampleBudget ∈ [32, 1200]` per branch, `MAX_SUBDIVISION_DEPTH = 6`, `MAX_TOTAL_EVALS = 8000`, `MAX_RADIUS_MAGNITUDE = 1e6`.
- **Discontinuity & Oscillation Handling**:
  - Checks 3 interior probes ($0.25, 0.5, 0.75$) per base interval in addition to endpoints to detect poles (`sec`, `tan`, `1/theta`) and rapid oscillations missed by midpoint-only checks.
  - Splits disconnected components at undefined intervals and pole jumps; optionally tags negative-radius segments (`isNegativeRadius: true`) for distinct dashed styling.
- **Traversal & Area Disclosure**:
  - Finite parameter-domain sampling is an approximation and does not prove exact periodicity or simple enclosed regions.
  - $\frac{1}{2}\int r(\theta)^2\,d\theta$ does **not** necessarily equal geometric union area when curves retrace or overlap (general region integration is deferred to Phase A5).

## 4. Schema v6, Polar Grid & Export Integration

- **GeometryDocument `schemaVersion: 6`**: adds `polar_curve`, `polar_point`, and optional `viewport` polar-grid fields (`gridMode: 'cartesian' | 'polar' | 'both'`, `polarAngleStepDeg: 15 | 30 | 45`, `polarAngleUnit: 'rad' | 'deg'`, `polarShowLabels`).
- Deterministic backward-compatible migrations from `v1`–`v5 → v6`; `.thaigeo` `fileFormatVersion: 1` and IndexedDB `schemaVersion: 1` remain unchanged.
- `JSXGraphAdapter` and `ExportScene` share the exact same pure evaluator and render native vector polar grids + polar curves across SVG, PNG, Vector PDF, Hybrid PDF, and standalone TikZ/XeLaTeX.
