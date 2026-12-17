/**
 * Pure Polar Curve Evaluator & Bounded Singularity-Aware Sampler (Phase A2B, A2D, A2E, A2K).
 *
 * Supports:
 * - Explicit polar equations: r = f(theta)
 * - Quadratic-radius equations: r^2 = g(theta) (valid real domain g(theta) >= 0,
 *   separate positive (+sqrt(g)) and negative (-sqrt(g)) branches, never Math.abs(g))
 *
 * Angle convention:
 * - Internal angular variable `theta` and domain `[thetaMin, thetaMax]` are in RADIANS.
 * - Matches `expressionEngine.ts` where trig functions take radians and `45°` postfix converts degrees.
 */

import type { ExprNode } from '../../mathematics/ast';
import {
  evaluateAst,
  parseExpression,
  type EvalEnvironment,
} from '../../mathematics/expressionEngine';
import { POLAR_LIMITS, polarToCartesian, type AngleUnit } from '../../mathematics/polar';
import type { BoundingBox } from '../model/document';

export type PolarEquationVariant = 'explicit' | 'r_squared';
export type PolarBranchSign = 'positive' | 'negative';

export interface PolarSamplePoint {
  theta: number;
  r: number;
  x: number;
  y: number;
}

export interface PolarCurveSegment {
  branch: PolarBranchSign;
  isNegativeRadius: boolean;
  points: Array<[number, number]>;
}

export interface PolarSamplingBudgetStatus {
  totalEvaluations: number;
  totalPoints: number;
  hitMaxSamples: boolean;
  hitMaxEvals: boolean;
  discontinuityCount: number;
  warnings: string[];
}

export interface PolarCurveMetadata {
  hasNegativeRadius: boolean;
  hasUndefinedDomain: boolean;
  /** Heuristic only: endpoints match within tolerance; does NOT prove exact periodicity or simple enclosed region */
  endpointsCoincide: boolean;
  /** Discloses mathematical nuance of polar traversal & area formula */
  traversalNote: string;
}

export interface PolarCurveSampleResult {
  ok: true;
  segments: PolarCurveSegment[];
  budgetStatus: PolarSamplingBudgetStatus;
  metadata: PolarCurveMetadata;
}

export interface PolarCurveErrorResult {
  ok: false;
  reason: string;
}

export interface PolarPointEvalResult {
  ok: true;
  theta: number;
  r: number;
  x: number;
  y: number;
  isNegativeRadius: boolean;
}

/**
 * Evaluate a single point on a polar curve for a given theta (radians).
 * For `r_squared`, rejects g(theta) < 0 explicitly instead of taking abs(g).
 */
export function evaluatePolarPointFromAst(
  ast: ExprNode,
  thetaRad: number,
  variant: PolarEquationVariant,
  branch: PolarBranchSign,
  baseEnv: EvalEnvironment
): PolarPointEvalResult | { ok: false; reason: string } {
  if (!Number.isFinite(thetaRad)) {
    return { ok: false, reason: 'non_finite_theta' };
  }
  const env: EvalEnvironment = {
    variables: { ...baseEnv.variables, theta: thetaRad },
    functions: baseEnv.functions,
  };
  const res = evaluateAst(ast, env);
  if (!res.ok || !Number.isFinite(res.value)) {
    return { ok: false, reason: res.ok ? 'non_finite_radius' : res.code };
  }

  let r: number;
  if (variant === 'explicit') {
    r = res.value;
  } else {
    // r^2 = g(theta): strictly require g(theta) >= 0
    if (res.value < -POLAR_LIMITS.ZERO_RADIUS_EPS) {
      return { ok: false, reason: 'negative_radicand' };
    }
    const clamped = Math.max(0, res.value);
    const mag = Math.sqrt(clamped);
    r = branch === 'negative' ? -mag : mag;
  }

  if (!Number.isFinite(r) || Math.abs(r) > POLAR_LIMITS.MAX_RADIUS_MAGNITUDE) {
    return { ok: false, reason: 'radius_out_of_bounds' };
  }

  const cart = polarToCartesian(r, thetaRad);
  if (!cart.ok) return { ok: false, reason: 'cartesian_overflow' };

  return {
    ok: true,
    theta: thetaRad,
    r,
    x: cart.x,
    y: cart.y,
    isNegativeRadius: r < -POLAR_LIMITS.ZERO_RADIUS_EPS,
  };
}

