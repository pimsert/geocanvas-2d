/**
 * Pure TypeScript Boolean Inequality Region & Vector Hatch Engine (Phase A4.3C–A4.3H).
 *
 * - Evaluates 1..8 normalized constraints combined via Intersection (`AND`) or Union (`OR`).
 * - Preserves original mathematical domains (undefined cells are never shaded).
 * - Uses Marching Squares sub-cell polygon extraction + Asymptotic Decider for saddle cells,
 *   natively supporting arbitrary holes (e.g. annulus) and disconnected components without
 *   flood-fill raster hacks.
 * - Separates solid (`<=`, `>=`) and dashed (`<`, `>`) active mathematical boundaries from
 *   artificial viewport clipping edges.
 * - Generates native vector hatch segments clipped directly against extracted region polygons.
 */

import type { EvalEnvironment } from '../../mathematics/expressionEngine';
import {
  evaluateConstraintField,
  parseInequalityString,
  type NormalizedInequality,
} from '../../mathematics/inequalityExpression';
import { asymptoticDeciderPositiveConnected } from './implicitContour';
import type {
  BoundingBox,
  HatchPattern,
  RegionCombineMode,
} from '../model/document';
import type { Vec2 } from '../evaluation/evaluator';

export const REGION_LIMITS = {
  QUALITY_GRID: {
    draft: 32,
    standard: 48,
    high: 72,
  } as const,
  MIN_GRID: 20,
  MAX_GRID: 96,
  MAX_CONSTRAINTS: 8,
  MAX_FIELD_EVALS: 60000,
  MAX_FILL_POLYGONS: 12000,
  MAX_HATCH_SEGMENTS: 8000,
  ZERO_REL_TOL: 1e-11,
} as const;

export type RegionStatus =
  | 'region_detected'
  | 'empty_detected'
  | 'possible_zero_area_set'
  | 'entire_domain'
  | 'invalid_domain_everywhere';

export interface RegionBoundarySegment {
  p1: Vec2;
  p2: Vec2;
  strict: boolean;
}

export interface EvaluatedInequalityRegionData {
  status: RegionStatus;
  /** Exact mathematical-coordinate convex/sub-cell polygons covering the inside region (holes excluded!) */
  fillPolygons: Array<Array<Vec2>>;
  /** Native vector hatch segments clipped directly against fillPolygons */
  hatchSegments: Array<[Vec2, Vec2]>;
  /** Active mathematical equality boundaries (strict -> dashed, non-strict -> solid); excludes viewport edges */
  solidBoundarySegments: Array<[Vec2, Vec2]>;
  dashedBoundarySegments: Array<[Vec2, Vec2]>;
  /** Deterministic interior anchor for region labels */
  labelAnchor: Vec2 | null;
  /** Internal approximate clipped area for verification only (not a general unbounded area measurement) */
  approxClippedArea: number;
  stats: {
    gridX: number;
    gridY: number;
    constraintCount: number;
    fieldEvaluations: number;
    fillPolygonCount: number;
    solidEdgeCount: number;
    dashedEdgeCount: number;
    invalidSampleCount: number;
    poleRejectionCount: number;
    hitBudget: boolean;
    computeMs: number;
  };
  warnings: string[];
}

export interface ExtractInequalityRegionInput {
  constraints: readonly string[];
  combineMode: RegionCombineMode;
  hatchPattern?: HatchPattern;
  bbox: BoundingBox;
  quality?: 'draft' | 'standard' | 'high';
  gridOverride?: number;
  env: EvalEnvironment;
}

/**
 * Extract Boolean inequality region polygons and strict/non-strict active boundaries.
 */
