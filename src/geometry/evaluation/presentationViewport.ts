import {
  DEFAULT_BOUNDING_BOX,
  type BoundingBox,
  type GeometryDocument,
} from '../model/document';
import { evaluateDocument } from './evaluator';

export type PresentationViewMode = 'auto_fit' | 'saved_view' | 'uniform_scale';

export interface SlidePresentationView {
  /** Authoritative world-coordinate bounding box [xmin, ymax, xmax, ymin] */
  boundingBox: BoundingBox;
  /** World-coordinate center [cx, cy] */
  center: [number, number];
  /** World-coordinate vertical span (ymax - ymin), used for aspect-ratio-safe framing */
  worldHeight: number;
  updatedAt: string;
}

const MAX_FINITE_COORD = 1e6;
const MIN_WORLD_SPAN = 1.2;
const DEFAULT_PADDING_RATIO = 0.14;

const INFINITE_LINEAR_KINDS = new Set([
  'line_two_points',
  'ray_two_points',
  'parallel_line',
  'perpendicular_line',
  'perpendicular_bisector',
  'angle_bisector',
  'tangent_line',
  'tangent_line_at',
  'normal_line_at',
]);

function isFiniteCoord(x: number | undefined, y: number | undefined): x is number {
  return (
    typeof x === 'number' &&
    typeof y === 'number' &&
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    Math.abs(x) < MAX_FINITE_COORD &&
    Math.abs(y) < MAX_FINITE_COORD
  );
}

/**
 * Compute tight world-coordinate bounding box of all visible, finite, bounded geometric
 * objects in a document, excluding axes, grid, hidden objects, and infinite lines/rays.
 * Never mutates object coordinates.
 */
export function computeDocumentContentBounds(
  doc: GeometryDocument,
  opts?: { includeAuxiliary?: boolean; paddingRatio?: number }
): BoundingBox {
  const includeAuxiliary = opts?.includeAuxiliary ?? true;
  const paddingRatio = opts?.paddingRatio ?? DEFAULT_PADDING_RATIO;
  const evalMap = evaluateDocument(doc);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const includePt = (x: number | undefined, y: number | undefined) => {
    if (!isFiniteCoord(x, y)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y! < minY) minY = y!;
    if (y! > maxY) maxY = y!;
  };

  for (const id of doc.constructionOrder) {
    const def = doc.objects[id];
    if (!def || !def.visible) continue;
    if (!includeAuxiliary && def.auxiliary) continue;
    if (INFINITE_LINEAR_KINDS.has(def.kind)) continue;

    const ev = evalMap.get(id);
    if (!ev || ev.status !== 'defined') continue;

    // Points & text annotations
    if ('x' in ev && 'y' in ev && ev.x !== undefined && ev.y !== undefined) {
      includePt(ev.x, ev.y);
      continue;
    }

    // Bounded linear objects (segments & vectors only)
    if (
      (def.kind === 'segment_two_points' || def.kind === 'vector_two_points') &&
      'p1' in ev &&
      'p2' in ev &&
      ev.p1 &&
      ev.p2
    ) {
      includePt(ev.p1[0], ev.p1[1]);
      includePt(ev.p2[0], ev.p2[1]);
      continue;
    }

    // Polygons & triangles
    if ('vertices' in ev && Array.isArray(ev.vertices)) {
      for (const v of ev.vertices) {
        includePt(v[0], v[1]);
      }
      continue;
    }

    // Circles
    if ('center' in ev && 'radius' in ev && ev.center && typeof ev.radius === 'number' && Number.isFinite(ev.radius)) {
      const [cx, cy] = ev.center;
      const r = Math.abs(ev.radius);
      if (r < MAX_FINITE_COORD) {
        includePt(cx - r, cy - r);
        includePt(cx + r, cy + r);
      }
      continue;
    }

    // Circular arcs, circular sectors, bounded curves, conics, function plots
    if ('segments' in ev && Array.isArray(ev.segments)) {
      for (const seg of ev.segments) {
        for (const pt of seg) {
          // Clamp extreme asymptotic samples to current viewport envelope for function_plot
          if (def.kind === 'function_plot' && Math.abs(pt[1]) > 500) continue;
          includePt(pt[0], pt[1]);
        }
      }
      continue;
    }

    // Polar curves
    if ('polarSegments' in ev && Array.isArray(ev.polarSegments)) {
      for (const seg of ev.polarSegments) {
        for (const pt of seg.points) {
          includePt(pt[0], pt[1]);
        }
      }
      continue;
    }

    // Inequality regions
    if ('regionData' in ev && ev.regionData) {
      for (const poly of ev.regionData.fillPolygons) {
        for (const pt of poly) {
          includePt(pt[0], pt[1]);
        }
      }
      continue;
    }

    // Transformed objects (bounded shapes only)
    if (ev.kind === 'transformed_object') {
      if (ev.shapeKind === 'point') {
        includePt(ev.x, ev.y);
      } else if (ev.shapeKind === 'segment' || ev.shapeKind === 'vector') {
        if (ev.p1 && ev.p2) {
          includePt(ev.p1[0], ev.p1[1]);
          includePt(ev.p2[0], ev.p2[1]);
        }
      } else if (ev.shapeKind === 'circle' && ev.center && ev.radius !== undefined) {
        includePt(ev.center[0] - ev.radius, ev.center[1] - ev.radius);
        includePt(ev.center[0] + ev.radius, ev.center[1] + ev.radius);
      } else if (ev.shapeKind === 'polygon' && ev.vertices) {
        for (const v of ev.vertices) includePt(v[0], v[1]);
      }
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minY) || !Number.isFinite(maxY)) {
    return [...(doc.viewport.boundingBox ?? DEFAULT_BOUNDING_BOX)] as BoundingBox;
  }

  const rawW = Math.max(maxX - minX, MIN_WORLD_SPAN);
  const rawH = Math.max(maxY - minY, MIN_WORLD_SPAN);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const padX = rawW * paddingRatio;
  const padY = rawH * paddingRatio;

  return [cx - rawW / 2 - padX, cy + rawH / 2 + padY, cx + rawW / 2 + padX, cy - rawH / 2 - padY];
}

