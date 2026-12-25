/**
 * Pure TypeScript General Implicit Curve Contour Extractor (Phase A3D–A3J).
 *
 * Algorithm:
 * - Bounded uniform scalar-field sampling over a finite rectangular domain.
 * - Marching Squares with Nielson–Hamann Asymptotic Decider for ambiguous saddle cells (cases 5 & 10),
 *   augmented by a direct cell-center field check when valid.
 * - Shared-edge intersection cache guaranteeing zero cracks between adjacent cells.
 * - Safeguarded bracketed bisection (up to MAX_BISECT_ITERS = 6) with pole/discontinuity rejection
 *   so sign changes across poles (e.g. 1/x, 1/(x^2+y^2-1), tan(x)-y) are not drawn as zero contours.
 * - Deterministic edge-key adjacency stitching into closed loops and open clipped branches.
 * - Honest numerical status disclosure for non-sign-changing zero sets, constant fields, and budgets.
 */

import type { EvalEnvironment } from '../../mathematics/expressionEngine';
import {
  compileImplicitEquation,
  evaluateImplicitField,
  type CompiledImplicitEquation,
} from '../../mathematics/implicitExpression';
import type { BoundingBox } from '../model/document';

export type ImplicitQualityPreset = 'draft' | 'standard' | 'high';

export const IMPLICIT_LIMITS = {
  QUALITY_GRID: {
    draft: 48,
    standard: 96,
    high: 128,
  } as const,
  MIN_GRID: 24,
  MAX_GRID: 128,
  MAX_FIELD_EVALS: 50000,
  MAX_SEGMENTS: 16000,
  MAX_VERTICES: 24000,
  MAX_BISECT_ITERS: 10,
  ZERO_REL_TOL: 1e-11,
  NEAR_ZERO_REL_TOL: 1e-4,
} as const;

export type ImplicitContourStatus =
  | 'contour_detected'
  | 'no_contour_detected'
  | 'possible_unresolved_zero_set'
  | 'constant_zero_field'
  | 'constant_nonzero_field'
  | 'invalid_domain_everywhere';

export interface ImplicitContourComponent {
  id: string;
  points: Array<[number, number]>;
  isClosed: boolean;
  isClipped: boolean;
}

export interface ImplicitContourStats {
  gridX: number;
  gridY: number;
  fieldEvaluations: number;
  visitedCells: number;
  segmentCount: number;
  vertexCount: number;
  componentCount: number;
  closedLoopCount: number;
  openBranchCount: number;
  invalidSampleCount: number;
  poleRejectionCount: number;
  ambiguousSaddleCount: number;
  hitEvalBudget: boolean;
  hitSegmentBudget: boolean;
  maxAlgebraicResidual: number;
  maxNormalizedResidual: number;
  computeMs: number;
}

export interface ImplicitContourResult {
  ok: true;
  status: ImplicitContourStatus;
  components: ImplicitContourComponent[];
  segments: Array<Array<[number, number]>>;
  stats: ImplicitContourStats;
  warnings: string[];
}

export interface ImplicitContourError {
  ok: false;
  reason: string;
}

interface EdgeVertex {
  key: string;
  x: number;
  y: number;
  onBoundary: boolean;
  residual: number;
}

/**
 * Asymptotic Decider (Nielson & Hamann) for bilinear saddle cells (cases 5 and 10).
 * Cell corners: f00 (bottom-left), f10 (bottom-right), f11 (top-right), f01 (top-left).
 * Returns true if the positive corners connect diagonally across the cell center.
 */
