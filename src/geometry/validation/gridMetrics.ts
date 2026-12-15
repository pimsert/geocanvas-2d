/**
 * Shared Square Cartesian Grid Metrics (Phase A5.1E).
 *
 * Guarantees:
 * - pixelsPerWorldUnitX === pixelsPerWorldUnitY (via keepaspectratio + equal resize)
 * - gridStepX === gridStepY (single shared nice-number step from {1, 2, 5} × 10^k)
 * - gridCellWidthPx === gridCellHeightPx (strictly square Cartesian grid cells!)
 * - Consistent across interactive JSXGraph board, SVG, PNG, PDF, and TikZ exports.
 */

import type { BoundingBox } from '../model/document';

export interface SquareGridMetrics {
  gridStep: number;
  pixelsPerWorldUnitX: number;
  pixelsPerWorldUnitY: number;
  gridCellWidthPx: number;
  gridCellHeightPx: number;
  aspectRatio: number;
}

/**
 * Compute a single nice-number step from {1, 2, 5} × 10^k so major grid cells
 * stay near `targetCellPx` (default 72 px) on BOTH axes identically.
 */
export function computeSharedSquareGridStep(
  bbox: BoundingBox,
  widthPx: number,
  heightPx: number,
  targetCellPx = 72
): number {
  const [xMin, yMax, xMax, yMin] = bbox;
  if (
    !Number.isFinite(xMin) ||
    !Number.isFinite(yMax) ||
    !Number.isFinite(xMax) ||
    !Number.isFinite(yMin)
  ) {
    return 1;
  }
  const spanX = Math.max(1e-9, Math.abs(xMax - xMin));
  const spanY = Math.max(1e-9, Math.abs(yMax - yMin));
  const w = Math.max(64, Number.isFinite(widthPx) ? widthPx : 800);
  const h = Math.max(64, Number.isFinite(heightPx) ? heightPx : 600);

  // Use the average pixels-per-unit (equal when keepaspectratio=true)
  const ppuX = w / spanX;
  const ppuY = h / spanY;
  const ppu = 0.5 * (ppuX + ppuY);

  const rawStep = targetCellPx / Math.max(1e-9, ppu);
  const exp = Math.floor(Math.log10(rawStep));
  const pow10 = Math.pow(10, exp);
  const frac = rawStep / pow10;

  const nice = frac <= 1.45 ? 1 : frac <= 3.2 ? 2 : frac <= 7.2 ? 5 : 10;

  return nice * pow10;
}

export function computeSquareGridMetrics(
  bbox: BoundingBox,
  widthPx: number,
  heightPx: number,
  gridStep: number
): SquareGridMetrics {
  const [xMin, yMax, xMax, yMin] = bbox;
  const spanX = Math.max(1e-9, Math.abs(xMax - xMin));
  const spanY = Math.max(1e-9, Math.abs(yMax - yMin));
  const pixelsPerWorldUnitX = widthPx / spanX;
  const pixelsPerWorldUnitY = heightPx / spanY;
  const gridCellWidthPx = gridStep * pixelsPerWorldUnitX;
  const gridCellHeightPx = gridStep * pixelsPerWorldUnitY;
  const aspectRatio = gridCellHeightPx > 1e-9 ? gridCellWidthPx / gridCellHeightPx : 1;
  return {
    gridStep,
    pixelsPerWorldUnitX,
    pixelsPerWorldUnitY,
    gridCellWidthPx,
    gridCellHeightPx,
    aspectRatio,
  };
}
