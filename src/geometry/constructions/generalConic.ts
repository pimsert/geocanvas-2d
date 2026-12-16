/**
 * General 2D Conic Analysis, Classification, Analytic Features & Canonical Sampling (Phase A1D–A1F).
 *
 * Analyzes:
 *   A*x^2 + B*x*y + C*y^2 + D*x + E*y + F = 0
 * in matrix form:
 *   x^T Q x + b^T x + c = 0,   Q = [[A, B/2], [B/2, C]], b = [D, E], c = F.
 *
 * Pure TypeScript (zero React/DOM/JSXGraph dependencies).
 * Parabola focal-parameter convention: u^2 = 4*p*v with p > 0 (focus at v = +p, directrix at v = -p).
 */

import type { QuadraticCoefficients } from '../../mathematics/quadraticPolynomial';
import type { BoundingBox } from '../model/document';
import type { PolylineSegment } from './functionsAndConics';
import type { Vec2 } from './intersections';

/** Domain-specific relative numerical tolerances (scale-invariant IEEE-754 float64). */
export const CONIC_TOLERANCES = {
  COEFF_ZERO_REL: 1e-11,
  EIGEN_RANK_REL: 1e-8,
  CONST_ZERO_REL: 1e-8,
  LINEAR_ZERO_REL: 1e-8,
  ISOTROPY_REL: 1e-6,
  NEAR_DEGENERATE_REL: 1e-4,
  MIN_ABS: 1e-14,
} as const;

export type ConicClassificationKind =
  | 'circle'
  | 'ellipse'
  | 'hyperbola'
  | 'parabola'
  | 'intersecting_lines'
  | 'parallel_lines'
  | 'repeated_line'
  | 'single_line'
  | 'single_point'
  | 'empty_set'
  | 'entire_plane';

export type ConicNumericalConfidence = 'high' | 'uncertain_near_degenerate';

export interface ConicLineFeature {
  p1: Vec2;
  p2: Vec2;
  /** Standard form a*x + b*y + c = 0 */
  stdform: [number, number, number];
}

export interface GeneralConicAnalysis {
  originalCoefficients: QuadraticCoefficients;
  normalizedCoefficients: QuadraticCoefficients;
  normalizationScale: number;
  Q: [[number, number], [number, number]];
  b: Vec2;
  c: number;
  /** Eigenvalues of normalized Q sorted by descending |lambda| */
  eigenvalues: [number, number];
  /** Orthonormal right-handed eigenvectors [v1, v2] (det = +1) */
  eigenvectors: [Vec2, Vec2];
  /** True when |lambda1 - lambda2| <= ISOTROPY_REL * |lambda1| (basis is non-unique) */
  hasRepeatedEigenvalues: boolean;
  rankQ: 0 | 1 | 2;
  signature: { positive: number; negative: number; zero: number };
  conditionNumber: number;
  classification: ConicClassificationKind;
  confidence: ConicNumericalConfidence;
  labelTh: string;
  labelEn: string;
  /** Rotation angle of primary principal direction in radians (-pi, pi] */
  rotationAngleRad: number;
  /** Unique center (circle/ellipse/hyperbola/intersecting_lines/single_point) */
  center: Vec2 | null;
  /** Parabola vertex */
  vertex: Vec2 | null;
  /** Principal axis unit directions (empty when repeated eigenvalues or rank 0) */
  principalDirections: Vec2[];
  /** Principal axis lines through center/vertex */
  principalAxes: ConicLineFeature[];
  /** Semi-major axis length a (ellipse/hyperbola) or radius (circle) */
  semiMajor: number | null;
  /** Semi-minor axis length b (ellipse/hyperbola) or radius (circle) */
  semiMinor: number | null;
  /** Circle radius */
  radius: number | null;
  /** Focal distance c_f (ellipse/hyperbola) or focal parameter p > 0 in u^2 = 4pv (parabola) */
  focalParameter: number | null;
  /** Eccentricity e (0 for circle, (0,1) ellipse, 1 parabola, >1 hyperbola) */
  eccentricity: number | null;
  /** Area (circle/ellipse only) */
  area: number | null;
  /** Circumference (circle only) */
  circumference: number | null;
  vertices: Vec2[];
  coVertices: Vec2[];
  foci: Vec2[];
  directrices: ConicLineFeature[];
  asymptotes: ConicLineFeature[];
  /** Degenerate line set (for single_line, repeated_line, parallel_lines, intersecting_lines) */
  degenerateLines: ConicLineFeature[];
  /** Canonical equation in principal coordinates (u, v) */
  canonicalLatex: string;
  /** Original equation formatted in safe LaTeX */
  originalLatex: string;
  warnings: string[];
}

