/**
 * Pure TypeScript Label Anchor, Content Resolution & Smart Auto-Placement Engine (Phase A4.1 & A4.2).
 *
 * Coordinate convention:
 * - World anchor `(anchorX, anchorY)` is in mathematical coordinates (computed from evaluated geometry).
 * - Screen offset `(offsetX, offsetY)` is in CSS pixels relative to the anchor (+X right, +Y up in
 *   GeoGebra/JSXGraph convention, matching existing `style.labelOffsetX` / `style.labelOffsetY`!).
 * - Manual offsets are strictly preserved across pan, zoom, resize, and re-evaluation; auto placement
 *   never overrides `labelPlacementMode === 'manual'` or `labelLocked === true`.
 */

import type { EvaluatedObject, Vec2 } from '../evaluation/evaluator';
import type {
  BoundingBox,
  GeoObjectDefinition,
  LabelDirection,
  ObjectId,
} from '../model/document';
import { validateAnnotationContent } from '../../mathematics/latexSafety';

export const DIRECTION_OFFSETS: Record<LabelDirection, readonly [number, number]> = {
  top: [0, 22],
  top_right: [14, 16],
  right: [18, 0],
  bottom_right: [14, -18],
  bottom: [0, -24],
  bottom_left: [-18, -18],
  left: [-24, 0],
  top_left: [-18, 16],
};

export const ALL_LABEL_DIRECTIONS: readonly LabelDirection[] = [
  'top_left',
  'top',
  'top_right',
  'left',
  'right',
  'bottom_left',
  'bottom',
  'bottom_right',
];

export interface ResolvedLabelContent {
  text: string;
  contentType: 'plain' | 'latex' | 'mixed';
  valid: boolean;
  error?: string;
}

/**
 * Strip optional outer `$...$` or `$$...$$` delimiters for pure LaTeX caption mode
 * so inputs like `$a_1$` and `a_1` normalize identically without double-delimiter errors.
 */
export function normalizeLatexCaptionSource(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length >= 4) {
    return trimmed.slice(2, -2).trim();
  }
  if (trimmed.startsWith('$') && trimmed.endsWith('$') && trimmed.length >= 2) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Automatically infer the appropriate LabelContentMode from a single GeoGebra-style
 * displayed-label input string (Phase A6.1B).
 * - Empty -> 'name' (falls back to displaying object reference name)
 * - Single `$...$` or `$$...$$` -> 'caption_latex'
 * - Text containing `$...$` segments -> 'caption_mixed'
 * - Plain text without `$` -> 'caption_plain'
 */
export function inferDisplayLabelMode(raw: string): {
  mode: 'name' | 'caption_plain' | 'caption_latex' | 'caption_mixed';
  caption: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { mode: 'name', caption: '' };
  }
  if (
    (trimmed.startsWith('$$') &&
      trimmed.endsWith('$$') &&
      trimmed.length >= 4 &&
      !trimmed.slice(2, -2).includes('$$')) ||
    (trimmed.startsWith('$') &&
      trimmed.endsWith('$') &&
      trimmed.length >= 2 &&
      !trimmed.slice(1, -1).includes('$'))
  ) {
    return { mode: 'caption_latex', caption: trimmed };
  }
  if (/\$[^$]+\$/.test(trimmed)) {
    return { mode: 'caption_mixed', caption: trimmed };
  }
  return { mode: 'caption_plain', caption: trimmed };
}

function formatObjectValue(def: GeoObjectDefinition, ev: EvaluatedObject | undefined): string {
  if (!ev || ev.status !== 'defined') return '?';
  if ('x' in ev && ev.x !== undefined && 'y' in ev && ev.y !== undefined) {
    return `(${ev.x.toFixed(2)}, ${ev.y.toFixed(2)})`;
  }
  if ('length' in ev && ev.length !== undefined) {
    return ev.length.toFixed(2);
  }
  if ('radius' in ev && ev.radius !== undefined) {
    return `r = ${ev.radius.toFixed(2)}`;
  }
  if ('area' in ev && ev.area !== undefined) {
    return `A = ${ev.area.toFixed(2)}`;
  }
  if ('value' in ev && ev.value !== undefined) {
    return ev.value.toFixed(2);
  }
  return def.name;
}

/**
 * Resolve authoritative displayed label content for any geometry object.
 * Strictly separates internal mathematical identity (`def.name`) from display caption.
 */
