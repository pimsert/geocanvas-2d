/**
 * Numerically stable dynamic conic constructions through points (Phase A5.1A & A5.1B):
 *
 * 1. General Conic through 5 Points (`solveConicThrough5Points`):
 *    - Hartley-style centroid/RMS coordinate normalization.
 *    - 5x6 design matrix solved via Householder QR with column pivoting on M^T
 *      (zero normal equations M^T M, never assumes F = 1).
 *    - Un-normalizes back to original world coordinates and classifies via `analyzeGeneralConic`.
 *
 * 2. General Rotated Parabola through 4 Points (`solveParabolaThrough4Points`):
 *    - 4x6 design matrix -> 2D orthonormal nullspace {q1, q2} via Householder QR with column pivoting.
 *    - Imposes affine-invariant homogeneous parabolicity B(s,t)^2 - 4A(s,t)C(s,t) = 0 in [s:t].
 *    - Handles finite roots, repeated roots, projective roots at infinity (t = 0), and zero pencils.
 *    - Validates all 4 point residuals and strictly requires nondegenerate `classification === 'parabola'`.
 */

import type { QuadraticCoefficients } from '../../mathematics/quadraticPolynomial';
import type { Vec2 } from '../evaluation/evaluator';
import {
  analyzeGeneralConic,
  evaluateQuadraticResidual,
  type GeneralConicAnalysis,
} from './generalConic';

export type ConicThrough5Status =
  | 'defined'
  | 'duplicate_points'
  | 'underdetermined'
  | 'ill_conditioned';

export interface ConicThrough5Result {
  ok: boolean;
  status: ConicThrough5Status;
  coefficients: QuadraticCoefficients | null;
  analysis: GeneralConicAnalysis | null;
  maxPointResidual: number;
  rank: number;
  conditionEstimate: number;
  warnings: string[];
}

export type ParabolaThrough4Status =
  | 'one_parabola'
  | 'two_parabolas'
  | 'no_parabola'
  | 'degenerate_only'
  | 'duplicate_points'
  | 'underdetermined';

export interface ParabolaCandidate {
  coefficients: QuadraticCoefficients;
  analysis: GeneralConicAnalysis;
  maxPointResidual: number;
  axisAngleRad: number;
}

export interface ParabolaThrough4Result {
  ok: boolean;
  status: ParabolaThrough4Status;
  solutions: ParabolaCandidate[];
  rank: number;
  conditionEstimate: number;
  warnings: string[];
}

interface NormalizationTransform {
  cx: number;
  cy: number;
  scale: number;
  normPoints: Vec2[];
}

function hasDuplicatePoints(pts: readonly Vec2[], tol = 1e-8): boolean {
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      if (Math.hypot(pts[i]![0] - pts[j]![0], pts[i]![1] - pts[j]![1]) <= tol) {
        return true;
      }
    }
  }
  return false;
}

function normalizePoints(pts: readonly Vec2[]): NormalizationTransform | null {
  const n = pts.length;
  if (n === 0) return null;
  let cx = 0;
  let cy = 0;
  for (const [x, y] of pts) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    cx += x;
    cy += y;
  }
  cx /= n;
  cy /= n;

  let sumSq = 0;
  for (const [x, y] of pts) {
    sumSq += (x - cx) * (x - cx) + (y - cy) * (y - cy);
  }
  const rms = Math.sqrt(sumSq / n);
  if (!Number.isFinite(rms) || rms < 1e-12) return null;
  const scale = Math.SQRT2 / rms;
  const normPoints: Vec2[] = pts.map(([x, y]) => [scale * (x - cx), scale * (y - cy)]);
  return { cx, cy, scale, normPoints };
}

/**
 * Transform normalized conic coefficients (in u = s*(x-cx), v = s*(y-cy)) back to original (x, y).
 */