export function asymptoticDeciderPositiveConnected(
  f00: number,
  f10: number,
  f11: number,
  f01: number
): { positiveConnected: boolean; isDegenerateSaddle: boolean; saddleValue: number } {
  const scale = Math.max(Math.abs(f00), Math.abs(f10), Math.abs(f11), Math.abs(f01), 1e-300);
  // Normalize before multiplying to prevent IEEE-754 overflow at extreme scales (e.g. 1e200)
  const a = f00 / scale;
  const b = f10 / scale;
  const c = f11 / scale;
  const d = f01 / scale;
  const denom = a + c - b - d;
  if (Math.abs(denom) <= 1e-14) {
    // Degenerate bilinear saddle: deterministic tie-break
    const avg = 0.25 * (a + b + c + d) * scale;
    return { positiveConnected: avg > 0, isDegenerateSaddle: true, saddleValue: avg };
  }
  const normSaddle = (a * c - b * d) / denom;
  const isDegenerateSaddle = Math.abs(normSaddle) <= 1e-12;
  return {
    positiveConnected: normSaddle > 0,
    isDegenerateSaddle,
    saddleValue: normSaddle * scale,
  };
}

export interface ExtractImplicitContourInput {
  equation: string;
  bbox: BoundingBox;
  quality?: ImplicitQualityPreset;
  gridOverride?: number;
  env: EvalEnvironment;
}

/**
 * Extract zero-level contours of F(x, y) = 0 over `bbox` with strict resource budgets.
 */
export function extractImplicitContour(
  input: ExtractImplicitContourInput
): ImplicitContourResult | ImplicitContourError {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const compiledRes = compileImplicitEquation(input.equation);
  if (!compiledRes.ok) {
    return { ok: false, reason: `parse_error:${compiledRes.message}` };
  }
  return extractImplicitContourFromCompiled(compiledRes.compiled, input, tStart);
}