const LABELS: Record<ConicClassificationKind, { th: string; en: string }> = {
  circle: { th: 'วงกลม', en: 'Circle' },
  ellipse: { th: 'วงรี', en: 'Ellipse' },
  hyperbola: { th: 'ไฮเพอร์โบลา', en: 'Hyperbola' },
  parabola: { th: 'พาราโบลา', en: 'Parabola' },
  intersecting_lines: { th: 'เส้นตรงตัดกัน 2 เส้น', en: 'Intersecting Lines' },
  parallel_lines: { th: 'เส้นตรงขนานกัน 2 เส้น', en: 'Distinct Parallel Lines' },
  repeated_line: { th: 'เส้นตรงซ้อนทับกัน', en: 'Repeated Line' },
  single_line: { th: 'เส้นตรง 1 เส้น', en: 'Single Line' },
  single_point: { th: 'จุดเดียว', en: 'Single Point' },
  empty_set: { th: 'เซตว่าง (ไม่มีจุดจริง)', en: 'Empty Set (No Real Points)' },
  entire_plane: { th: 'ระนาบทั้งหมด', en: 'Entire Plane' },
};

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const cleaned = Math.abs(n) < 1e-9 ? 0 : Math.round(n * 1000) / 1000;
  return Number.isInteger(cleaned) ? String(cleaned) : cleaned.toFixed(3).replace(/\.?0+$/, '');
}

function makeLineThrough(pt: Vec2, dir: Vec2): ConicLineFeature {
  const len = Math.hypot(dir[0], dir[1]) || 1;
  const ux = dir[0] / len;
  const uy = dir[1] / len;
  const p1: Vec2 = [pt[0], pt[1]];
  const p2: Vec2 = [pt[0] + ux, pt[1] + uy];
  // Normal (-uy, ux): (-uy)(x - px) + ux(y - py) = 0
  const a = -uy;
  const b = ux;
  const c = -(a * pt[0] + b * pt[1]);
  return { p1, p2, stdform: [a, b, c] };
}

function makeLineFromStd(a: number, b: number, c: number): ConicLineFeature {
  const norm = Math.hypot(a, b) || 1;
  const na = a / norm;
  const nb = b / norm;
  const nc = c / norm;
  // Closest point to origin on na*x + nb*y + nc = 0 is (-na*nc, -nb*nc)
  const px = -na * nc;
  const py = -nb * nc;
  // Direction perpendicular to normal is (-nb, na)
  return {
    p1: [px, py],
    p2: [px - nb, py + na],
    stdform: [na, nb, nc],
  };
}

export function formatQuadraticLatex(c: QuadraticCoefficients): string {
  const terms: string[] = [];
  const pushTerm = (coeff: number, sym: string) => {
    if (Math.abs(coeff) < 1e-11) return;
    const absVal = Math.abs(coeff);
    const sign = coeff < 0 ? '-' : '+';
    const numStr = sym && Math.abs(absVal - 1) < 1e-9 ? '' : fmt(absVal);
    if (terms.length === 0) {
      terms.push(`${coeff < 0 ? '-' : ''}${numStr}${sym}`);
    } else {
      terms.push(`${sign} ${numStr}${sym}`);
    }
  };
  pushTerm(c.A, 'x^2');
  pushTerm(c.B, 'xy');
  pushTerm(c.C, 'y^2');
  pushTerm(c.D, 'x');
  pushTerm(c.E, 'y');
  pushTerm(c.F, '');
  if (terms.length === 0) return '0 = 0';
  return `${terms.join(' ')} = 0`;
}

/**
 * Evaluate Q(x, y) = A*x^2 + B*x*y + C*y^2 + D*x + E*y + F directly.
 */
export function evaluateQuadraticResidual(c: QuadraticCoefficients, x: number, y: number): number {
  return c.A * x * x + c.B * x * y + c.C * y * y + c.D * x + c.E * y + c.F;
}

/**
 * Numerically stable 2x2 symmetric eigensolver for Q = [[a, q12], [q12, c]].
 * Uses hypot + determinant-quotient for cancellation-free smaller eigenvalue.
 */
export function eigenSymmetric2x2(
  a: number,
  q12: number,
  c: number
): {
  values: [number, number];
  vectors: [Vec2, Vec2];
  hasRepeated: boolean;
} {
  const trace = a + c;
  const diff = a - c;
  const rad = Math.hypot(diff, 2 * q12);
  const scale = Math.max(Math.abs(a), Math.abs(c), Math.abs(q12), 1e-30);

  // Larger-magnitude eigenvalue avoids cancellation
  const signT = trace >= 0 ? 1 : -1;
  let lam1 = 0.5 * (trace + signT * rad);
  let lam2: number;
  if (Math.abs(lam1) > CONIC_TOLERANCES.MIN_ABS) {
    // Determinant via stable difference (a*c - q12*q12)
    const det = a * c - q12 * q12;
    lam2 = det / lam1;
  } else {
    lam2 = 0.5 * (trace - signT * rad);
  }

  // Sort by descending |lambda|; break ties with positive first
  if (Math.abs(lam2) > Math.abs(lam1) || (Math.abs(lam2) === Math.abs(lam1) && lam2 > lam1)) {
    const tmp = lam1;
    lam1 = lam2;
    lam2 = tmp;
  }

  const hasRepeated = rad <= CONIC_TOLERANCES.ISOTROPY_REL * scale;
  let v1: Vec2;
  if (hasRepeated) {
    v1 = [1, 0];
  } else {
    // Pick larger-norm row of (Q - lam1*I) to maximize numerical accuracy
    const r1x = -q12;
    const r1y = a - lam1;
    const r2x = c - lam1;
    const r2y = -q12;
    const n1 = Math.hypot(r1x, r1y);
    const n2 = Math.hypot(r2x, r2y);
    if (n1 >= n2 && n1 > 1e-30) {
      v1 = [r1x / n1, r1y / n1];
    } else if (n2 > 1e-30) {
      v1 = [r2x / n2, r2y / n2];
    } else {
      v1 = [1, 0];
    }
    // Canonicalize half-plane sign of v1 for deterministic orientation
    if (v1[0] < -1e-12 || (Math.abs(v1[0]) <= 1e-12 && v1[1] < 0)) {
      v1 = [-v1[0], -v1[1]];
    }
  }
  const v2: Vec2 = [-v1[1], v1[0]]; // right-handed orthonormal (det = +1)

  return {
    values: [lam1, lam2],
    vectors: [v1, v2],
    hasRepeated,
  };
}