function unnormalizeConicCoeffs(
  q: readonly [number, number, number, number, number, number],
  cx: number,
  cy: number,
  s: number
): QuadraticCoefficients {
  const [An, Bn, Cn, Dn, En, Fn] = q;
  const s2 = s * s;
  const A = An * s2;
  const B = Bn * s2;
  const C = Cn * s2;
  const D = -2 * An * s2 * cx - Bn * s2 * cy + Dn * s;
  const E = -Bn * s2 * cx - 2 * Cn * s2 * cy + En * s;
  const F =
    An * s2 * cx * cx +
    Bn * s2 * cx * cy +
    Cn * s2 * cy * cy -
    Dn * s * cx -
    En * s * cy +
    Fn;

  const norm = Math.hypot(A, B, C, D, E, F);
  if (norm <= 1e-18) {
    return { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
  }
  // Canonical sign: first significant non-zero coefficient positive
  let sign = 1;
  for (const val of [A, B, C, D, E, F]) {
    if (Math.abs(val) > 1e-12 * norm) {
      sign = val < 0 ? -1 : 1;
      break;
    }
  }
  const inv = sign / norm;
  return {
    A: A * inv,
    B: B * inv,
    C: C * inv,
    D: D * inv,
    E: E * inv,
    F: F * inv,
  };
}

/**
 * Compute orthonormal basis of ker(M) for an m x 6 matrix M (m <= 5)
 * via Householder QR with column pivoting on A = M^T (6 x m).
 *
 * Avoids normal equations M^T M completely (preserves condition number kappa(M)).
 */
function computeNullspaceQR(rows: readonly (readonly number[])[]): {
  rank: number;
  nullBasis: Array<[number, number, number, number, number, number]>;
  conditionEstimate: number;
} {
  const m = rows.length;
  const n = 6;
  // Build A = M^T as n x m (6 x m)
  const A: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: m }, (_, j) => rows[j]![i]!)
  );
  // Accumulate orthogonal Q (6 x 6) initialized to identity
  const Q: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
  );

  const diag: number[] = [];

  for (let k = 0; k < m; k++) {
    // Column pivoting: choose column p >= k with largest remaining 2-norm
    let bestCol = k;
    let bestNormSq = -1;
    for (let j = k; j < m; j++) {
      let s = 0;
      for (let i = k; i < n; i++) s += A[i]![j]! * A[i]![j]!;
      if (s > bestNormSq) {
        bestNormSq = s;
        bestCol = j;
      }
    }
    if (bestCol !== k) {
      for (let i = 0; i < n; i++) {
        const tmp = A[i]![k]!;
        A[i]![k] = A[i]![bestCol]!;
        A[i]![bestCol] = tmp;
      }
    }

    const colNorm = Math.sqrt(Math.max(0, bestNormSq));
    diag.push(colNorm);
    if (colNorm <= 1e-14) {
      continue;
    }

    // Build Householder vector v of length (n - k)
    const x0 = A[k]![k]!;
    const alpha = x0 >= 0 ? -colNorm : colNorm;
    const v: number[] = new Array(n - k);
    v[0] = x0 - alpha;
    for (let i = k + 1; i < n; i++) {
      v[i - k] = A[i]![k]!;
    }
    let vNormSq = 0;
    for (const vi of v) vNormSq += vi * vi;
    if (vNormSq <= 1e-30) continue;
    const beta = 2 / vNormSq;

    // Apply H = I - beta v v^T to A[k..n-1, k..m-1] from the left
    for (let j = k; j < m; j++) {
      let dot = 0;
      for (let i = k; i < n; i++) dot += v[i - k]! * A[i]![j]!;
      const scale = beta * dot;
      for (let i = k; i < n; i++) A[i]![j] = A[i]![j]! - scale * v[i - k]!;
    }

    // Accumulate Q <- Q * H (apply H from the right to columns k..n-1 of Q)
    for (let i = 0; i < n; i++) {
      let dot = 0;
      for (let j = k; j < n; j++) dot += Q[i]![j]! * v[j - k]!;
      const scale = beta * dot;
      for (let j = k; j < n; j++) Q[i]![j] = Q[i]![j]! - scale * v[j - k]!;
    }
  }

  const maxDiag = diag[0] ?? 0;
  const rankTol = 1e-9 * Math.max(1, maxDiag);
  let rank = 0;
  let minNonZeroDiag = maxDiag;
  for (const d of diag) {
    if (d > rankTol) {
      rank++;
      if (d < minNonZeroDiag) minNonZeroDiag = d;
    }
  }

  const conditionEstimate = minNonZeroDiag > 1e-15 ? maxDiag / minNonZeroDiag : Infinity;
  const nullBasis: Array<[number, number, number, number, number, number]> = [];
  for (let col = rank; col < n; col++) {
    nullBasis.push([
      Q[0]![col]!,
      Q[1]![col]!,
      Q[2]![col]!,
      Q[3]![col]!,
      Q[4]![col]!,
      Q[5]![col]!,
    ]);
  }

  return { rank, nullBasis, conditionEstimate };
}

function unnormalizePoint(p: Vec2, cx: number, cy: number, s: number): Vec2 {
  return [cx + p[0] / s, cy + p[1] / s];
}