export interface SamplePolarCurveInput {
  expression: string;
  variant: PolarEquationVariant;
  thetaMin: number;
  thetaMax: number;
  angleUnit?: AngleUnit;
  sampleBudget?: number;
  env: EvalEnvironment;
  bbox: BoundingBox;
}

/**
 * Bounded singularity-aware adaptive polar curve sampler.
 * Checks 3 interior points per base interval to detect poles and rapid oscillations,
 * subdivides adaptively within strict evaluation/point budgets, splits at discontinuities
 * and negative-radius transitions, and avoids artificial bridges across undefined intervals.
 */
export function samplePolarCurve(
  input: SamplePolarCurveInput
): PolarCurveSampleResult | PolarCurveErrorResult {
  const { expression, variant, thetaMin, thetaMax, env, bbox } = input;

  if (!Number.isFinite(thetaMin) || !Number.isFinite(thetaMax) || thetaMax <= thetaMin) {
    return { ok: false, reason: 'invalid_angular_domain' };
  }
  const span = thetaMax - thetaMin;
  if (span > POLAR_LIMITS.MAX_DOMAIN_SPAN_RAD + 1e-9) {
    return { ok: false, reason: 'domain_span_exceeds_limit' };
  }

  const parsed = parseExpression(expression);
  if (!parsed.ok) {
    return { ok: false, reason: `parse_error:${parsed.message}` };
  }

  const [xMin, yMax, xMax, yMin] = bbox;
  const viewW = Math.max(1e-6, Math.abs(xMax - xMin));
  const viewH = Math.max(1e-6, Math.abs(yMax - yMin));
  const viewDiag = Math.hypot(viewW, viewH);
  // Generous clip margin around viewport so boundary crossings remain smooth
  const clipMargin = viewDiag * 1.5;
  const cXMin = Math.min(xMin, xMax) - clipMargin;
  const cXMax = Math.max(xMin, xMax) + clipMargin;
  const cYMin = Math.min(yMin, yMax) - clipMargin;
  const cYMax = Math.max(yMin, yMax) + clipMargin;

  // Screen-space chord tolerance (~0.4% of viewport diagonal) & jump threshold
  const chordTol = Math.max(1e-4, viewDiag * 0.004);
  const jumpThreshold = Math.max(2, viewDiag * 0.65);

  const requestedBudget = Math.max(
    POLAR_LIMITS.MIN_SAMPLE_BUDGET,
    Math.min(POLAR_LIMITS.MAX_SAMPLES_PER_BRANCH, Math.round(input.sampleBudget ?? POLAR_LIMITS.DEFAULT_SAMPLE_BUDGET))
  );
  // Base grid steps scaled to domain span so high-frequency curves get adequate initial coverage
  const baseSteps = Math.max(
    48,
    Math.min(Math.floor(requestedBudget * 0.6), Math.max(64, Math.ceil((span / (2 * Math.PI)) * 96)))
  );

  let totalEvaluations = 0;
  let hitMaxEvals = false;
  let hitMaxSamples = false;
  let discontinuityCount = 0;
  let hasNegativeRadius = false;
  let hasUndefinedDomain = false;
  const warnings: string[] = [];

  const inClipBox = (x: number, y: number): boolean =>
    x >= cXMin && x <= cXMax && y >= cYMin && y <= cYMax;

  const evalSafe = (t: number, branch: PolarBranchSign): PolarSamplePoint | null => {
    if (totalEvaluations >= POLAR_LIMITS.MAX_TOTAL_EVALS) {
      hitMaxEvals = true;
      return null;
    }
    totalEvaluations++;
    const ev = evaluatePolarPointFromAst(parsed.ast, t, variant, branch, env);
    if (!ev.ok) {
      hasUndefinedDomain = true;
      return null;
    }
    if (ev.isNegativeRadius) hasNegativeRadius = true;
    return { theta: ev.theta, r: ev.r, x: ev.x, y: ev.y };
  };

  const segments: PolarCurveSegment[] = [];
  const branches: PolarBranchSign[] = variant === 'r_squared' ? ['positive', 'negative'] : ['positive'];

  let firstValidPt: PolarSamplePoint | null = null;
  let lastValidPt: PolarSamplePoint | null = null;

  for (const branch of branches) {
    let branchPoints = 0;
    const collected: Array<PolarSamplePoint | null> = [];

    const pushPoint = (pt: PolarSamplePoint | null) => {
      if (pt === null) {
        if (collected.length > 0 && collected[collected.length - 1] !== null) {
          collected.push(null);
        }
        return;
      }
      if (!inClipBox(pt.x, pt.y)) {
        if (collected.length > 0 && collected[collected.length - 1] !== null) {
          collected.push(null);
        }
        return;
      }
      if (branchPoints >= requestedBudget) {
        hitMaxSamples = true;
        return;
      }
      collected.push(pt);
      branchPoints++;
      if (branch === 'positive') {
        if (!firstValidPt) firstValidPt = pt;
        lastValidPt = pt;
      }
    };

    // Detect likely pole / discontinuity between p0 and p1
    const isLikelyDiscontinuity = (p0: PolarSamplePoint, p1: PolarSamplePoint): boolean => {
      const d = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      if (d > jumpThreshold) return true;
      // Opposite sign large radii across tiny angular interval indicates vertical-like pole (e.g. tan/sec)
      if (p0.r * p1.r < 0 && Math.abs(p1.r - p0.r) > Math.max(4, viewDiag * 0.45)) {
        return true;
      }
      return false;
    };

    const subdivide = (
      t0: number,
      p0: PolarSamplePoint | null,
      t1: number,
      p1: PolarSamplePoint | null,
      depth: number
    ) => {
      if (hitMaxEvals || hitMaxSamples) return;
      const dt = t1 - t0;

      // Both endpoints invalid: probe 3 interior points at shallow depth to avoid missing small valid islands
      if (!p0 && !p1) {
        if (depth < 2 && dt > 1e-5) {
          const tm = 0.5 * (t0 + t1);
          const pm = evalSafe(tm, branch);
          if (pm) {
            subdivide(t0, null, tm, pm, depth + 1);
            pushPoint(pm);
            subdivide(tm, pm, t1, null, depth + 1);
          }
        }
        return;
      }

      // One endpoint invalid: locate domain boundary or pole
      if (!p0 || !p1) {
        if (depth < POLAR_LIMITS.MAX_SUBDIVISION_DEPTH && dt > 1e-6) {
          const tm = 0.5 * (t0 + t1);
          const pm = evalSafe(tm, branch);
          subdivide(t0, p0, tm, pm, depth + 1);
          if (pm) pushPoint(pm);
          subdivide(tm, pm, t1, p1, depth + 1);
        } else {
          discontinuityCount++;
          pushPoint(null);
        }
        return;
      }

      // Both endpoints valid: check midpoint + 1/4 & 3/4 interior probes at depth 0 to catch rapid oscillations/poles
      const tm = 0.5 * (t0 + t1);
      const pm = evalSafe(tm, branch);
      if (!pm) {
        if (depth < POLAR_LIMITS.MAX_SUBDIVISION_DEPTH && dt > 1e-6) {
          subdivide(t0, p0, tm, null, depth + 1);
          pushPoint(null);
          subdivide(tm, null, t1, p1, depth + 1);
        } else {
          discontinuityCount++;
          pushPoint(null);
        }
        return;
      }

      // Check chord deviation of midpoint from segment [p0, p1]
      const mx = 0.5 * (p0.x + p1.x);
      const my = 0.5 * (p0.y + p1.y);
      const chordErr = Math.hypot(pm.x - mx, pm.y - my);
      const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y);

      let extraOscillation = false;
      if (depth === 0 && dt > 1e-4) {
        // 1/4 and 3/4 probes catch oscillations/poles invisible to midpoint-only checks
        const pq1 = evalSafe(t0 + 0.25 * dt, branch);
        const pq3 = evalSafe(t0 + 0.75 * dt, branch);
        if (!pq1 || !pq3) {
          extraOscillation = true;
        } else {
          const e1 = Math.hypot(pq1.x - (0.75 * p0.x + 0.25 * p1.x), pq1.y - (0.75 * p0.y + 0.25 * p1.y));
          const e3 = Math.hypot(pq3.x - (0.25 * p0.x + 0.75 * p1.x), pq3.y - (0.25 * p0.y + 0.75 * p1.y));
          if (e1 > chordTol || e3 > chordTol) extraOscillation = true;
        }
      }

      const poleJump = isLikelyDiscontinuity(p0, pm) || isLikelyDiscontinuity(pm, p1);
      const signCrossing =
        variant === 'explicit' &&
        ((p0.r < -POLAR_LIMITS.ZERO_RADIUS_EPS && p1.r > POLAR_LIMITS.ZERO_RADIUS_EPS) ||
          (p0.r > POLAR_LIMITS.ZERO_RADIUS_EPS && p1.r < -POLAR_LIMITS.ZERO_RADIUS_EPS));

      const needsSubdiv =
        extraOscillation ||
        poleJump ||
        chordErr > chordTol ||
        (signCrossing && depth < 3) ||
        (segLen > viewDiag * 0.15 && depth < 3);

      if (needsSubdiv && depth < POLAR_LIMITS.MAX_SUBDIVISION_DEPTH && dt > 1e-6) {
        subdivide(t0, p0, tm, pm, depth + 1);
        pushPoint(pm);
        subdivide(tm, pm, t1, p1, depth + 1);
      } else if (poleJump) {
        discontinuityCount++;
        pushPoint(null);
      } else {
        pushPoint(pm);
      }
    };

    const dtBase = span / baseSteps;
    let prevT = thetaMin;
    let prevP = evalSafe(prevT, branch);
    if (prevP) pushPoint(prevP);

    for (let i = 1; i <= baseSteps; i++) {
      if (hitMaxEvals || hitMaxSamples) break;
      const curT = i === baseSteps ? thetaMax : thetaMin + i * dtBase;
      const curP = evalSafe(curT, branch);
      subdivide(prevT, prevP, curT, curP, 0);
      if (curP) {
        pushPoint(curP);
      } else {
        pushPoint(null);
      }
      prevT = curT;
      prevP = curP;
    }

    // Partition collected points into distinct connected segments, splitting on `null`
    // and on explicit negative-radius sign changes so negative-radius segments can be styled distinctly.
    let currentPts: Array<[number, number]> = [];
    let currentNeg = false;

    const flushSegment = () => {
      if (currentPts.length >= 2) {
        segments.push({
          branch,
          isNegativeRadius: currentNeg,
          points: currentPts,
        });
      }
      currentPts = [];
    };

    for (let i = 0; i < collected.length; i++) {
      const pt = collected[i];
      if (!pt) {
        flushSegment();
        continue;
      }
      const neg = pt.r < -POLAR_LIMITS.ZERO_RADIUS_EPS;
      const isZero = Math.abs(pt.r) <= POLAR_LIMITS.ZERO_RADIUS_EPS;

      if (currentPts.length === 0) {
        currentNeg = neg;
        currentPts.push([pt.x, pt.y]);
      } else {
        const last = currentPts[currentPts.length - 1]!;
        const jump = Math.hypot(pt.x - last[0], pt.y - last[1]);
        if (jump > jumpThreshold) {
          discontinuityCount++;
          flushSegment();
          currentNeg = neg;
          currentPts.push([pt.x, pt.y]);
        } else if (!isZero && neg !== currentNeg) {
          // Connect smoothly through the origin / sign-crossing point, then switch style
          currentPts.push([pt.x, pt.y]);
          flushSegment();
          currentNeg = neg;
          currentPts.push([pt.x, pt.y]);
        } else {
          currentPts.push([pt.x, pt.y]);
        }
      }
    }
    flushSegment();
  }

  if (hitMaxSamples) {
    warnings.push(
      `Sampling reached the per-branch point limit (${requestedBudget}); curve is an approximation.`
    );
  }
  if (hitMaxEvals) {
    warnings.push(
      `Evaluation budget limit (${POLAR_LIMITS.MAX_TOTAL_EVALS}) reached; curve may be truncated.`
    );
  }
  if (discontinuityCount > 0) {
    warnings.push(`Detected ${discontinuityCount} discontinuity/domain-break transition(s).`);
  }

  const totalPoints = segments.reduce((acc, s) => acc + s.points.length, 0);
  const fp = firstValidPt as PolarSamplePoint | null;
  const lp = lastValidPt as PolarSamplePoint | null;
  const endpointsCoincide =
    fp !== null &&
    lp !== null &&
    Math.hypot(fp.x - lp.x, fp.y - lp.y) < Math.max(1e-3, viewDiag * 0.005);

  return {
    ok: true,
    segments,
    budgetStatus: {
      totalEvaluations,
      totalPoints,
      hitMaxSamples,
      hitMaxEvals,
      discontinuityCount,
      warnings,
    },
    metadata: {
      hasNegativeRadius,
      hasUndefinedDomain,
      endpointsCoincide,
      traversalNote:
        'Sampled curve over explicit parameter domain; 1/2 ∫ r(θ)² dθ may not equal geometric union area if regions overlap or retrace.',
    },
  };
}