export function resolveObjectLabelContent(
  def: GeoObjectDefinition,
  ev: EvaluatedObject | undefined
): ResolvedLabelContent {
  const mode = def.style.labelMode ?? 'name';

  if (ev && def.kind === 'numerical_analysis' && ev.kind === 'numerical_analysis' && ev.value !== undefined) {
    const prec = def.displayPrecision ?? 4;
    const valStr = ev.value.toFixed(prec);
    if (mode === 'value') return { text: `≈ ${valStr}`, contentType: 'plain', valid: true };
    if (mode === 'name_value' || mode === 'name') {
      return { text: `${def.name} ≈ ${valStr}`, contentType: 'plain', valid: true };
    }
  }
  if (mode === 'name') {
    return { text: def.name, contentType: 'plain', valid: true };
  }
  if (mode === 'value') {
    return { text: formatObjectValue(def, ev), contentType: 'plain', valid: true };
  }
  if (mode === 'name_value') {
    return {
      text: `${def.name} = ${formatObjectValue(def, ev)}`,
      contentType: 'plain',
      valid: true,
    };
  }
  const rawCaption = (def.style.labelCaption ?? '').trim();
  if (!rawCaption) {
    return { text: def.name, contentType: 'plain', valid: true };
  }
  if (mode === 'caption_plain') {
    return { text: rawCaption, contentType: 'plain', valid: true };
  }
  if (mode === 'caption_latex') {
    const normalized = normalizeLatexCaptionSource(rawCaption);
    const check = validateAnnotationContent(normalized, 'latex');
    if (!check.ok) {
      return { text: def.name, contentType: 'plain', valid: false, error: check.message };
    }
    return { text: check.sanitized, contentType: 'latex', valid: true };
  }
  // caption_mixed
  const check = validateAnnotationContent(rawCaption, 'mixed');
  if (!check.ok) {
    return { text: def.name, contentType: 'plain', valid: false, error: check.message };
  }
  return { text: check.sanitized, contentType: 'mixed', valid: true };
}

/**
 * Compute deterministic mathematical world-space anchor `(x, y)` for any supported object.
 */
export function resolveObjectAnchor(
  def: GeoObjectDefinition,
  ev: EvaluatedObject | undefined,
  bbox: BoundingBox
): Vec2 | null {
  if (!ev || ev.status !== 'defined') return null;

  // Points (free, constrained, intersection, midpoint, projection, tangent, center, polar_point, conic_feature point)
  if ('x' in ev && ev.x !== undefined && 'y' in ev && ev.y !== undefined) {
    return [ev.x, ev.y];
  }

  // Linears (segment, vector, ray, line)
  if ('p1' in ev && ev.p1 && 'p2' in ev && ev.p2) {
    return [0.5 * (ev.p1[0] + ev.p2[0]), 0.5 * (ev.p1[1] + ev.p2[1])];
  }

  // Circles
  if ('center' in ev && ev.center && 'radius' in ev && ev.radius !== undefined) {
    return [ev.center[0], ev.center[1] + ev.radius];
  }

  // Polygons (centroid)
  if ('vertices' in ev && ev.vertices && ev.vertices.length >= 3) {
    let sx = 0;
    let sy = 0;
    for (const v of ev.vertices) {
      sx += v[0];
      sy += v[1];
    }
    return [sx / ev.vertices.length, sy / ev.vertices.length];
  }

  // Curves (function_plot, parametric_curve, conics, polar_curve, implicit_curve)
  if ('segments' in ev && ev.segments && ev.segments.length > 0) {
    const [xMin, yMax, xMax, yMin] = bbox;
    const minX = Math.min(xMin, xMax);
    const maxX = Math.max(xMin, xMax);
    const minY = Math.min(yMin, yMax);
    const maxY = Math.max(yMin, yMax);
    // Pick midpoint of first segment that lies inside viewport
    for (const seg of ev.segments) {
      if (seg.length === 0) continue;
      const mid = seg[Math.floor(seg.length / 2)]!;
      if (mid[0] >= minX && mid[0] <= maxX && mid[1] >= minY && mid[1] <= maxY) {
        return [mid[0], mid[1]];
      }
    }
    const fallback = ev.segments[0]![Math.floor(ev.segments[0]!.length / 2)];
    if (fallback) return [fallback[0], fallback[1]];
  }

  // Inequality region (labelAnchor computed by region evaluator)
  if ('labelAnchor' in ev && ev.labelAnchor) {
    return ev.labelAnchor;
  }

  // Text annotations are handled as free annotations
  if (def.kind === 'text_annotation') return null;

  return null;
}

/**
 * Bounded deterministic automatic label placement (Phase A4.1E).
 * Evaluates 8 candidate directions around the object's screen anchor, scoring against
 * nearby point anchors, segment midpoints, polygon interiors, existing placed labels,
 * and viewport boundaries. Never overrides manual or locked placement.
 */