function unnormalizeLine(
  line: { p1: Vec2; p2: Vec2; stdform: [number, number, number] },
  cx: number,
  cy: number,
  s: number
): { p1: Vec2; p2: Vec2; stdform: [number, number, number] } {
  const p1 = unnormalizePoint(line.p1, cx, cy, s);
  const p2 = unnormalizePoint(line.p2, cx, cy, s);
  const a = p1[1] - p2[1];
  const b = p2[0] - p1[0];
  const norm = Math.hypot(a, b) || 1;
  const an = a / norm;
  const bn = b / norm;
  const cn = -(an * p1[0] + bn * p1[1]);
  return { p1, p2, stdform: [an, bn, cn] };
}

/**
 * Analyze a conic in Hartley-normalized coordinates (O(1) coefficients) and map all geometric
 * features back to original world coordinates via the exact inverse similarity transform.
 * This preserves classification and metric accuracy across extreme coordinate magnitudes (1e-5 to 1e6).
 */
function analyzeNormalizedConicInWorld(
  qNorm: readonly [number, number, number, number, number, number],
  cx: number,
  cy: number,
  s: number,
  worldCoeffs: QuadraticCoefficients
): GeneralConicAnalysis {
  const normAnalysis = analyzeGeneralConic({
    A: qNorm[0],
    B: qNorm[1],
    C: qNorm[2],
    D: qNorm[3],
    E: qNorm[4],
    F: qNorm[5],
  });
  const invS = 1 / s;
  return {
    ...normAnalysis,
    originalCoefficients: worldCoeffs,
    center: normAnalysis.center ? unnormalizePoint(normAnalysis.center, cx, cy, s) : null,
    vertex: normAnalysis.vertex ? unnormalizePoint(normAnalysis.vertex, cx, cy, s) : null,
    vertices: normAnalysis.vertices.map((v) => unnormalizePoint(v, cx, cy, s)),
    foci: normAnalysis.foci.map((f) => unnormalizePoint(f, cx, cy, s)),
    principalAxes: normAnalysis.principalAxes.map((l) => unnormalizeLine(l, cx, cy, s)),
    directrices: normAnalysis.directrices.map((l) => unnormalizeLine(l, cx, cy, s)),
    asymptotes: normAnalysis.asymptotes.map((l) => unnormalizeLine(l, cx, cy, s)),
    degenerateLines: normAnalysis.degenerateLines.map((l) => unnormalizeLine(l, cx, cy, s)),
    semiMajor: normAnalysis.semiMajor !== null ? normAnalysis.semiMajor * invS : null,
    semiMinor: normAnalysis.semiMinor !== null ? normAnalysis.semiMinor * invS : null,
    radius: normAnalysis.radius !== null ? normAnalysis.radius * invS : null,
    focalParameter:
      normAnalysis.focalParameter !== null ? normAnalysis.focalParameter * invS : null,
  };
}

/**
 * Construct a general conic through 5 points (Phase A5.1A).
 */
export function solveConicThrough5Points(
  points: readonly [Vec2, Vec2, Vec2, Vec2, Vec2]
): ConicThrough5Result {
  const warnings: string[] = [];
  if (hasDuplicatePoints(points)) {
    return {
      ok: false,
      status: 'duplicate_points',
      coefficients: null,
      analysis: null,
      maxPointResidual: Infinity,
      rank: 0,
      conditionEstimate: Infinity,
      warnings: ['Five-point conic requires 5 distinct points.'],
    };
  }

  const norm = normalizePoints(points);
  if (!norm) {
    return {
      ok: false,
      status: 'underdetermined',
      coefficients: null,
      analysis: null,
      maxPointResidual: Infinity,
      rank: 0,
      conditionEstimate: Infinity,
      warnings: ['Points are coincident or non-finite.'],
    };
  }

  const designRows = norm.normPoints.map(([u, v]) => [u * u, u * v, v * v, u, v, 1]);
  const qr = computeNullspaceQR(designRows);

  if (qr.rank < 5 || qr.nullBasis.length !== 1) {
    return {
      ok: false,
      status: 'underdetermined',
      coefficients: null,
      analysis: null,
      maxPointResidual: Infinity,
      rank: qr.rank,
      conditionEstimate: qr.conditionEstimate,
      warnings: [
        `Design matrix rank is ${qr.rank} < 5 (e.g., 4 or more collinear points); conic is underdetermined.`,
      ],
    };
  }

  if (qr.conditionEstimate > 1e6) {
    warnings.push(
      `Near-degenerate point configuration (estimated condition number ${qr.conditionEstimate.toExponential(2)}).`
    );
  }

  const coeffs = unnormalizeConicCoeffs(qr.nullBasis[0]!, norm.cx, norm.cy, norm.scale);
  let maxPointResidual = 0;
  const coordScale = Math.max(1, 1 / norm.scale);
  const quadScale = coordScale * coordScale;
  for (const [x, y] of points) {
    const r = Math.abs(evaluateQuadraticResidual(coeffs, x, y)) / quadScale;
    if (r > maxPointResidual) maxPointResidual = r;
  }

  const analysis = analyzeNormalizedConicInWorld(
    qr.nullBasis[0]!,
    norm.cx,
    norm.cy,
    norm.scale,
    coeffs
  );
  return {
    ok: true,
    status: 'defined',
    coefficients: coeffs,
    analysis,
    maxPointResidual,
    rank: qr.rank,
    conditionEstimate: qr.conditionEstimate,
    warnings,
  };
}

