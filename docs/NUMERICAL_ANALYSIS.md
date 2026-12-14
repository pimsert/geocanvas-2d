# ThaiGeo Studio — Numerical Calculus, Measurements & Advanced Intersections Architecture (Phase A5)

## 1. Pure Numerical Modules (`src/mathematics/numerical/`)

All numerical algorithms are implemented in pure TypeScript independent of React, JSXGraph, DOM, and Zustand, reusing the existing zero-`eval` `expressionEngine.ts` AST.

- **`numericalTypes.ts`**:
  - Explicit `NumericalStatus`: `'converged' | 'approximate' | 'budget_exhausted' | 'invalid_domain' | 'divergent_or_suspected_divergent' | 'singular' | 'unsupported' | 'uncertain'`.
  - Hard resource budgets: `MAX_QUAD_EVALS = 8000`, `MAX_ADAPTIVE_DEPTH = 14`, `MAX_SUBDIVISIONS = 400`, `MAX_ROOT_SCAN_STEPS = 320`, `MAX_BRENT_ITERS = 64`, `MAX_NEWTON_ITERS = 32`, `MAX_INTERSECTIONS = 24`, `MAX_REGION_EVALS = 80000`, `MIN_TOL = 1e-10`.
  - Never falls back to numeric `0` for an invalid, singular, or suspected-divergent result.
- **`numericalIntegration.ts`**:
  - Composite Midpoint, Composite Trapezoid, Composite Simpson, and Iterative Adaptive Simpson (explicit stack, 4 initial panels to avoid alias cancellation).
  - Pre-scans for undefined sub-intervals and suspected poles/divergences; supports reversed and equal bounds; reports empirical method-dependent error estimates (explicitly distinguished from rigorous global error bounds).
- **`numericalDifferentiation.ts`**:
  - Scale-aware central difference + Richardson extrapolation (`differentiate1D`) and 2D gradient (`gradient2D`).
  - Explicitly detects corners (e.g., $|x|$ at $0$), one-sided domain boundaries, cusps/vertical tangents (e.g., $\sqrt{x}$ at $0$), jump discontinuities, and zero-gradient singular points.
- **`rootFinding.ts`**:
  - Bounded uniform scan + Brent's method for sign-change brackets + golden-section refinement for tangential/even-multiplicity roots + pole rejection + residual validation + deduplication.
- **`curveMeasurements.ts`**:
  - **Cartesian Area**: Clearly separates signed integral ($\int_a^b f(x)\,dx$), geometric area ($\int_a^b |f(x)|\,dx$), and area between curves ($\int_a^b |f(x)-g(x)|\,dx$ with automatic root splitting at interior crossings).
  - **Polar Swept Area**: $\frac{1}{2}\int_\alpha^\beta r(\theta)^2\,d\theta$ in radians (converting degree-mode curves), supporting squared-radius branches (`r_squared`) and explicitly warning on repeated traversal ($|\beta-\alpha| > 2\pi$ or odd-frequency rose $r(\theta+\pi)\approx -r(\theta)$ over span $> \pi$).
  - **Measurement-Quality Region Area**: Adaptive quadtree subdivision (`48×48` base grid + up to 3 subdivision levels strictly on mixed boundary cells $\Rightarrow$ `384×384` effective boundary resolution). Handles holes (annulus) and disconnected components without double-counting, runs a coarse/fine empirical convergence check, and explicitly discloses domain-boundary clipping (`touchesDomainBoundary`) so clipped/unbounded areas are never reported as total area.
  - **Arc Length**: Cartesian ($\int \sqrt{1+f'^2}\,dx$), Parametric ($\int \sqrt{x'^2+y'^2}\,dt$), Polar ($\int \sqrt{r^2+r'^2}\,d\theta$), and explicitly approximate Implicit contour polyline length.
- **`tangentAndNormal.ts`**:
  - Standard line form $c + ax + by = 0$ (natively supporting vertical tangents without infinite slope) for explicit functions, parametric curves, polar curves, general conics, and regular implicit curves ($\nabla F(p)\cdot(x-p) = 0$). Rejects off-curve and singular ($\|\nabla F\| \approx 0$) points with explicit `undefined` propagation.
- **`advancedIntersections.ts`**:
  - 1D Brent for explicit function pairs; spatial-culled segment candidates + 2D safeguarded damped Newton / Levenberg-Marquardt for implicit, conic, polar, line, and circle systems.
  - Independently validates every intersection against BOTH original equations, detects coincident curves without fabricating isolated points, and sorts deterministically (`x`, then `y`) for stable `slotIndex` references.

## 2. Web Worker Evaluation (A5U)

Pure numerical benchmarks in Vitest (`tests/mathematics/phaseA5NumericalCalculus.test.ts` — 8 tests including 5 adaptive region area reference cases + 120 metamorphic scaling scenarios) complete in **220 ms total** (~1–12 ms per individual measurement). Because all operations are strictly resource-bounded and sub-15 ms on the main thread, introducing a Web Worker serialization/epoch layer is not warranted at this stage and is deferred unless future workloads exceed interactive frame budgets.