export function computeAutoLabelOffset(params: {
  targetId: ObjectId;
  anchorWorld: Vec2;
  objects: Readonly<Record<ObjectId, GeoObjectDefinition>>;
  evals: Readonly<Record<ObjectId, EvaluatedObject>>;
  bbox: BoundingBox;
  boardWidthPx: number;
  boardHeightPx: number;
  placedBoxes: ReadonlyArray<{ x: number; y: number; w: number; h: number }>;
  estLabelWidthPx?: number;
  estLabelHeightPx?: number;
}): readonly [number, number] {
  const {
    targetId,
    anchorWorld,
    objects,
    evals,
    bbox,
    boardWidthPx,
    boardHeightPx,
    placedBoxes,
    estLabelWidthPx = 44,
    estLabelHeightPx = 22,
  } = params;

  const [xMin, yMax, xMax, yMin] = bbox;
  const spanX = Math.max(1e-9, xMax - xMin);
  const spanY = Math.max(1e-9, yMax - yMin);
  const toScreen = (wx: number, wy: number): [number, number] => [
    ((wx - xMin) / spanX) * boardWidthPx,
    ((yMax - wy) / spanY) * boardHeightPx,
  ];

  const [ax, ay] = toScreen(anchorWorld[0], anchorWorld[1]);

  // Collect bounded obstacle points (up to 160) in screen coordinates
  const obstaclePts: Array<[number, number]> = [];
  const entries = Object.values(objects);
  const cap = Math.min(entries.length, 160);
  for (let i = 0; i < cap; i++) {
    const o = entries[i]!;
    if (o.id === targetId || !o.visible) continue;
    const ev = evals[o.id];
    const anc = resolveObjectAnchor(o, ev, bbox);
    if (anc) obstaclePts.push(toScreen(anc[0], anc[1]));
  }

  let bestDir: LabelDirection = 'top_right';
  let bestScore = Infinity;

  for (const dir of ALL_LABEL_DIRECTIONS) {
    const [ox, oy] = DIRECTION_OFFSETS[dir];
    // Note: +oy in GeoGebra convention moves UP (smaller CSS top)
    const cx = ax + ox;
    const cy = ay - oy;
    const left = cx - estLabelWidthPx / 2;
    const right = cx + estLabelWidthPx / 2;
    const top = cy - estLabelHeightPx / 2;
    const bottom = cy + estLabelHeightPx / 2;

    let score = 0;

    // 1. Viewport edge penalty
    if (left < 6) score += 200;
    if (right > boardWidthPx - 6) score += 200;
    if (top < 6) score += 200;
    if (bottom > boardHeightPx - 6) score += 200;

    // 2. Label-label overlap penalty
    for (const b of placedBoxes) {
      const overlapX = Math.max(0, Math.min(right, b.x + b.w) - Math.max(left, b.x));
      const overlapY = Math.max(0, Math.min(bottom, b.y + b.h) - Math.max(top, b.y));
      if (overlapX > 0 && overlapY > 0) {
        score += 120 + (overlapX * overlapY) / 10;
      }
    }

    // 3. Nearby geometric anchor penalty
    for (const [px, py] of obstaclePts) {
      const d = Math.hypot(cx - px, cy - py);
      if (d < 34) {
        score += (34 - d) * 3;
      }
    }

    // Deterministic slight preference for top_right / top
    if (dir === 'top_right') score -= 0.5;
    if (dir === 'top') score -= 0.25;

    if (score < bestScore) {
      bestScore = score;
      bestDir = dir;
    }
  }

  return DIRECTION_OFFSETS[bestDir];
}

/**
 * Resolve final screen-space offset `[offsetX, offsetY]` (in CSS px, +Y up) for an object.
 */
export function resolveEffectiveLabelOffset(params: {
  def: GeoObjectDefinition;
  anchorWorld: Vec2;
  objects: Readonly<Record<ObjectId, GeoObjectDefinition>>;
  evals: Readonly<Record<ObjectId, EvaluatedObject>>;
  bbox: BoundingBox;
  boardWidthPx: number;
  boardHeightPx: number;
  placedBoxes: ReadonlyArray<{ x: number; y: number; w: number; h: number }>;
}): readonly [number, number] {
  const { def } = params;
  const mode = def.style.labelPlacementMode ?? 'default';
  if (mode === 'manual' || def.style.labelLocked) {
    return [def.style.labelOffsetX, def.style.labelOffsetY];
  }
  if (mode === 'auto') {
    return computeAutoLabelOffset({
      targetId: def.id,
      anchorWorld: params.anchorWorld,
      objects: params.objects,
      evals: params.evals,
      bbox: params.bbox,
      boardWidthPx: params.boardWidthPx,
      boardHeightPx: params.boardHeightPx,
      placedBoxes: params.placedBoxes,
    });
  }
  if (def.style.labelDirection) {
    return DIRECTION_OFFSETS[def.style.labelDirection];
  }
  return [def.style.labelOffsetX, def.style.labelOffsetY];
}