/**
 * Construct all valid nondegenerate general (rotated) parabolas through 4 points (Phase A5.1B).
 * Solves the 2D conic pencil q(s, t) = s*q1 + t*q2 subject to B(s,t)^2 - 4*A(s,t)*C(s,t) = 0 in [s:t].
 */
export function solveParabolaThrough4Points(
  points: readonly [Vec2, Vec2, Vec2, Vec2]
): ParabolaThrough4Result {
  const warnings: string[] = [];
  if (hasDuplicatePoints(points)) {
    return {
      ok: false,
      status: 'duplicate_points',
      solutions: [],
      rank: 0,
      conditionEstimate: Infinity,
      warnings: ['Four-point parabola requires 4 distinct points.'],
    };
  }

  const norm = normalizePoints(points);
  if (!norm) {
    return {
      ok: false,
      status: 'underdetermined',
      solutions: [],
      rank: 0,
      conditionEstimate: Infinity,
      warnings: ['Points are coincident or non-finite.'],
    };
  }

  const designRows = norm.normPoints.map(([u, v]) => [u * u, u * v, v * v, u, v, 1]);
  const qr = computeNullspaceQR(designRows);

  if (qr.rank < 4 || qr.nullBasis.length < 2) {
    return {
      ok: false,
      status: 'underdetermined',
      solutions: [],
      rank: qr.rank,
      conditionEstimate: qr.conditionEstimate,
      warnings: [
        `Design matrix rank is ${qr.rank} < 4 (points are underdetermined); infinitely many conics exist.`,
      ],
    };
  }

  if (qr.conditionEstimate > 1e6) {
    warnings.push(
      `Near-degenerate 4-point configuration (estimated condition number ${qr.conditionEstimate.toExponential(2)}); numerical parabola classification may be sensitive to small perturbations.`
    );
  }

  const q1 = qr.nullBasis[0]!;
  const q2 = qr.nullBasis[1]!;

  // Homogeneous parabolic discriminant B(s,t)^2 - 4*A(s,t)*C(s,t) = alpha*s^2 + beta*s*t + gamma*t^2 = 0
  const [A1, B1, C1] = q1;
  const [A2, B2, C2] = q2;
  const alpha = B1 * B1 - 4 * A1 * C1;
  const beta = 2 * B1 * B2 - 4 * (A1 * C2 + A2 * C1);
  const gamma = B2 * B2 - 4 * A2 * C2;

  const polyScale = Math.max(Math.abs(alpha), Math.abs(beta), Math.abs(gamma));
  if (polyScale <= 1e-11) {
    return {
      ok: false,
      status: 'underdetermined',
      solutions: [],
      rank: qr.rank,
      conditionEstimate: qr.conditionEstimate,
      warnings: ['Parabolic discriminant polynomial vanishes identically across the pencil.'],
    };
  }

  // Collect projective roots [s:t] (normalized to s^2 + t^2 = 1)
  const projRoots: Array<[number, number]> = [];
  const pushProj = (s: number, t: number) => {
    const len = Math.hypot(s, t);
    if (len <= 1e-15) return;
    let sn = s / len;
    let tn = t / len;
    if (sn < -1e-12 || (Math.abs(sn) <= 1e-12 && tn < 0)) {
      sn = -sn;
      tn = -tn;
    }
    if (!projRoots.some(([ps, pt]) => Math.hypot(ps - sn, pt - tn) < 1e-6)) {
      projRoots.push([sn, tn]);
    }
  };

  if (Math.abs(alpha) <= 1e-11 * polyScale) {
    // Root at infinity: [s:t] = [1:0] (t = 0)
    pushProj(1, 0);
    if (Math.abs(beta) > 1e-11 * polyScale) {
      pushProj(-gamma, beta);
    }
  } else {
    const disc = beta * beta - 4 * alpha * gamma;
    const discScale = beta * beta + 4 * Math.abs(alpha * gamma);
    if (disc < -1e-9 * Math.max(1, discScale)) {
      return {
        ok: false,
        status: 'no_parabola',
        solutions: [],
        rank: qr.rank,
        conditionEstimate: qr.conditionEstimate,
        warnings: [
          'No real parabola passes through these 4 points (e.g., one point lies strictly inside the convex hull of the other three).',
        ],
      };
    }
    if (Math.abs(disc) <= 1e-9 * Math.max(1, discScale)) {
      pushProj(-beta, 2 * alpha);
    } else {
      const sqrtD = Math.sqrt(Math.max(0, disc));
      // Numerically stable quadratic roots (avoiding catastrophic cancellation)
      const qTerm = -0.5 * (beta + (beta >= 0 ? sqrtD : -sqrtD));
      if (Math.abs(qTerm) > 1e-15) {
        pushProj(qTerm, alpha);
        pushProj(gamma, qTerm);
      } else {
        pushProj((-beta + sqrtD) / (2 * alpha), 1);
        pushProj((-beta - sqrtD) / (2 * alpha), 1);
      }
    }
  }

  // Evaluate each projective root, verify residuals & strictly require nondegenerate 'parabola'
  const solutions: ParabolaCandidate[] = [];
  let rejectedDegenerate = 0;
  const coordScale = Math.max(1, 1 / norm.scale);
  const quadScale = coordScale * coordScale;

  for (const [s, t] of projRoots) {
    const qNorm: [number, number, number, number, number, number] = [
      s * q1[0] + t * q2[0],
      s * q1[1] + t * q2[1],
      s * q1[2] + t * q2[2],
      s * q1[3] + t * q2[3],
      s * q1[4] + t * q2[4],
      s * q1[5] + t * q2[5],
    ];
    const coeffs = unnormalizeConicCoeffs(qNorm, norm.cx, norm.cy, norm.scale);
    const analysis = analyzeNormalizedConicInWorld(qNorm, norm.cx, norm.cy, norm.scale, coeffs);

    if (analysis.classification !== 'parabola') {
      rejectedDegenerate++;
      continue;
    }

    let maxPointResidual = 0;
    for (const [x, y] of points) {
      const r = Math.abs(evaluateQuadraticResidual(coeffs, x, y)) / quadScale;
      if (r > maxPointResidual) maxPointResidual = r;
    }

    if (maxPointResidual > 1e-4) {
      warnings.push(`Rejected candidate parabola with large residual ${maxPointResidual.toExponential(2)}.`);
      continue;
    }

    // Deterministic canonical orientation angle in [0, pi) for stable branch sorting
    let axisAngleRad = analysis.rotationAngleRad ?? 0;
    axisAngleRad = ((axisAngleRad % Math.PI) + Math.PI) % Math.PI;
    solutions.push({
      coefficients: coeffs,
      analysis,
      maxPointResidual,
      axisAngleRad,
    });
  }

  solutions.sort((a, b) => a.axisAngleRad - b.axisAngleRad);

  if (
    solutions.length === 2 &&
    Math.min(
      Math.abs(solutions[1]!.axisAngleRad - solutions[0]!.axisAngleRad),
      Math.PI - Math.abs(solutions[1]!.axisAngleRad - solutions[0]!.axisAngleRad)
    ) < 0.08
  ) {
    warnings.push(
      'Two parabola branches are nearly merging; branchIndex ordering by canonical axis angle in [0, π) may swap under small point movements.'
    );
  }

  if (solutions.length === 0) {
    const status: ParabolaThrough4Status =
      rejectedDegenerate > 0 ? 'degenerate_only' : 'no_parabola';
    warnings.push(
      rejectedDegenerate > 0
        ? 'All B²−4AC=0 candidates in the pencil are degenerate (parallel or coincident lines); no nondegenerate parabola exists.'
        : 'No valid nondegenerate parabola found through these 4 points.'
    );
    return {
      ok: false,
      status,
      solutions: [],
      rank: qr.rank,
      conditionEstimate: qr.conditionEstimate,
      warnings,
    };
  }

  return {
    ok: true,
    status: solutions.length >= 2 ? 'two_parabolas' : 'one_parabola',
    solutions,
    rank: qr.rank,
    conditionEstimate: qr.conditionEstimate,
    warnings,
  };
}