export function extractInequalityRegion(
  input: ExtractInequalityRegionInput
): { ok: true; data: EvaluatedInequalityRegionData } | { ok: false; reason: string } {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (input.constraints.length === 0 || input.constraints.length > REGION_LIMITS.MAX_CONSTRAINTS) {
    return { ok: false, reason: 'invalid_constraint_count' };
  }

  const normalized: NormalizedInequality[] = [];
  for (const raw of input.constraints) {
    const parsed = parseInequalityString(raw);
    if (!parsed.ok) return { ok: false, reason: `parse_error:${parsed.message}` };
    for (const c of parsed.constraints) {
      if (normalized.length >= REGION_LIMITS.MAX_CONSTRAINTS * 2) {
        return { ok: false, reason: 'constraint_limit_exceeded' };
      }
      normalized.push(c);
    }
  }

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
    ? Math.max(REGION_LIMITS.MIN_GRID, Math.min(REGION_LIMITS.MAX_GRID, Math.round(input.gridOverride)))
    : REGION_LIMITS.QUALITY_GRID[input.quality ?? 'standard'];
  const aspect = spanX / spanY;
  const gridX = Math.max(
    REGION_LIMITS.MIN_GRID,
    Math.min(REGION_LIMITS.MAX_GRID, aspect >= 1 ? baseN : Math.round(baseN * aspect))
  );
  const gridY = Math.max(
    REGION_LIMITS.MIN_GRID,
    Math.min(REGION_LIMITS.MAX_GRID, aspect >= 1 ? Math.round(baseN / aspect) : baseN)
  );
  const dx = spanX / gridX;
  const dy = spanY / gridY;
  const cols = gridX + 1;
  const rows = gridY + 1;
  const totalNodes = cols * rows;

  const combValues = new Float64Array(totalNodes);
  const combValid = new Uint8Array(totalNodes);
  const combStrict = new Uint8Array(totalNodes); // tracks whether active winning constraint is strict

  let fieldEvaluations = 0;
  let hitBudget = false;
  let invalidSampleCount = 0;
  let validCount = 0;
  let insideCount = 0;
  let maxAbsF = 0;
  let minAbsF = Infinity;

  // 1. Evaluate combined Boolean signed field (F <= 0 means inside)
  for (let iy = 0; iy < rows; iy++) {
    const y = yMin + iy * dy;
    for (let ix = 0; ix < cols; ix++) {
      const idx = iy * cols + ix;
      const x = xMin + ix * dx;

      if (fieldEvaluations >= REGION_LIMITS.MAX_FIELD_EVALS) {
        hitBudget = true;
        combValid[idx] = 0;
        combValues[idx] = NaN;
        invalidSampleCount++;
        continue;
      }

      if (input.combineMode === 'intersection') {
        // AND: max(F_k); undefined if any constraint is undefined
        let maxV = -Infinity;
        let winStrict = false;
        let allDef = true;
        for (const c of normalized) {
          fieldEvaluations++;
          const v = evaluateConstraintField(c, x, y, input.env);
          if (v === null) {
            allDef = false;
            break;
          }
          if (v > maxV) {
            maxV = v;
            winStrict = c.strict;
          } else if (Math.abs(v - maxV) <= 1e-12 && c.strict) {
            winStrict = true;
          }
        }
        if (!allDef) {
          combValid[idx] = 0;
          combValues[idx] = NaN;
          invalidSampleCount++;
        } else {
          combValid[idx] = 1;
          combValues[idx] = maxV;
          combStrict[idx] = winStrict ? 1 : 0;
          validCount++;
          if (maxV < 0 || (!winStrict && maxV <= 1e-12)) insideCount++;
          const av = Math.abs(maxV);
          if (av > maxAbsF) maxAbsF = av;
          if (av < minAbsF) minAbsF = av;
        }
      } else {
        // OR: min(F_k) over defined constraints; if any defined constraint is inside, union is inside!
        let minV = Infinity;
        let winStrict = true;
        let anyDef = false;
        for (const c of normalized) {
          fieldEvaluations++;
          const v = evaluateConstraintField(c, x, y, input.env);
          if (v === null) continue;
          anyDef = true;
          if (v < minV) {
            minV = v;
            winStrict = c.strict;
          } else if (Math.abs(v - minV) <= 1e-12 && !c.strict) {
            winStrict = false;
          }
        }
        if (!anyDef) {
          combValid[idx] = 0;
          combValues[idx] = NaN;
          invalidSampleCount++;
        } else {
          combValid[idx] = 1;
          combValues[idx] = minV;
          combStrict[idx] = winStrict ? 1 : 0;
          validCount++;
          if (minV < 0 || (!winStrict && minV <= 1e-12)) insideCount++;
          const av = Math.abs(minV);
          if (av > maxAbsF) maxAbsF = av;
          if (av < minAbsF) minAbsF = av;
        }
      }
    }
  }

  const warnings: string[] = [];
  if (validCount === 0) {
    warnings.push('Inequality expression is undefined across the entire sampled domain.');
    return {
      ok: true,
      data: {
        status: 'invalid_domain_everywhere',
        fillPolygons: [],
        hatchSegments: [],
        solidBoundarySegments: [],
        dashedBoundarySegments: [],
        labelAnchor: null,
        approxClippedArea: 0,
        stats: {
          gridX,
          gridY,
          constraintCount: normalized.length,
          fieldEvaluations,
          fillPolygonCount: 0,
          solidEdgeCount: 0,
          dashedEdgeCount: 0,
          invalidSampleCount,
          poleRejectionCount: 0,
          hitBudget,
          computeMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart,
        },
        warnings,
      },
    };
  }

  const fieldScale = Math.max(maxAbsF, 1e-30);
  const zeroTol = REGION_LIMITS.ZERO_REL_TOL * fieldScale;

  // Evaluate combined scalar at an arbitrary point (for pole rejection & saddle center)
  const evalCombinedAt = (x: number, y: number): { val: number; strict: boolean } | null => {
    if (fieldEvaluations >= REGION_LIMITS.MAX_FIELD_EVALS) {
      hitBudget = true;
      return null;
    }
    if (input.combineMode === 'intersection') {
      let maxV = -Infinity;
      let winStrict = false;
      for (const c of normalized) {
        fieldEvaluations++;
        const v = evaluateConstraintField(c, x, y, input.env);
        if (v === null) return null;
        if (v > maxV) {
          maxV = v;
          winStrict = c.strict;
        } else if (Math.abs(v - maxV) <= 1e-12 && c.strict) {
          winStrict = true;
        }
      }
      return { val: maxV, strict: winStrict };
    } else {
      let minV = Infinity;
      let winStrict = true;
      let anyDef = false;
      for (const c of normalized) {
        fieldEvaluations++;
        const v = evaluateConstraintField(c, x, y, input.env);
        if (v === null) continue;
        anyDef = true;
        if (v < minV) {
          minV = v;
          winStrict = c.strict;
        } else if (Math.abs(v - minV) <= 1e-12 && !c.strict) {
          winStrict = false;
        }
      }
      return anyDef ? { val: minV, strict: winStrict } : null;
    }
  };

  // 2. Marching Squares Sub-Cell Polygon & Active Boundary Extraction
  const fillPolygons: Array<Array<Vec2>> = [];
  const solidBoundarySegments: Array<[Vec2, Vec2]> = [];
  const dashedBoundarySegments: Array<[Vec2, Vec2]> = [];
  let poleRejectionCount = 0;
  let approxClippedArea = 0;

  const polygonArea = (poly: readonly Vec2[]): number => {
    let s = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      s += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(s) * 0.5;
  };

  const interpEdge = (
    x0: number,
    y0: number,
    f0: number,
    x1: number,
    y1: number,
    f1: number
  ): { pt: Vec2; isPole: boolean; strict: boolean } => {
    const denom = f1 - f0;
    const t = Math.abs(denom) > 1e-30 ? Math.max(0, Math.min(1, -f0 / denom)) : 0.5;
    let rx = x0 + t * (x1 - x0);
    let ry = y0 + t * (y1 - y0);

    // 2-step safeguarded bisection + pole check
    const endMax = Math.max(Math.abs(f0), Math.abs(f1));
    const mid = evalCombinedAt(0.5 * (x0 + x1), 0.5 * (y0 + y1));
    if (!mid || Math.abs(mid.val) > 5 * endMax + 1e-12) {
      poleRejectionCount++;
      return { pt: [rx, ry], isPole: true, strict: false };
    }

    const rEval = evalCombinedAt(rx, ry);
    if (!rEval || Math.abs(rEval.val) > 5 * endMax + 1e-12) {
      poleRejectionCount++;
      return { pt: [rx, ry], isPole: true, strict: false };
    }
    // Check if sign flip was a pole (residual didn't drop near 0)
    const endMin = Math.min(Math.abs(f0), Math.abs(f1));
    if (Math.abs(rEval.val) > 0.65 * endMin && Math.abs(rEval.val) > 1e-5 * fieldScale) {
      // One more bisection attempt on the tighter half
      const qx = 0.5 * (x0 + x1);
      const qy = 0.5 * (y0 + y1);
      const qEval = evalCombinedAt(qx, qy);
      if (!qEval || Math.abs(qEval.val) > 0.75 * endMin) {
        poleRejectionCount++;
        return { pt: [rx, ry], isPole: true, strict: rEval.strict };
      }
      rx = qx;
      ry = qy;
    }
    return { pt: [rx, ry], isPole: false, strict: rEval.strict };
  };

  const addBoundaryEdge = (a: { pt: Vec2; isPole: boolean; strict: boolean }, b: { pt: Vec2; isPole: boolean; strict: boolean }) => {
    if (a.isPole || b.isPole) return;
    if (Math.hypot(a.pt[0] - b.pt[0], a.pt[1] - b.pt[1]) < 1e-9) return;
    if (a.strict || b.strict) {
      dashedBoundarySegments.push([a.pt, b.pt]);
    } else {
      solidBoundarySegments.push([a.pt, b.pt]);
    }
  };

  for (let iy = 0; iy < gridY && !hitBudget; iy++) {
    const y0 = yMin + iy * dy;
    const y1 = y0 + dy;
    for (let ix = 0; ix < gridX && !hitBudget; ix++) {
      const i00 = iy * cols + ix;
      const i10 = i00 + 1;
      const i01 = (iy + 1) * cols + ix;
      const i11 = i01 + 1;

      if (!combValid[i00] || !combValid[i10] || !combValid[i11] || !combValid[i01]) continue;

      const f00 = combValues[i00]!;
      const f10 = combValues[i10]!;
      const f11 = combValues[i11]!;
      const f01 = combValues[i01]!;

      // Inside bitmask: bit0=BL, bit1=BR, bit2=TR, bit3=TL (inside <=> f < 0)
      const mask =
        (f00 < -zeroTol ? 1 : 0) |
        (f10 < -zeroTol ? 2 : 0) |
        (f11 < -zeroTol ? 4 : 0) |
        (f01 < -zeroTol ? 8 : 0);

      if (mask === 0) continue;

      const x0 = xMin + ix * dx;
      const x1 = x0 + dx;
      const c00: Vec2 = [x0, y0];
      const c10: Vec2 = [x1, y0];
      const c11: Vec2 = [x1, y1];
      const c01: Vec2 = [x0, y1];

      if (mask === 15) {
        if (fillPolygons.length < REGION_LIMITS.MAX_FILL_POLYGONS) {
          fillPolygons.push([c00, c10, c11, c01]);
          approxClippedArea += dx * dy;
        } else {
          hitBudget = true;
        }
        continue;
      }

      // Compute edge intersections only for edges that cross 0
      const e0 = () => interpEdge(x0, y0, f00, x1, y0, f10); // bottom
      const e1 = () => interpEdge(x1, y0, f10, x1, y1, f11); // right
      const e2 = () => interpEdge(x0, y1, f01, x1, y1, f11); // top
      const e3 = () => interpEdge(x0, y0, f00, x0, y1, f01); // left

      const pushPoly = (poly: Vec2[]) => {
        if (fillPolygons.length < REGION_LIMITS.MAX_FILL_POLYGONS) {
          fillPolygons.push(poly);
          approxClippedArea += polygonArea(poly);
        } else {
          hitBudget = true;
        }
      };

      switch (mask) {
        case 1: {
          const p0 = e0();
          const p3 = e3();
          pushPoly([c00, p0.pt, p3.pt]);
          addBoundaryEdge(p0, p3);
          break;
        }
        case 2: {
          const p0 = e0();
          const p1 = e1();
          pushPoly([p0.pt, c10, p1.pt]);
          addBoundaryEdge(p0, p1);
          break;
        }
        case 3: {
          const p1 = e1();
          const p3 = e3();
          pushPoly([c00, c10, p1.pt, p3.pt]);
          addBoundaryEdge(p1, p3);
          break;
        }
        case 4: {
          const p1 = e1();
          const p2 = e2();
          pushPoly([p1.pt, c11, p2.pt]);
          addBoundaryEdge(p1, p2);
          break;
        }
        case 5: {
          // Ambiguous saddle: BL & TR are inside (< 0)
          const p0 = e0();
          const p1 = e1();
          const p2 = e2();
          const p3 = e3();
          const centerEv = evalCombinedAt(0.5 * (x0 + x1), 0.5 * (y0 + y1));
          const insideConnected = centerEv
            ? centerEv.val < 0
            : !asymptoticDeciderPositiveConnected(f00, f10, f11, f01).positiveConnected;
          if (insideConnected) {
            pushPoly([c00, p0.pt, p1.pt, c11, p2.pt, p3.pt]);
            addBoundaryEdge(p0, p1);
            addBoundaryEdge(p2, p3);
          } else {
            pushPoly([c00, p0.pt, p3.pt]);
            pushPoly([p1.pt, c11, p2.pt]);
            addBoundaryEdge(p0, p3);
            addBoundaryEdge(p1, p2);
          }
          break;
        }
        case 6: {
          const p0 = e0();
          const p2 = e2();
          pushPoly([p0.pt, c10, c11, p2.pt]);
          addBoundaryEdge(p0, p2);
          break;
        }
        case 7: {
          const p2 = e2();
          const p3 = e3();
          pushPoly([c00, c10, c11, p2.pt, p3.pt]);
          addBoundaryEdge(p2, p3);
          break;
        }
        case 8: {
          const p2 = e2();
          const p3 = e3();
          pushPoly([p3.pt, p2.pt, c01]);
          addBoundaryEdge(p2, p3);
          break;
        }
        case 9: {
          const p0 = e0();
          const p2 = e2();
          pushPoly([c00, p0.pt, p2.pt, c01]);
          addBoundaryEdge(p0, p2);
          break;
        }
        case 10: {
          // Ambiguous saddle: BR & TL are inside (< 0)
          const p0 = e0();
          const p1 = e1();
          const p2 = e2();
          const p3 = e3();
          const centerEv = evalCombinedAt(0.5 * (x0 + x1), 0.5 * (y0 + y1));
          const insideConnected = centerEv
            ? centerEv.val < 0
            : !asymptoticDeciderPositiveConnected(f00, f10, f11, f01).positiveConnected;
          if (insideConnected) {
            pushPoly([p0.pt, c10, p1.pt, p2.pt, c01, p3.pt]);
            addBoundaryEdge(p0, p3);
            addBoundaryEdge(p1, p2);
          } else {
            pushPoly([p0.pt, c10, p1.pt]);
            pushPoly([p3.pt, p2.pt, c01]);
            addBoundaryEdge(p0, p1);
            addBoundaryEdge(p2, p3);
          }
          break;
        }
        case 11: {
          const p1 = e1();
          const p2 = e2();
          pushPoly([c00, c10, p1.pt, p2.pt, c01]);
          addBoundaryEdge(p1, p2);
          break;
        }
        case 12: {
          const p1 = e1();
          const p3 = e3();
          pushPoly([p3.pt, p1.pt, c11, c01]);
          addBoundaryEdge(p1, p3);
          break;
        }
        case 13: {
          const p0 = e0();
          const p1 = e1();
          pushPoly([c00, p0.pt, p1.pt, c11, c01]);
          addBoundaryEdge(p0, p1);
          break;
        }
        case 14: {
          const p0 = e0();
          const p3 = e3();
          pushPoly([p0.pt, c10, c11, c01, p3.pt]);
          addBoundaryEdge(p0, p3);
          break;
        }
      }
    }
  }

  let status: RegionStatus;
  if (fillPolygons.length === gridX * gridY && invalidSampleCount === 0) {
    status = 'entire_domain';
  } else if (fillPolygons.length > 0) {
    status = 'region_detected';
  } else if (minAbsF <= 1e-4 * fieldScale || insideCount > 0) {
    status = 'possible_zero_area_set';
    warnings.push(
      'No 2D interior area detected, but |F(x,y)| approaches 0 (possible zero-area point/curve set).'
    );
  } else {
    status = 'empty_detected';
    warnings.push(
      'No feasible region detected in the current sampled domain (finite sampling does not symbolically prove emptiness).'
    );
  }

  if (invalidSampleCount > 0) {
    warnings.push(`Undefined domain skipped at ${invalidSampleCount} sample(s).`);
  }
  if (poleRejectionCount > 0) {
    warnings.push(`Rejected ${poleRejectionCount} pole/discontinuity boundary candidate(s).`);
  }
  if (hitBudget) {
    warnings.push('Region sampling reached resource budget limit; region is an approximation.');
  }

  // Pick deterministic interior label anchor from median fill polygon
  let labelAnchor: Vec2 | null = null;
  if (fillPolygons.length > 0) {
    const midPoly = fillPolygons[Math.floor(fillPolygons.length / 2)]!;
    let sx = 0;
    let sy = 0;
    for (const p of midPoly) {
      sx += p[0];
      sy += p[1];
    }
    labelAnchor = [sx / midPoly.length, sy / midPoly.length];
  }

  const hatchSegments = generateVectorHatchSegments(
    fillPolygons,
    input.hatchPattern ?? 'solid',
    input.bbox,
    Math.max(dx, dy) * 1.35
  );

  return {
    ok: true,
    data: {
      status,
      fillPolygons,
      hatchSegments,
      solidBoundarySegments,
      dashedBoundarySegments,
      labelAnchor,
      approxClippedArea,
      stats: {
        gridX,
        gridY,
        constraintCount: normalized.length,
        fieldEvaluations,
        fillPolygonCount: fillPolygons.length,
        solidEdgeCount: solidBoundarySegments.length,
        dashedEdgeCount: dashedBoundarySegments.length,
        invalidSampleCount,
        poleRejectionCount,
        hitBudget,
        computeMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart,
      },
      warnings,
    },
  };
}