export function extractImplicitContourFromCompiled(
  compiled: CompiledImplicitEquation,
  input: ExtractImplicitContourInput,
  tStart: number = typeof performance !== 'undefined' ? performance.now() : Date.now()
): ImplicitContourResult | ImplicitContourError {
  const [xMinRaw, yMaxRaw, xMaxRaw, yMinRaw] = input.bbox;
  const xMin = Math.min(xMinRaw, xMaxRaw);
  const xMax = Math.max(xMinRaw, xMaxRaw);
  const yMin = Math.min(yMinRaw, yMaxRaw);
  const yMax = Math.max(yMinRaw, yMaxRaw);
  const spanX = xMax - xMin;
  const spanY = yMax - yMin;

  if (!Number.isFinite(spanX) || !Number.isFinite(spanY) || spanX <= 1e-12 || spanY <= 1e-12) {
    return { ok: false, reason: 'invalid_sampling_domain' };
  }

  const baseN = input.gridOverride
    ? Math.max(IMPLICIT_LIMITS.MIN_GRID, Math.min(IMPLICIT_LIMITS.MAX_GRID, Math.round(input.gridOverride)))
    : IMPLICIT_LIMITS.QUALITY_GRID[input.quality ?? 'standard'];

  // Preserve near-square cells while respecting MAX_GRID
  const aspect = spanX / spanY;
  const gridX = Math.max(
    IMPLICIT_LIMITS.MIN_GRID,
    Math.min(IMPLICIT_LIMITS.MAX_GRID, aspect >= 1 ? baseN : Math.round(baseN * aspect))
  );
  const gridY = Math.max(
    IMPLICIT_LIMITS.MIN_GRID,
    Math.min(IMPLICIT_LIMITS.MAX_GRID, aspect >= 1 ? Math.round(baseN / aspect) : baseN)
  );

  const dx = spanX / gridX;
  const dy = spanY / gridY;
  const cols = gridX + 1;
  const rows = gridY + 1;

  const values = new Float64Array(cols * rows);
  const valid = new Uint8Array(cols * rows);

  let fieldEvaluations = 0;
  let hitEvalBudget = false;
  let invalidSampleCount = 0;
  let validCount = 0;
  let maxAbsF = 0;
  let minAbsF = Infinity;
  let minF = Infinity;
  let maxF = -Infinity;

  const evalField = (x: number, y: number): number | null => {
    if (fieldEvaluations >= IMPLICIT_LIMITS.MAX_FIELD_EVALS) {
      hitEvalBudget = true;
      return null;
    }
    fieldEvaluations++;
    const r = evaluateImplicitField(compiled, x, y, input.env);
    return r.ok ? r.value : null;
  };

  // 1. Sample scalar field over uniform grid
  for (let iy = 0; iy < rows; iy++) {
    const y = yMin + iy * dy;
    for (let ix = 0; ix < cols; ix++) {
      const idx = iy * cols + ix;
      const x = xMin + ix * dx;
      const val = evalField(x, y);
      if (val === null) {
        valid[idx] = 0;
        values[idx] = NaN;
        invalidSampleCount++;
      } else {
        valid[idx] = 1;
        values[idx] = val;
        validCount++;
        const av = Math.abs(val);
        if (av > maxAbsF) maxAbsF = av;
        if (av < minAbsF) minAbsF = av;
        if (val < minF) minF = val;
        if (val > maxF) maxF = val;
      }
    }
  }

  const warnings: string[] = [];

  if (validCount === 0) {
    warnings.push('Expression is undefined or non-finite across the entire sampled domain.');
    return {
      ok: true,
      status: 'invalid_domain_everywhere',
      components: [],
      segments: [],
      stats: {
        gridX,
        gridY,
        fieldEvaluations,
        visitedCells: 0,
        segmentCount: 0,
        vertexCount: 0,
        componentCount: 0,
        closedLoopCount: 0,
        openBranchCount: 0,
        invalidSampleCount,
        poleRejectionCount: 0,
        ambiguousSaddleCount: 0,
        hitEvalBudget,
        hitSegmentBudget: false,
        maxAlgebraicResidual: 0,
        maxNormalizedResidual: 0,
        computeMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart,
      },
      warnings,
    };
  }

  // Detect constant zero / constant nonzero field
  const fieldScale = Math.max(maxAbsF, 1e-30);
  const zeroTol = IMPLICIT_LIMITS.ZERO_REL_TOL * fieldScale;

  if (maxAbsF <= 1e-14) {
    warnings.push(
      'All valid grid samples evaluated to 0 (flat sampled field; finite sampling does not symbolically prove F(x,y) ≡ 0).'
    );
    return {
      ok: true,
      status: 'constant_zero_field',
      components: [],
      segments: [],
      stats: {
        gridX,
        gridY,
        fieldEvaluations,
        visitedCells: gridX * gridY,
        segmentCount: 0,
        vertexCount: 0,
        componentCount: 0,
        closedLoopCount: 0,
        openBranchCount: 0,
        invalidSampleCount,
        poleRejectionCount: 0,
        ambiguousSaddleCount: 0,
        hitEvalBudget,
        hitSegmentBudget: false,
        maxAlgebraicResidual: 0,
        maxNormalizedResidual: 0,
        computeMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart,
      },
      warnings,
    };
  }

  if (Math.abs(maxF - minF) <= 1e-14 * fieldScale && minAbsF > 1e-14) {
    warnings.push(
      'All valid grid samples evaluated to the same nonzero value (flat sampled field; finite sampling does not symbolically prove emptiness).'
    );
    return {
      ok: true,
      status: 'constant_nonzero_field',
      components: [],
      segments: [],
      stats: {
        gridX,
        gridY,
        fieldEvaluations,
        visitedCells: gridX * gridY,
        segmentCount: 0,
        vertexCount: 0,
        componentCount: 0,
        closedLoopCount: 0,
        openBranchCount: 0,
        invalidSampleCount,
        poleRejectionCount: 0,
        ambiguousSaddleCount: 0,
        hitEvalBudget,
        hitSegmentBudget: false,
        maxAlgebraicResidual: 0,
        maxNormalizedResidual: 0,
        computeMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart,
      },
      warnings,
    };
  }

  // Non-sign-changing field (entirely >= 0 or entirely <= 0 on grid): never fabricate sign-change contours
  if (minF >= -zeroTol || maxF <= zeroTol) {
    const isNearZero = minAbsF <= IMPLICIT_LIMITS.NEAR_ZERO_REL_TOL * fieldScale;
    const status: ImplicitContourStatus = isNearZero
      ? 'possible_unresolved_zero_set'
      : 'no_contour_detected';
    warnings.push(
      isNearZero
        ? 'Scalar field does not change sign on the grid, but |F(x,y)| approaches 0 (possible repeated root, isolated point, or tangential zero set).'
        : 'No contour detected in the current sampled domain (finite sampling does not prove the equation has no real solutions).'
    );
    return {
      ok: true,
      status,
      components: [],
      segments: [],
      stats: {
        gridX,
        gridY,
        fieldEvaluations,
        visitedCells: gridX * gridY,
        segmentCount: 0,
        vertexCount: 0,
        componentCount: 0,
        closedLoopCount: 0,
        openBranchCount: 0,
        invalidSampleCount,
        poleRejectionCount: 0,
        ambiguousSaddleCount: 0,
        hitEvalBudget,
        hitSegmentBudget: false,
        maxAlgebraicResidual: 0,
        maxNormalizedResidual: 0,
        computeMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart,
      },
      warnings,
    };
  }

  // 2. Shared-edge root solver with safeguarded bisection & pole/discontinuity rejection
  const edgeCache = new Map<string, EdgeVertex | null>();
  let poleRejectionCount = 0;
  let maxAlgebraicResidual = 0;

  const solveEdge = (
    key: string,
    x0: number,
    y0: number,
    f0: number,
    x1: number,
    y1: number,
    f1: number,
    onBoundary: boolean
  ): EdgeVertex | null => {
    if (edgeCache.has(key)) return edgeCache.get(key)!;

    // Exact endpoint zero
    if (Math.abs(f0) <= zeroTol) {
      const v: EdgeVertex = { key, x: x0, y: y0, onBoundary, residual: Math.abs(f0) };
      edgeCache.set(key, v);
      return v;
    }
    if (Math.abs(f1) <= zeroTol) {
      const v: EdgeVertex = { key, x: x1, y: y1, onBoundary, residual: Math.abs(f1) };
      edgeCache.set(key, v);
      return v;
    }

    // Must have opposite signs to bracket a root
    if ((f0 > 0 && f1 > 0) || (f0 < 0 && f1 < 0)) {
      edgeCache.set(key, null);
      return null;
    }

    const endMax = Math.max(Math.abs(f0), Math.abs(f1));

    // Pole guard: check midpoint before trusting the sign change
    const xm0 = 0.5 * (x0 + x1);
    const ym0 = 0.5 * (y0 + y1);
    const fm0 = evalField(xm0, ym0);
    if (fm0 === null || Math.abs(fm0) > 4 * endMax + 1e-12) {
      poleRejectionCount++;
      edgeCache.set(key, null);
      return null;
    }

    // Safeguarded bracketed bisection
    let ax = x0;
    let ay = y0;
    let fa = f0;
    let bx = x1;
    let by = y1;
    let fb = f1;

    if ((fa > 0 && fm0 > 0) || (fa < 0 && fm0 < 0)) {
      ax = xm0;
      ay = ym0;
      fa = fm0;
    } else {
      bx = xm0;
      by = ym0;
      fb = fm0;
    }

    for (let iter = 1; iter < IMPLICIT_LIMITS.MAX_BISECT_ITERS; iter++) {
      if (hitEvalBudget) break;
      const mx = 0.5 * (ax + bx);
      const my = 0.5 * (ay + by);
      const fm = evalField(mx, my);
      if (fm === null || Math.abs(fm) > 8 * endMax + 1e-12) {
        poleRejectionCount++;
        edgeCache.set(key, null);
        return null;
      }
      if (Math.abs(fm) <= zeroTol) {
        const v: EdgeVertex = { key, x: mx, y: my, onBoundary, residual: Math.abs(fm) };
        if (v.residual > maxAlgebraicResidual) maxAlgebraicResidual = v.residual;
        edgeCache.set(key, v);
        return v;
      }
      if ((fa > 0 && fm > 0) || (fa < 0 && fm < 0)) {
        ax = mx;
        ay = my;
        fa = fm;
      } else {
        bx = mx;
        by = my;
        fb = fm;
      }
    }

    // Final linear interpolation inside the tight bisected bracket
    const denom = fb - fa;
    const t = Math.abs(denom) > 1e-30 ? Math.max(0, Math.min(1, -fa / denom)) : 0.5;
    const rx = ax + t * (bx - ax);
    const ry = ay + t * (by - ay);
    const fr = evalField(rx, ry);

    // Reject if final refined point blows up or fails to reduce residual relative to endMax (characteristic of a pole like 1/x or tan)
    if (fr === null || (Math.abs(fr) > 0.25 * endMax && Math.abs(fr) > 1e-6 * fieldScale)) {
      poleRejectionCount++;
      edgeCache.set(key, null);
      return null;
    }

    const resAbs = Math.abs(fr);
    if (resAbs > maxAlgebraicResidual) maxAlgebraicResidual = resAbs;
    const v: EdgeVertex = { key, x: rx, y: ry, onBoundary, residual: resAbs };
    edgeCache.set(key, v);
    return v;
  };

  // 3. Marching Squares over all valid cells
  const rawEdges: Array<[EdgeVertex, EdgeVertex]> = [];
  let visitedCells = 0;
  let ambiguousSaddleCount = 0;
  let hitSegmentBudget = false;

  const pushSeg = (a: EdgeVertex | null, b: EdgeVertex | null) => {
    if (!a || !b) return;
    if (a.key === b.key) return;
    if (rawEdges.length >= IMPLICIT_LIMITS.MAX_SEGMENTS) {
      hitSegmentBudget = true;
      return;
    }
    rawEdges.push([a, b]);
  };

  // Standard MS lookup for non-ambiguous cases (edges: 0=bottom, 1=right, 2=top, 3=left)
  // Bit order: bit0=BL(00), bit1=BR(10), bit2=TR(11), bit3=TL(01)
  const MS_TABLE: Readonly<Record<number, ReadonlyArray<readonly [number, number]>>> = {
    0: [],
    1: [[3, 0]],
    2: [[0, 1]],
    3: [[3, 1]],
    4: [[1, 2]],
    6: [[0, 2]],
    7: [[3, 2]],
    8: [[2, 3]],
    9: [[0, 2]],
    11: [[1, 2]],
    12: [[3, 1]],
    13: [[0, 1]],
    14: [[3, 0]],
    15: [],
  };

  for (let iy = 0; iy < gridY && !hitSegmentBudget; iy++) {
    const y0 = yMin + iy * dy;
    const y1 = y0 + dy;
    for (let ix = 0; ix < gridX && !hitSegmentBudget; ix++) {
      const i00 = iy * cols + ix;
      const i10 = i00 + 1;
      const i01 = (iy + 1) * cols + ix;
      const i11 = i01 + 1;

      // Skip any cell touching an invalid/undefined domain sample
      if (!valid[i00] || !valid[i10] || !valid[i11] || !valid[i01]) continue;

      visitedCells++;
      const f00 = values[i00]!;
      const f10 = values[i10]!;
      const f11 = values[i11]!;
      const f01 = values[i01]!;

      // Simulation of Simplicity: classify exact-zero grid nodes consistently as >= 0
      // so zero-corner cells never emit cracked or misaligned topologies
      const cIdx =
        (f00 >= -zeroTol ? 1 : 0) |
        (f10 >= -zeroTol ? 2 : 0) |
        (f11 >= -zeroTol ? 4 : 0) |
        (f01 >= -zeroTol ? 8 : 0);

      if (cIdx === 0 || cIdx === 15) continue;

      const x0 = xMin + ix * dx;
      const x1 = x0 + dx;

      const getEdge = (e: number): EdgeVertex | null => {
        if (e === 0) return solveEdge(`h:${ix}:${iy}`, x0, y0, f00, x1, y0, f10, iy === 0);
        if (e === 1) return solveEdge(`v:${ix + 1}:${iy}`, x1, y0, f10, x1, y1, f11, ix + 1 === gridX);
        if (e === 2) return solveEdge(`h:${ix}:${iy + 1}`, x0, y1, f01, x1, y1, f11, iy + 1 === gridY);
        return solveEdge(`v:${ix}:${iy}`, x0, y0, f00, x0, y1, f01, ix === 0);
      };

      if (cIdx === 5 || cIdx === 10) {
        ambiguousSaddleCount++;
        const cx = 0.5 * (x0 + x1);
        const cy = 0.5 * (y0 + y1);
        const fCenter = evalField(cx, cy);
        const cellMax = Math.max(Math.abs(f00), Math.abs(f10), Math.abs(f11), Math.abs(f01), 1e-30);
        // Near-singular saddle (e.g. nodal self-intersection at (0,0) of Folium or Lemniscate):
        // connect all 4 boundary edge crossings through the saddle center so loops close cleanly without gaps
        if (fCenter !== null && Math.abs(fCenter) <= 0.08 * cellMax) {
          const saddleV: EdgeVertex = {
            key: `s:${ix}:${iy}`,
            x: cx,
            y: cy,
            onBoundary: false,
            residual: Math.abs(fCenter),
          };
          const e0 = getEdge(0), e1 = getEdge(1), e2 = getEdge(2), e3 = getEdge(3);
          pushSeg(e0, saddleV);
          pushSeg(e1, saddleV);
          pushSeg(e2, saddleV);
          pushSeg(e3, saddleV);
        } else {
          // Use direct cell-center field evaluation when valid, falling back to Nielson-Hamann Asymptotic Decider
          let positiveConnected: boolean;
          if (fCenter !== null && Math.abs(fCenter) > zeroTol) {
            positiveConnected = fCenter > 0;
          } else {
            positiveConnected = asymptoticDeciderPositiveConnected(f00, f10, f11, f01).positiveConnected;
          }

          if (cIdx === 5) {
            // BL & TR are positive
            if (positiveConnected) {
              pushSeg(getEdge(3), getEdge(2));
              pushSeg(getEdge(0), getEdge(1));
            } else {
              pushSeg(getEdge(3), getEdge(0));
              pushSeg(getEdge(1), getEdge(2));
            }
          } else {
            // cIdx === 10: BR & TL are positive
            if (positiveConnected) {
              pushSeg(getEdge(0), getEdge(3));
              pushSeg(getEdge(2), getEdge(1));
            } else {
              pushSeg(getEdge(0), getEdge(1));
              pushSeg(getEdge(3), getEdge(2));
            }
          }
        }
      } else {
        const pairs = MS_TABLE[cIdx];
        if (pairs) {
          for (const [eA, eB] of pairs) {
            pushSeg(getEdge(eA), getEdge(eB));
          }
        }
      }
    }
  }

  // 4. Deterministic contour topology assembly by shared edgeKey adjacency
  const vertexByKey = new Map<string, EdgeVertex>();
  const adjacency = new Map<string, number[]>();

  for (let i = 0; i < rawEdges.length; i++) {
    const [a, b] = rawEdges[i]!;
    vertexByKey.set(a.key, a);
    vertexByKey.set(b.key, b);
    let listA = adjacency.get(a.key);
    if (!listA) {
      listA = [];
      adjacency.set(a.key, listA);
    }
    listA.push(i);
    let listB = adjacency.get(b.key);
    if (!listB) {
      listB = [];
      adjacency.set(b.key, listB);
    }
    listB.push(i);
  }

  const usedEdge = new Uint8Array(rawEdges.length);
  const components: ImplicitContourComponent[] = [];
  let totalVertices = 0;

  const traceChain = (startKey: string, startEdgeIdx: number) => {
    const pts: Array<[number, number]> = [];
    const startV = vertexByKey.get(startKey)!;
    pts.push([startV.x, startV.y]);
    let curKey = startKey;
    let nextEdgeIdx: number | null = startEdgeIdx;
    let clipped = startV.onBoundary;

    while (nextEdgeIdx !== null && totalVertices < IMPLICIT_LIMITS.MAX_VERTICES) {
      usedEdge[nextEdgeIdx] = 1;
      const [va, vb] = rawEdges[nextEdgeIdx]!;
      const nextV = va.key === curKey ? vb : va;
      const prevPt = pts[pts.length - 1]!;
      if (Math.hypot(nextV.x - prevPt[0], nextV.y - prevPt[1]) > 1e-10 || nextV.key === startKey) {
        pts.push([nextV.x, nextV.y]);
        totalVertices++;
      }
      if (nextV.onBoundary) clipped = true;
      curKey = nextV.key;

      if (curKey === startKey) {
        // Closed loop
        components.push({
          id: `comp_${components.length}`,
          points: pts,
          isClosed: true,
          isClipped: false,
        });
        return;
      }

      const adj = adjacency.get(curKey) ?? [];
      nextEdgeIdx = null;
      for (const eIdx of adj) {
        if (!usedEdge[eIdx]) {
          nextEdgeIdx = eIdx;
          break;
        }
      }
    }

    if (pts.length >= 2) {
      components.push({
        id: `comp_${components.length}`,
        points: pts,
        isClosed: false,
        isClipped: clipped,
      });
    }
  };

  // First trace open branches starting from degree-1 (or odd-degree) vertices
  for (const [key, adj] of adjacency.entries()) {
    if (adj.length === 1) {
      for (const eIdx of adj) {
        if (!usedEdge[eIdx]) traceChain(key, eIdx);
      }
    }
  }
  // Then trace remaining closed loops & singular vertices
  for (let i = 0; i < rawEdges.length; i++) {
    if (!usedEdge[i]) {
      traceChain(rawEdges[i]![0].key, i);
    }
  }

  // 5. Honest status & warning disclosure
  let status: ImplicitContourStatus;
  if (components.length > 0) {
    status = 'contour_detected';
  } else if (minAbsF <= IMPLICIT_LIMITS.NEAR_ZERO_REL_TOL * fieldScale) {
    status = 'possible_unresolved_zero_set';
    warnings.push(
      'No sign-changing contour was detected, but |F(x,y)| approaches 0 (possible repeated root, isolated point, or tangential zero set).'
    );
  } else {
    status = 'no_contour_detected';
    warnings.push(
      'No contour detected in the current sampled domain (finite sampling does not prove the equation has no real solutions).'
    );
  }

  if (invalidSampleCount > 0) {
    warnings.push(`Undefined or non-finite values skipped at ${invalidSampleCount} grid sample(s).`);
  }
  if (poleRejectionCount > 0) {
    warnings.push(`Rejected ${poleRejectionCount} pole/discontinuity sign-change candidate(s).`);
  }
  if (hitEvalBudget || hitSegmentBudget) {
    warnings.push('Sampling reached resource budget limit; contour is an approximation.');
  }

  const closedLoopCount = components.filter((c) => c.isClosed).length;
  const openBranchCount = components.length - closedLoopCount;
  const computeMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart;

  return {
    ok: true,
    status,
    components,
    segments: components.map((c) => c.points),
    stats: {
      gridX,
      gridY,
      fieldEvaluations,
      visitedCells,
      segmentCount: rawEdges.length,
      vertexCount: totalVertices,
      componentCount: components.length,
      closedLoopCount,
      openBranchCount,
      invalidSampleCount,
      poleRejectionCount,
      ambiguousSaddleCount,
      hitEvalBudget,
      hitSegmentBudget,
      maxAlgebraicResidual,
      maxNormalizedResidual: maxAlgebraicResidual / fieldScale,
      computeMs,
    },
    warnings,
  };
}