/**
 * Perform full scale-invariant numerical linear-algebra analysis of Ax^2 + Bxy + Cy^2 + Dx + Ey + F = 0.
 */
export function analyzeGeneralConic(raw: QuadraticCoefficients): GeneralConicAnalysis {
  const warnings: string[] = [];
  const S = Math.max(
    Math.abs(raw.A),
    Math.abs(raw.B),
    Math.abs(raw.C),
    Math.abs(raw.D),
    Math.abs(raw.E),
    Math.abs(raw.F)
  );

  const originalLatex = formatQuadraticLatex(raw);

  if (!Number.isFinite(S) || S === 0) {
    return {
      originalCoefficients: { ...raw },
      normalizedCoefficients: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 },
      normalizationScale: 0,
      Q: [
        [0, 0],
        [0, 0],
      ],
      b: [0, 0],
      c: 0,
      eigenvalues: [0, 0],
      eigenvectors: [
        [1, 0],
        [0, 1],
      ],
      hasRepeatedEigenvalues: true,
      rankQ: 0,
      signature: { positive: 0, negative: 0, zero: 2 },
      conditionNumber: Number.POSITIVE_INFINITY,
      classification: 'entire_plane',
      confidence: 'high',
      labelTh: LABELS.entire_plane.th,
      labelEn: LABELS.entire_plane.en,
      rotationAngleRad: 0,
      center: null,
      vertex: null,
      principalDirections: [],
      principalAxes: [],
      semiMajor: null,
      semiMinor: null,
      radius: null,
      focalParameter: null,
      eccentricity: null,
      area: null,
      circumference: null,
      vertices: [],
      coVertices: [],
      foci: [],
      directrices: [],
      asymptotes: [],
      degenerateLines: [],
      canonicalLatex: '0 = 0',
      originalLatex,
      warnings: ['All coefficients are zero; equation holds on the entire plane.'],
    };
  }

  // Normalize all coefficients by max magnitude S for scale invariance
  let a = raw.A / S;
  let bxy = raw.B / S;
  let c = raw.C / S;
  let d = raw.D / S;
  let e = raw.E / S;
  let f = raw.F / S;

  const eig0 = eigenSymmetric2x2(a, 0.5 * bxy, c);
  // Canonicalize global equation sign so leading nonzero eigenvalue is positive
  if (eig0.values[0] < -CONIC_TOLERANCES.EIGEN_RANK_REL) {
    a = -a;
    bxy = -bxy;
    c = -c;
    d = -d;
    e = -e;
    f = -f;
  }

  const normalizedCoefficients: QuadraticCoefficients = { A: a, B: bxy, C: c, D: d, E: e, F: f };
  const Q: [[number, number], [number, number]] = [
    [a, 0.5 * bxy],
    [0.5 * bxy, c],
  ];
  const eig = eigenSymmetric2x2(a, 0.5 * bxy, c);
  const [lam1, lam2] = eig.values;
  const [v1, v2] = eig.vectors;
  const qScale = Math.max(Math.abs(lam1), Math.abs(lam2), 1e-30);
  const rankTol = Math.max(CONIC_TOLERANCES.MIN_ABS, CONIC_TOLERANCES.EIGEN_RANK_REL);
  const linTol = Math.max(CONIC_TOLERANCES.MIN_ABS, CONIC_TOLERANCES.LINEAR_ZERO_REL);
  const constTol = Math.max(CONIC_TOLERANCES.MIN_ABS, CONIC_TOLERANCES.CONST_ZERO_REL);

  const nz1 = Math.abs(lam1) > rankTol;
  const nz2 = Math.abs(lam2) > rankTol;
  const rankQ: 0 | 1 | 2 = nz1 && nz2 ? 2 : nz1 ? 1 : 0;

  let positive = 0;
  let negative = 0;
  let zero = 0;
  for (const lam of [lam1, lam2]) {
    if (lam > rankTol) positive++;
    else if (lam < -rankTol) negative++;
    else zero++;
  }

  const conditionNumber =
    rankQ === 2 ? Math.abs(lam1) / Math.max(Math.abs(lam2), 1e-30) : rankQ === 1 ? 1 : Number.POSITIVE_INFINITY;

  let confidence: ConicNumericalConfidence = 'high';
  if (rankQ === 2 && conditionNumber > 1 / CONIC_TOLERANCES.NEAR_DEGENERATE_REL) {
    confidence = 'uncertain_near_degenerate';
    warnings.push(`High eigenvalue condition number (${conditionNumber.toExponential(2)}); conic is near-degenerate.`);
  }
  if (rankQ === 1 && Math.abs(lam2) > CONIC_TOLERANCES.MIN_ABS && Math.abs(lam2) / qScale > 1e-10) {
    warnings.push(`Second eigenvalue (${lam2.toExponential(2)}) is near rank threshold.`);
  }

  // Linear terms in eigenbasis
  const b1 = d * v1[0] + e * v1[1];
  const b2 = d * v2[0] + e * v2[1];

  let classification: ConicClassificationKind;
  let center: Vec2 | null = null;
  let vertex: Vec2 | null = null;
  let principalDirections: Vec2[] = [];
  let principalAxes: ConicLineFeature[] = [];
  let semiMajor: number | null = null;
  let semiMinor: number | null = null;
  let radius: number | null = null;
  let focalParameter: number | null = null;
  let eccentricity: number | null = null;
  let area: number | null = null;
  let circumference: number | null = null;
  let vertices: Vec2[] = [];
  let coVertices: Vec2[] = [];
  let foci: Vec2[] = [];
  let directrices: ConicLineFeature[] = [];
  let asymptotes: ConicLineFeature[] = [];
  let degenerateLines: ConicLineFeature[] = [];
  let canonicalLatex: string;
  let rotationAngleRad = Math.atan2(v1[1], v1[0]);

  if (rankQ === 0) {
    const linNorm = Math.hypot(d, e);
    if (linNorm > linTol) {
      classification = 'single_line';
      degenerateLines = [makeLineFromStd(d, e, f)];
      canonicalLatex = formatQuadraticLatex({ A: 0, B: 0, C: 0, D: d, E: e, F: f });
      rotationAngleRad = Math.atan2(e, d);
    } else if (Math.abs(f) <= constTol) {
      classification = 'entire_plane';
      canonicalLatex = '0 = 0';
    } else {
      classification = 'empty_set';
      canonicalLatex = `${fmt(f)} = 0`;
    }
  } else if (rankQ === 2) {
    const u0 = -b1 / (2 * lam1);
    const v0 = -b2 / (2 * lam2);
    center = [u0 * v1[0] + v0 * v2[0], u0 * v1[1] + v0 * v2[1]];
    const f0 = f - (b1 * b1) / (4 * lam1) - (b2 * b2) / (4 * lam2);
    const f0Scale = Math.max(1, Math.abs(f), (b1 * b1) / Math.abs(4 * lam1), (b2 * b2) / Math.abs(4 * lam2));
    const f0Tol = constTol * f0Scale;

    if (Math.abs(f0) > f0Tol && Math.abs(f0) < CONIC_TOLERANCES.NEAR_DEGENERATE_REL * f0Scale) {
      confidence = 'uncertain_near_degenerate';
      warnings.push('Completed-square constant is near zero; classification is near-degenerate.');
    }

    if (lam1 * lam2 > 0) {
      // Definite quadratic form (both eigenvalues positive after sign canonicalization)
      if (Math.abs(f0) <= f0Tol) {
        classification = 'single_point';
        canonicalLatex = `${fmt(lam1)}u^2 + ${fmt(lam2)}v^2 = 0`;
      } else if (f0 > f0Tol) {
        classification = 'empty_set';
        canonicalLatex = `${fmt(lam1)}u^2 + ${fmt(lam2)}v^2 = -${fmt(f0)}`;
      } else {
        const rhs = -f0;
        const r1 = Math.sqrt(rhs / lam1);
        const r2 = Math.sqrt(rhs / lam2);

        if (eig.hasRepeated) {
          classification = 'circle';
          const radVal = 0.5 * (r1 + r2);
          radius = radVal;
          semiMajor = radVal;
          semiMinor = radVal;
          eccentricity = 0;
          area = Math.PI * radVal * radVal;
          circumference = 2 * Math.PI * radVal;
          rotationAngleRad = 0;
          principalDirections = [];
          principalAxes = [];
          foci = [center];
          directrices = []; // Circle has no finite directrices
          canonicalLatex = `u^2 + v^2 = ${fmt(radVal * radVal)}`;
          warnings.push('Repeated eigenvalues: principal axes of a circle are non-unique.');
        } else {
          classification = 'ellipse';
          // Major axis corresponds to the SMALLER eigenvalue (larger semi-axis length)
          const majorIs1 = r1 >= r2;
          const eMaj: Vec2 = majorIs1 ? v1 : v2;
          const eMin: Vec2 = majorIs1 ? v2 : v1;
          const aSemi = majorIs1 ? r1 : r2;
          const bSemi = majorIs1 ? r2 : r1;
          const cf = Math.sqrt(Math.max(0, aSemi * aSemi - bSemi * bSemi));
          const ecc = cf / aSemi;

          semiMajor = aSemi;
          semiMinor = bSemi;
          focalParameter = cf;
          eccentricity = ecc;
          area = Math.PI * aSemi * bSemi;
          rotationAngleRad = Math.atan2(eMaj[1], eMaj[0]);
          principalDirections = [eMaj, eMin];
          principalAxes = [makeLineThrough(center, eMaj), makeLineThrough(center, eMin)];
          vertices = [
            [center[0] + aSemi * eMaj[0], center[1] + aSemi * eMaj[1]],
            [center[0] - aSemi * eMaj[0], center[1] - aSemi * eMaj[1]],
          ];
          coVertices = [
            [center[0] + bSemi * eMin[0], center[1] + bSemi * eMin[1]],
            [center[0] - bSemi * eMin[0], center[1] - bSemi * eMin[1]],
          ];
          foci = [
            [center[0] + cf * eMaj[0], center[1] + cf * eMaj[1]],
            [center[0] - cf * eMaj[0], center[1] - cf * eMaj[1]],
          ];
          if (ecc > 1e-8) {
            const dDist = aSemi / ecc;
            directrices = [
              makeLineThrough([center[0] + dDist * eMaj[0], center[1] + dDist * eMaj[1]], eMin),
              makeLineThrough([center[0] - dDist * eMaj[0], center[1] - dDist * eMaj[1]], eMin),
            ];
          }
          canonicalLatex = `\\frac{u^2}{${fmt(aSemi * aSemi)}} + \\frac{v^2}{${fmt(bSemi * bSemi)}} = 1`;
        }
      }
    } else {
      // Indefinite quadratic form (lam1 > 0, lam2 < 0)
      if (Math.abs(f0) <= f0Tol) {
        classification = 'intersecting_lines';
        const slope = Math.sqrt(Math.abs(lam1 / lam2));
        const dA: Vec2 = [v1[0] + slope * v2[0], v1[1] + slope * v2[1]];
        const dB: Vec2 = [v1[0] - slope * v2[0], v1[1] - slope * v2[1]];
        degenerateLines = [makeLineThrough(center, dA), makeLineThrough(center, dB)];
        principalDirections = [v1, v2];
        principalAxes = [makeLineThrough(center, v1), makeLineThrough(center, v2)];
        canonicalLatex = `${fmt(lam1)}u^2 - ${fmt(Math.abs(lam2))}v^2 = 0`;
      } else {
        classification = 'hyperbola';
        // Transverse axis has eigenvalue with opposite sign to f0: lam_t * u^2 - |lam_c| * v^2 = -f0
        const transIs1 = lam1 * f0 < 0;
        const eTrans: Vec2 = transIs1 ? v1 : v2;
        const eConj: Vec2 = transIs1 ? v2 : v1;
        const lamT = Math.abs(transIs1 ? lam1 : lam2);
        const lamC = Math.abs(transIs1 ? lam2 : lam1);
        const aSemi = Math.sqrt(Math.abs(f0) / lamT);
        const bSemi = Math.sqrt(Math.abs(f0) / lamC);
        const cf = Math.hypot(aSemi, bSemi);
        const ecc = cf / aSemi;

        semiMajor = aSemi;
        semiMinor = bSemi;
        focalParameter = cf;
        eccentricity = ecc;
        rotationAngleRad = Math.atan2(eTrans[1], eTrans[0]);
        principalDirections = [eTrans, eConj];
        principalAxes = [makeLineThrough(center, eTrans), makeLineThrough(center, eConj)];
        vertices = [
          [center[0] + aSemi * eTrans[0], center[1] + aSemi * eTrans[1]],
          [center[0] - aSemi * eTrans[0], center[1] - aSemi * eTrans[1]],
        ];
        foci = [
          [center[0] + cf * eTrans[0], center[1] + cf * eTrans[1]],
          [center[0] - cf * eTrans[0], center[1] - cf * eTrans[1]],
        ];
        const dDist = aSemi / ecc;
        directrices = [
          makeLineThrough([center[0] + dDist * eTrans[0], center[1] + dDist * eTrans[1]], eConj),
          makeLineThrough([center[0] - dDist * eTrans[0], center[1] - dDist * eTrans[1]], eConj),
        ];
        asymptotes = [
          makeLineThrough(center, [aSemi * eTrans[0] + bSemi * eConj[0], aSemi * eTrans[1] + bSemi * eConj[1]]),
          makeLineThrough(center, [aSemi * eTrans[0] - bSemi * eConj[0], aSemi * eTrans[1] - bSemi * eConj[1]]),
        ];
        canonicalLatex = `\\frac{u^2}{${fmt(aSemi * aSemi)}} - \\frac{v^2}{${fmt(bSemi * bSemi)}} = 1`;
      }
    }
  } else {
    // Rank 1: lam1 > 0, lam2 ≈ 0
    const u0 = -b1 / (2 * lam1);
    const f1 = f - (b1 * b1) / (4 * lam1);
    const f1Scale = Math.max(1, Math.abs(f), (b1 * b1) / Math.abs(4 * lam1));
    const f1Tol = constTol * f1Scale;

    if (Math.abs(b2) > linTol) {
      classification = 'parabola';
      const v0 = -f1 / b2;
      vertex = [u0 * v1[0] + v0 * v2[0], u0 * v1[1] + v0 * v2[1]];
      // lam1 * u'^2 + b2 * v' = 0  =>  u'^2 = (-b2/lam1) * v' = 4*p * v_open
      const openSign = -b2 / lam1 >= 0 ? 1 : -1;
      const eOpen: Vec2 = [openSign * v2[0], openSign * v2[1]];
      const pVal = Math.abs(b2) / (4 * Math.abs(lam1));

      focalParameter = pVal;
      eccentricity = 1;
      rotationAngleRad = Math.atan2(eOpen[1], eOpen[0]);
      principalDirections = [eOpen, v1];
      principalAxes = [makeLineThrough(vertex, eOpen)];
      vertices = [vertex];
      foci = [[vertex[0] + pVal * eOpen[0], vertex[1] + pVal * eOpen[1]]];
      directrices = [
        makeLineThrough([vertex[0] - pVal * eOpen[0], vertex[1] - pVal * eOpen[1]], v1),
      ];
      canonicalLatex = `u^2 = ${fmt(4 * pVal)}v`;
    } else if (Math.abs(f1) <= f1Tol) {
      classification = 'repeated_line';
      const pt: Vec2 = [u0 * v1[0], u0 * v1[1]];
      degenerateLines = [makeLineThrough(pt, v2)];
      canonicalLatex = 'u^2 = 0';
    } else if (-f1 / lam1 > 0) {
      classification = 'parallel_lines';
      const delta = Math.sqrt(-f1 / lam1);
      const pPos: Vec2 = [(u0 + delta) * v1[0], (u0 + delta) * v1[1]];
      const pNeg: Vec2 = [(u0 - delta) * v1[0], (u0 - delta) * v1[1]];
      degenerateLines = [makeLineThrough(pPos, v2), makeLineThrough(pNeg, v2)];
      canonicalLatex = `u^2 = ${fmt(delta * delta)}`;
    } else {
      classification = 'empty_set';
      canonicalLatex = `u^2 = -${fmt(Math.abs(f1 / lam1))}`;
    }
  }

  return {
    originalCoefficients: { ...raw },
    normalizedCoefficients,
    normalizationScale: S,
    Q,
    b: [d, e],
    c: f,
    eigenvalues: [lam1, lam2],
    eigenvectors: [v1, v2],
    hasRepeatedEigenvalues: eig.hasRepeated,
    rankQ,
    signature: { positive, negative, zero },
    conditionNumber,
    classification,
    confidence,
    labelTh: LABELS[classification].th,
    labelEn: LABELS[classification].en,
    rotationAngleRad,
    center,
    vertex,
    principalDirections,
    principalAxes,
    semiMajor,
    semiMinor,
    radius,
    focalParameter,
    eccentricity,
    area,
    circumference,
    vertices,
    coVertices,
    foci,
    directrices,
    asymptotes,
    degenerateLines,
    canonicalLatex,
    originalLatex,
    warnings,
  };
}

