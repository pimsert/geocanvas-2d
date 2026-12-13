import { EPS_ABS, epsLen, isZeroVector } from '../validation/tolerances';
import type { Vec2 } from './intersections';

export type TransformOp =
  | 'translate'
  | 'reflect_line'
  | 'reflect_point'
  | 'rotate'
  | 'dilate';

export interface TransformParams {
  op: TransformOp;
  vector?: Vec2;
  axisP1?: Vec2;
  axisP2?: Vec2;
  center?: Vec2;
  angleRad?: number;
  factor?: number;
}

export function transformPoint(
  p: Vec2,
  params: TransformParams
): { status: 'defined'; point: Vec2 } | { status: 'degenerate'; reason: string } {
  switch (params.op) {
    case 'translate': {
      if (!params.vector) return { status: 'degenerate', reason: 'missing_vector' };
      return { status: 'defined', point: [p[0] + params.vector[0], p[1] + params.vector[1]] };
    }

    case 'reflect_line': {
      if (!params.axisP1 || !params.axisP2) {
        return { status: 'degenerate', reason: 'missing_axis' };
      }
      const dx = params.axisP2[0] - params.axisP1[0];
      const dy = params.axisP2[1] - params.axisP1[1];
      const scale = Math.max(
        Math.abs(params.axisP1[0]),
        Math.abs(params.axisP1[1]),
        Math.abs(params.axisP2[0]),
        Math.abs(params.axisP2[1]),
        1
      );
      if (isZeroVector(dx, dy, scale)) {
        return { status: 'degenerate', reason: 'zero_length_axis' };
      }
      const lenSq = dx * dx + dy * dy;
      const t = ((p[0] - params.axisP1[0]) * dx + (p[1] - params.axisP1[1]) * dy) / lenSq;
      const fx = params.axisP1[0] + t * dx;
      const fy = params.axisP1[1] + t * dy;
      return { status: 'defined', point: [2 * fx - p[0], 2 * fy - p[1]] };
    }

    case 'reflect_point': {
      if (!params.center) return { status: 'degenerate', reason: 'missing_center' };
      return {
        status: 'defined',
        point: [2 * params.center[0] - p[0], 2 * params.center[1] - p[1]],
      };
    }

    case 'rotate': {
      if (!params.center || params.angleRad === undefined || !Number.isFinite(params.angleRad)) {
        return { status: 'degenerate', reason: 'invalid_rotation' };
      }
      const dx = p[0] - params.center[0];
      const dy = p[1] - params.center[1];
      const c = Math.cos(params.angleRad);
      const s = Math.sin(params.angleRad);
      return {
        status: 'defined',
        point: [params.center[0] + c * dx - s * dy, params.center[1] + s * dx + c * dy],
      };
    }

    case 'dilate': {
      if (!params.center || params.factor === undefined || !Number.isFinite(params.factor)) {
        return { status: 'degenerate', reason: 'invalid_scale_factor' };
      }
      const k = params.factor;
      // Note: For k = 0, a transformed point remains mathematically defined at the dilation center!
      return {
        status: 'defined',
        point: [
          params.center[0] + k * (p[0] - params.center[0]),
          params.center[1] + k * (p[1] - params.center[1]),
        ],
      };
    }
  }
}

export function transformRadius(radius: number, params: TransformParams): number | null {
  if (params.op === 'dilate') {
    if (params.factor === undefined || !Number.isFinite(params.factor)) return null;
    const nextR = Math.abs(params.factor) * radius;
    return nextR <= epsLen(Math.max(radius, 1)) ? null : nextR;
  }
  return radius <= EPS_ABS ? null : radius;
}