/**
 * Fit a world-coordinate bounding box into a target pixel viewport while strictly
 * preserving 1:1 mathematical aspect ratio (square pixels, zero coordinate distortion).
 */
export function fitBoundsToAspect(
  contentBounds: BoundingBox,
  viewportWidthPx: number,
  viewportHeightPx: number
): BoundingBox {
  const wPx = Math.max(1, viewportWidthPx);
  const hPx = Math.max(1, viewportHeightPx);
  const aspect = wPx / hPx;

  const [xmin, ymax, xmax, ymin] = contentBounds;
  const cx = (xmin + xmax) / 2;
  const cy = (ymin + ymax) / 2;
  let worldW = Math.max(Math.abs(xmax - xmin), MIN_WORLD_SPAN);
  let worldH = Math.max(Math.abs(ymax - ymin), MIN_WORLD_SPAN);

  if (worldW / worldH > aspect) {
    worldH = worldW / aspect;
  } else {
    worldW = worldH * aspect;
  }

  return [cx - worldW / 2, cy + worldH / 2, cx + worldW / 2, cy - worldH / 2];
}

/**
 * Center on the slide's content midpoint while using a uniform world height across slides
 * for direct mathematical scale comparison.
 */
export function computeUniformScaleBounds(
  contentBounds: BoundingBox,
  uniformWorldHeight: number,
  viewportWidthPx: number,
  viewportHeightPx: number
): BoundingBox {
  const aspect = Math.max(1, viewportWidthPx) / Math.max(1, viewportHeightPx);
  const [xmin, ymax, xmax, ymin] = contentBounds;
  const cx = (xmin + xmax) / 2;
  const cy = (ymin + ymax) / 2;
  const worldH = Math.max(uniformWorldHeight, MIN_WORLD_SPAN);
  const worldW = worldH * aspect;
  return [cx - worldW / 2, cy + worldH / 2, cx + worldW / 2, cy - worldH / 2];
}

export function createSlidePresentationViewFromBBox(bbox: BoundingBox): SlidePresentationView {
  const [xmin, ymax, xmax, ymin] = bbox;
  return {
    boundingBox: [xmin, ymax, xmax, ymin],
    center: [(xmin + xmax) / 2, (ymin + ymax) / 2],
    worldHeight: Math.max(Math.abs(ymax - ymin), MIN_WORLD_SPAN),
    updatedAt: new Date().toISOString(),
  };
}

export function resolveSlidePresentationBBox(params: {
  document: GeometryDocument;
  savedPresentationView?: SlidePresentationView;
  mode: PresentationViewMode;
  uniformWorldHeight?: number;
  viewportWidthPx: number;
  viewportHeightPx: number;
  includeAuxiliary?: boolean;
}): BoundingBox {
  const { document, savedPresentationView, mode, uniformWorldHeight, viewportWidthPx, viewportHeightPx, includeAuxiliary } = params;

  if (mode === 'saved_view') {
    if (savedPresentationView) {
      return fitBoundsToAspect(savedPresentationView.boundingBox, viewportWidthPx, viewportHeightPx);
    }
    return fitBoundsToAspect(document.viewport.boundingBox, viewportWidthPx, viewportHeightPx);
  }

  const contentBounds = computeDocumentContentBounds(document, { includeAuxiliary });

  if (mode === 'uniform_scale') {
    const height =
      uniformWorldHeight && Number.isFinite(uniformWorldHeight) && uniformWorldHeight > 0
        ? uniformWorldHeight
        : Math.max(Math.abs(contentBounds[1] - contentBounds[3]), MIN_WORLD_SPAN);
    return computeUniformScaleBounds(contentBounds, height, viewportWidthPx, viewportHeightPx);
  }

  // Default: auto_fit
  return fitBoundsToAspect(contentBounds, viewportWidthPx, viewportHeightPx);
}