/**
 * Liang-Barsky clip of an infinite line through (p1, p2) against a bounding box.
 */
export function clipLineToBBox(line: ConicLineFeature, bbox: BoundingBox): [Vec2, Vec2] | null {
  const [xMin, yMax, xMax, yMin] = bbox;
  const dx = line.p2[0] - line.p1[0];
  const dy = line.p2[1] - line.p1[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return null;
  const ux = dx / len;
  const uy = dy / len;

  const diag = Math.hypot(xMax - xMin, yMax - yMin) * 2 + 20;
  const ax = line.p1[0] - ux * diag;
  const ay = line.p1[1] - uy * diag;
  const bx = line.p1[0] + ux * diag;
  const by = line.p1[1] + uy * diag;

  const sdx = bx - ax;
  const sdy = by - ay;
  let t0 = 0;
  let t1 = 1;
  const checks: Array<[number, number]> = [
    [-sdx, ax - xMin],
    [sdx, xMax - ax],
    [-sdy, ay - yMin],
    [sdy, yMax - ay],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  if (t1 <= t0) return null;
  return [
    [ax + t0 * sdx, ay + t0 * sdy],
    [ax + t1 * sdx, ay + t1 * sdy],
  ];
}

export interface ConicSamplingOptions {
  /** Target maximum chord deviation from exact analytic curve in CSS pixels (default 0.45; export 0.2). */
  chordTolPx?: number;
  /** Reference viewport width in pixels for converting chordTolPx to world units (default 1000). */
  viewportWidthPx?: number;
  /** Maximum adaptive subdivision depth per seed interval (default 11). */
  maxDepth?: number;
  /** Maximum total vertices emitted per branch (default 900). */
  maxPoints?: number;
}

function pointToSegmentDistSq(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-24) {
    const px = p[0] - a[0];
    const py = p[1] - a[1];
    return px * px + py * py;
  }
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq));
  const projX = a[0] + t * dx;
  const projY = a[1] + t * dy;
  const ex = p[0] - projX;
  const ey = p[1] - projY;
  return ex * ex + ey * ey;
}