/**
 * Generate native vector hatch line segments clipped directly to convex sub-cell polygons
 * (preserves holes and disconnected components with 100% geometric accuracy across SVG, PDF, and TikZ).
 */
export function generateVectorHatchSegments(
  fillPolygons: readonly (readonly Vec2[])[],
  pattern: HatchPattern,
  bbox: BoundingBox,
  spacingWorld: number
): Array<[Vec2, Vec2]> {
  if (
    pattern === 'none' ||
    pattern === 'solid' ||
    pattern === 'transparent' ||
    fillPolygons.length === 0
  ) {
    return [];
  }

  const [xMinRaw, yMaxRaw, xMaxRaw, yMinRaw] = bbox;
  const xMin = Math.min(xMinRaw, xMaxRaw);
  const xMax = Math.max(xMinRaw, xMaxRaw);
  const yMin = Math.min(yMinRaw, yMaxRaw);
  const yMax = Math.max(yMinRaw, yMaxRaw);
  const step = Math.max(1e-3, spacingWorld);

  // Determine line family normals (nx, ny) for the selected hatch preset
  const families: Array<[number, number]> = [];
  if (pattern === 'diagonal_fwd' || pattern === 'crosshatch') {
    families.push([Math.SQRT1_2, -Math.SQRT1_2]); // slope +1 (45°)
  }
  if (pattern === 'diagonal_bwd' || pattern === 'crosshatch') {
    families.push([Math.SQRT1_2, Math.SQRT1_2]); // slope -1 (-45°)
  }
  if (pattern === 'horizontal' || pattern === 'grid') {
    families.push([0, 1]);
  }
  if (pattern === 'vertical' || pattern === 'grid') {
    families.push([1, 0]);
  }
  if (pattern === 'dots') {
    // Emit tiny crisp cross-ticks at lattice intersections inside polygons
    const segments: Array<[Vec2, Vec2]> = [];
    const tick = step * 0.09;
    for (const poly of fillPolygons) {
      if (segments.length >= REGION_LIMITS.MAX_HATCH_SEGMENTS) break;
      let pMinX = Infinity;
      let pMaxX = -Infinity;
      let pMinY = Infinity;
      let pMaxY = -Infinity;
      for (const p of poly) {
        if (p[0] < pMinX) pMinX = p[0];
        if (p[0] > pMaxX) pMaxX = p[0];
        if (p[1] < pMinY) pMinY = p[1];
        if (p[1] > pMaxY) pMaxY = p[1];
      }
      const gx0 = Math.ceil(pMinX / step) * step;
      const gy0 = Math.ceil(pMinY / step) * step;
      for (let gx = gx0; gx <= pMaxX + 1e-9; gx += step) {
        for (let gy = gy0; gy <= pMaxY + 1e-9; gy += step) {
          if (pointInConvexOrSimplePoly(gx, gy, poly)) {
            segments.push([
              [gx - tick, gy],
              [gx + tick, gy],
            ]);
          }
        }
      }
    }
    return segments;
  }

  const out: Array<[Vec2, Vec2]> = [];
  for (const [nx, ny] of families) {
    const tx = -ny;
    const ty = nx;
    // Clip each family line n·p = c against every sub-cell polygon
    for (const poly of fillPolygons) {
      if (out.length >= REGION_LIMITS.MAX_HATCH_SEGMENTS) break;
      let minC = Infinity;
      let maxC = -Infinity;
      for (const p of poly) {
        const c = nx * p[0] + ny * p[1];
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
      const cStart = Math.ceil(minC / step) * step;
      for (let c = cStart; c <= maxC + 1e-9; c += step) {
        if (out.length >= REGION_LIMITS.MAX_HATCH_SEGMENTS) break;
        const hits: Array<{ t: number; pt: Vec2 }> = [];
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i]!;
          const b = poly[(i + 1) % poly.length]!;
          const da = nx * a[0] + ny * a[1] - c;
          const db = nx * b[0] + ny * b[1] - c;
          if ((da <= 0 && db >= 0) || (da >= 0 && db <= 0)) {
            const denom = db - da;
            if (Math.abs(denom) > 1e-12) {
              const u = -da / denom;
              if (u >= -1e-9 && u <= 1 + 1e-9) {
                const px = a[0] + u * (b[0] - a[0]);
                const py = a[1] + u * (b[1] - a[1]);
                if (px >= xMin - 1e-6 && px <= xMax + 1e-6 && py >= yMin - 1e-6 && py <= yMax + 1e-6) {
                  hits.push({ t: tx * px + ty * py, pt: [px, py] });
                }
              }
            }
          }
        }
        if (hits.length >= 2) {
          hits.sort((u, v) => u.t - v.t);
          const first = hits[0]!.pt;
          const last = hits[hits.length - 1]!.pt;
          if (Math.hypot(last[0] - first[0], last[1] - first[1]) > 1e-7) {
            out.push([first, last]);
          }
        }
      }
    }
  }
  return out;
}

function pointInConvexOrSimplePoly(px: number, py: number, poly: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]![0];
    const yi = poly[i]![1];
    const xj = poly[j]![0];
    const yj = poly[j]![1];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