function pointInBox(p: Vec2, box: BoundingBox): boolean {
  return p[0] >= box[0] && p[0] <= box[2] && p[1] >= box[3] && p[1] <= box[1];
}

function segmentMayEnterBox(a: Vec2, b: Vec2, box: BoundingBox): boolean {
  const minX = Math.min(a[0], b[0]);
  const maxX = Math.max(a[0], b[0]);
  const minY = Math.min(a[1], b[1]);
  const maxY = Math.max(a[1], b[1]);
  return maxX >= box[0] && minX <= box[2] && maxY >= box[3] && minY <= box[1];
}

/**
 * Adaptive recursive midpoint-chord subdivision for an exact analytic curve P(t).
 * Refines wherever the exact analytic midpoint (or quarter-points) deviate from the chord by > worldTol.
 */
function adaptiveSampleParametric(
  evalPt: (t: number) => Vec2,
  seedParams: readonly number[],
  extBox: BoundingBox,
  worldTol: number,
  maxDepth: number,
  maxPoints: number,
  clipToExtBox: boolean
): PolylineSegment[] {
  const tolSq = worldTol * worldTol;
  const rawPts: Vec2[] = [];

  const subdivide = (t0: number, p0: Vec2, t1: number, p1: Vec2, depth: number): void => {
    if (rawPts.length >= maxPoints) {
      rawPts.push(p1);
      return;
    }
    const tm = 0.5 * (t0 + t1);
    const pm = evalPt(tm);

    // Skip deep refinement for segments completely outside the extended viewport
    const relevant =
      !clipToExtBox ||
      pointInBox(p0, extBox) ||
      pointInBox(p1, extBox) ||
      pointInBox(pm, extBox) ||
      segmentMayEnterBox(p0, p1, extBox);

    if (relevant && depth < maxDepth) {
      const distSq = pointToSegmentDistSq(pm, p0, p1);
      if (distSq > tolSq) {
        subdivide(t0, p0, tm, pm, depth + 1);
        subdivide(tm, pm, t1, p1, depth + 1);
        return;
      }
      // Guard against inflection/high-curvature asymmetry by checking one quarter-point when chord is long
      const chordSq = (p1[0] - p0[0]) ** 2 + (p1[1] - p0[1]) ** 2;
      if (chordSq > 16 * tolSq && depth < maxDepth - 1) {
        const pq = evalPt(0.25 * t0 + 0.75 * t1);
        if (pointToSegmentDistSq(pq, p0, p1) > tolSq) {
          subdivide(t0, p0, tm, pm, depth + 1);
          subdivide(tm, pm, t1, p1, depth + 1);
          return;
        }
      }
    }
    rawPts.push(p1);
  };

  if (seedParams.length < 2) return [];
  const firstPt = evalPt(seedParams[0]!);
  rawPts.push(firstPt);
  let prevT = seedParams[0]!;
  let prevP = firstPt;
  for (let i = 1; i < seedParams.length; i++) {
    const nextT = seedParams[i]!;
    const nextP = evalPt(nextT);
    subdivide(prevT, prevP, nextT, nextP, 0);
    prevT = nextT;
    prevP = nextP;
  }

  if (!clipToExtBox) {
    return rawPts.length >= 2 ? [rawPts] : [];
  }

  // Split into viewport-clipped continuous branches without connecting separate excursions
  const branches: PolylineSegment[] = [];
  let cur: Vec2[] = [];
  for (let i = 0; i < rawPts.length; i++) {
    const pt = rawPts[i]!;
    const inside = pointInBox(pt, extBox);
    if (inside) {
      if (cur.length === 0 && i > 0) {
        // Include one outside anchor point so the clipped curve cleanly crosses the viewport boundary
        cur.push(rawPts[i - 1]!);
      }
      cur.push(pt);
    } else if (cur.length > 0) {
      cur.push(pt);
      if (cur.length >= 2) branches.push(cur);
      cur = [];
    }
  }
  if (cur.length >= 2) branches.push(cur);
  return branches;
}

/**
 * Generate viewport-aware, curvature-adaptive canonical polyline branches for rendering
 * in JSXGraph and ExportScene (Phase A6.1A).
 * - Circle/Ellipse: 1 closed adaptively refined curve
 * - Hyperbola: 2 separate disjoint branches (never joined across asymptotes)
 * - Parabola: tight viewport-projected parameter interval + adaptive chord-error refinement
 * - Degenerate lines: clipped line segments
 * - Single point / Empty set / Entire plane: empty segments (handled explicitly by renderer/export)
 */
export function sampleGeneralConic(
  analysis: GeneralConicAnalysis,
  bbox: BoundingBox,
  sampleCountOrOpts: number | ConicSamplingOptions = 180
): PolylineSegment[] {
  const opts: ConicSamplingOptions =
    typeof sampleCountOrOpts === 'number' ? {} : sampleCountOrOpts;
  const chordTolPx = opts.chordTolPx ?? 0.25;
  const viewportWidthPx = opts.viewportWidthPx ?? 1000;
  const maxDepth = opts.maxDepth ?? 11;
  const maxPoints = opts.maxPoints ?? 900;

  const [xMin, yMax, xMax, yMin] = bbox;
  const spanX = Math.max(1e-9, Math.abs(xMax - xMin));
  const spanY = Math.max(1e-9, Math.abs(yMax - yMin));
  const worldPerPx = spanX / Math.max(100, viewportWidthPx);
  const worldTol = Math.max(1e-9, chordTolPx * worldPerPx);

  const padX = spanX * 0.2;
  const padY = spanY * 0.2;
  const extBox: BoundingBox = [xMin - padX, yMax + padY, xMax + padX, yMin - padY];
  const corners: Vec2[] = [
    [extBox[0], extBox[3]],
    [extBox[2], extBox[3]],
    [extBox[2], extBox[1]],
    [extBox[0], extBox[1]],
  ];

  if (analysis.classification === 'circle' && analysis.center && analysis.radius !== null) {
    const [cx, cy] = analysis.center;
    const r = analysis.radius;
    const seeds = Array.from({ length: 65 }, (_, i) => (2 * Math.PI * i) / 64);
    return adaptiveSampleParametric(
      (t) => [cx + r * Math.cos(t), cy + r * Math.sin(t)],
      seeds,
      extBox,
      worldTol,
      maxDepth,
      maxPoints,
      false
    );
  }

  if (
    analysis.classification === 'ellipse' &&
    analysis.center &&
    analysis.semiMajor !== null &&
    analysis.semiMinor !== null &&
    analysis.principalDirections.length >= 2
  ) {
    const [cx, cy] = analysis.center;
    const a = analysis.semiMajor;
    const b = analysis.semiMinor;
    const e1 = analysis.principalDirections[0]!;
    const e2 = analysis.principalDirections[1]!;
    const seeds = Array.from({ length: 65 }, (_, i) => (2 * Math.PI * i) / 64);
    return adaptiveSampleParametric(
      (t) => {
        const u = a * Math.cos(t);
        const v = b * Math.sin(t);
        return [cx + u * e1[0] + v * e2[0], cy + u * e1[1] + v * e2[1]];
      },
      seeds,
      extBox,
      worldTol,
      maxDepth,
      maxPoints,
      false
    );
  }

  if (
    analysis.classification === 'hyperbola' &&
    analysis.center &&
    analysis.semiMajor !== null &&
    analysis.semiMinor !== null &&
    analysis.principalDirections.length >= 2
  ) {
    const [cx, cy] = analysis.center;
    const a = analysis.semiMajor;
    const b = analysis.semiMinor;
    const eT = analysis.principalDirections[0]!;
    const eC = analysis.principalDirections[1]!;

    // Project viewport corners into local (u, v) frame for a tight hyperbolic parameter bound
    let maxAbsU = a;
    let maxAbsV = b;
    for (const [qx, qy] of corners) {
      const dx = qx - cx;
      const dy = qy - cy;
      maxAbsU = Math.max(maxAbsU, Math.abs(dx * eT[0] + dy * eT[1]));
      maxAbsV = Math.max(maxAbsV, Math.abs(dx * eC[0] + dy * eC[1]));
    }
    const tFromU = Math.acosh(Math.max(1, maxAbsU / Math.max(a, 1e-9)));
    const tFromV = Math.asinh(maxAbsV / Math.max(b, 1e-9));
    const tMax = Math.min(6.5, Math.max(1.2, Math.max(tFromU, tFromV) + 0.25));
    const seedCount = 28;
    const seeds = Array.from({ length: seedCount + 1 }, (_, i) => -tMax + (2 * tMax * i) / seedCount);

    const branches: PolylineSegment[] = [];
    for (const sign of [1, -1]) {
      const segs = adaptiveSampleParametric(
        (t) => {
          const u = sign * a * Math.cosh(t);
          const v = b * Math.sinh(t);
          return [cx + u * eT[0] + v * eC[0], cy + u * eT[1] + v * eC[1]];
        },
        seeds,
        extBox,
        worldTol,
        maxDepth,
        Math.floor(maxPoints / 2),
        true
      );
      branches.push(...segs);
    }
    return branches;
  }

  if (
    analysis.classification === 'parabola' &&
    analysis.vertex &&
    analysis.focalParameter !== null &&
    analysis.principalDirections.length >= 2
  ) {
    const [vx, vy] = analysis.vertex;
    const p = analysis.focalParameter;
    const eOpen = analysis.principalDirections[0]!;
    const ePerp = analysis.principalDirections[1]!;

    // Project extended viewport corners onto local parabola frame (u = ePerp, v = eOpen)
    // Canonical equation: v = u^2 / (4p)  <=>  u = 2*p*t, v = p*t^2
    let uBoxMin = Infinity;
    let uBoxMax = -Infinity;
    let vBoxMax = -Infinity;
    for (const [qx, qy] of corners) {
      const dx = qx - vx;
      const dy = qy - vy;
      const lu = dx * ePerp[0] + dy * ePerp[1];
      const lv = dx * eOpen[0] + dy * eOpen[1];
      if (lu < uBoxMin) uBoxMin = lu;
      if (lu > uBoxMax) uBoxMax = lu;
      if (lv > vBoxMax) vBoxMax = lv;
    }
    if (vBoxMax < -Math.max(spanX, spanY) * 0.05) {
      return [];
    }
    const uFromV = Math.sqrt(4 * p * Math.max(0, vBoxMax));
    const uMargin = Math.max(worldTol * 4, Math.min(uFromV, uBoxMax - uBoxMin) * 0.08);
    const uLo = Math.max(uBoxMin, -uFromV) - uMargin;
    const uHi = Math.min(uBoxMax, uFromV) + uMargin;
    if (!Number.isFinite(uLo) || !Number.isFinite(uHi) || uHi <= uLo) {
      return [];
    }

    // Build initial seeds always anchored at the vertex u = 0 if inside [uLo, uHi]
    const seedCount = 28;
    const seeds: number[] = [];
    for (let i = 0; i <= seedCount; i++) {
      seeds.push(uLo + ((uHi - uLo) * i) / seedCount);
    }
    if (uLo < 0 && uHi > 0 && !seeds.some((s) => Math.abs(s) < 1e-9)) {
      seeds.push(0);
      seeds.sort((a, b) => a - b);
    }

    const inv4p = 1 / (4 * p);
    return adaptiveSampleParametric(
      (u) => {
        const v = u * u * inv4p;
        return [vx + u * ePerp[0] + v * eOpen[0], vy + u * ePerp[1] + v * eOpen[1]];
      },
      seeds,
      extBox,
      worldTol,
      maxDepth,
      maxPoints,
      true
    );
  }

  if (analysis.degenerateLines.length > 0) {
    const segs: PolylineSegment[] = [];
    for (const line of analysis.degenerateLines) {
      const clipped = clipLineToBBox(line, bbox);
      if (clipped) segs.push(clipped);
    }
    return segs;
  }

  return [];
}
