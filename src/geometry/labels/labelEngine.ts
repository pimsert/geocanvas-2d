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
  DynamicValueKind,
  GeoObjectDefinition,
  LabelDirection,
  LabelLeaderStyle,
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
  hidden?: boolean;
  isApproximate?: boolean;
  error?: string;
}

export interface LeaderLineGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  style: LabelLeaderStyle;
  width: number;
  opacity: number;
  color: string;
}

const POINT_LIKE_KINDS = new Set<string>([
  'free_point',
  'point_on_object',
  'intersection_point',
  'midpoint_two_points',
  'midpoint_segment',
  'orthogonal_projection',
  'tangent_point',
  'polygon_vertex',
  'triangle_center',
  'point_expression',
  'polar_point',
  'numerical_intersection',
]);

/**
 * Authoritative object color inherited by labels and leader lines (Phase A6.2J).
 * - Point-like objects inherit `fillColor` (falling back to `strokeColor`).
 * - Lines, segments, rays, vectors, circles, polygons, conics, curves & regions inherit `strokeColor`.
 */
export function resolveInheritedObjectColor(def: GeoObjectDefinition, ev?: EvaluatedObject): string {
  const isPoint =
    POINT_LIKE_KINDS.has(def.kind) ||
    (ev !== undefined && 'x' in ev && ev.x !== undefined && 'y' in ev && ev.y !== undefined) ||
    (def.style.strokeColor?.toLowerCase() === '#ffffff' &&
      Boolean(def.style.fillColor) &&
      def.style.fillColor.toLowerCase() !== '#ffffff');
  if (isPoint) {
    return def.style.fillColor || def.style.strokeColor || '#2563eb';
  }
  return def.style.strokeColor || def.style.fillColor || '#2563eb';
}

function isVeryDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum < 55;
}

/**
 * Resolve final label color according to Phase A6.2J color-inheritance policy:
 * - `inherit_object`: inherits object's authoritative color (auto-lightens near-black in dark UI)
 * - `auto`: theme contrast color (`#f8fafc` dark / `#0f172a` light, or preset labelColor)
 * - `black`: explicit `#000000`
 * - `custom`: user-selected `style.labelColor`
 * - undefined (legacy saved objects): preserves explicit `style.labelColor` if present, else `fallbackColor`
 */
export function resolveObjectLabelColor(
  def: GeoObjectDefinition,
  opts: {
    theme?: 'light' | 'dark';
    fallbackColor?: string;
    grayscale?: boolean;
    evaluation?: EvaluatedObject;
  } = {}
): string {
  const fallback = opts.fallbackColor ?? (opts.theme === 'dark' ? '#f8fafc' : '#0f172a');
  if (opts.grayscale) return '#0f172a';
  const mode = def.style.labelColorMode;
  if (mode === 'inherit_object') {
    const col = resolveInheritedObjectColor(def, opts.evaluation);
    if (opts.theme === 'dark' && isVeryDarkHex(col)) return '#e2e8f0';
    return col;
  }
  if (mode === 'auto') {
    return fallback;
  }
  if (mode === 'black') {
    return '#000000';
  }
  if (mode === 'custom') {
    return def.style.labelColor || fallback;
  }
  // Legacy saved object without explicit labelColorMode
  return def.style.labelColor ?? fallback;
}

/**
 * Compute presentation-only leader line geometry connecting an object's screen anchor
 * to the nearest edge of its label bounding box (never drawing through mathematical text).
 */
export function resolveLeaderLineGeometry(params: {
  def: GeoObjectDefinition;
  ev?: EvaluatedObject;
  anchorX: number;
  anchorY: number;
  labelBox: { left: number; top: number; width: number; height: number };
  labelColor: string;
  grayscale?: boolean;
}): LeaderLineGeometry | null {
  const { def, ev, anchorX, anchorY, labelBox, labelColor, grayscale } = params;
  const mode = def.style.labelLeaderMode ?? 'off';
  if (mode === 'off') return null;

  const cx = labelBox.left + labelBox.width / 2;
  const cy = labelBox.top + labelBox.height / 2;
  const dx = cx - anchorX;
  const dy = cy - anchorY;
  const dist = Math.hypot(dx, dy);
  if (dist < 6) return null;

  if (mode === 'auto' && dist < 28) return null;

  // Clip ray from anchor (anchorX, anchorY) -> label center (cx, cy) against padded label AABB
  const pad = 3;
  const minX = labelBox.left - pad;
  const maxX = labelBox.left + labelBox.width + pad;
  const minY = labelBox.top - pad;
  const maxY = labelBox.top + labelBox.height + pad;

  // If anchor already lies inside the padded label box, do not draw a leader line
  if (anchorX >= minX && anchorX <= maxX && anchorY >= minY && anchorY <= maxY) {
    return null;
  }

  let tMin = 0;
  let tMax = 1;
  if (Math.abs(dx) > 1e-9) {
    const tx1 = (minX - anchorX) / dx;
    const tx2 = (maxX - anchorX) / dx;
    tMin = Math.max(tMin, Math.min(tx1, tx2));
    tMax = Math.min(tMax, Math.max(tx1, tx2));
  }
  if (Math.abs(dy) > 1e-9) {
    const ty1 = (minY - anchorY) / dy;
    const ty2 = (maxY - anchorY) / dy;
    tMin = Math.max(tMin, Math.min(ty1, ty2));
    tMax = Math.min(tMax, Math.max(ty1, ty2));
  }

  const tHit = tMin <= tMax && tMin > 0 && tMin < 1 ? tMin : 1;
  // Pull back slightly from point anchor (3.5px) so leader starts cleanly outside point marker
  const startPull = Math.min(4, dist * 0.2);
  const ux = dx / dist;
  const uy = dy / dist;

  const x1 = anchorX + ux * startPull;
  const y1 = anchorY + uy * startPull;
  const x2 = anchorX + dx * tHit;
  const y2 = anchorY + dy * tHit;
  if (Math.hypot(x2 - x1, y2 - y1) < 4) return null;

  const colorMode = def.style.labelLeaderColorMode ?? 'inherit_object';
  const color = grayscale
    ? '#475569'
    : colorMode === 'inherit_label'
      ? labelColor
      : colorMode === 'custom'
        ? def.style.labelLeaderColor || labelColor
        : resolveInheritedObjectColor(def, ev);

  return {
    x1,
    y1,
    x2,
    y2,
    style: def.style.labelLeaderStyle ?? 'dashed',
    width: Math.max(0.5, Math.min(4, def.style.labelLeaderWidth ?? 1.2)),
    opacity: Math.max(0.1, Math.min(1, def.style.labelLeaderOpacity ?? 0.75)),
    color,
  };
}

/**
 * Expose ONLY mathematically meaningful dynamic value kinds for the selected object (Phase A6.2N).
 * - Infinite lines never expose a finite length.
 * - Rays never expose a finite total length.
 * - Unbounded conics never expose total area or length.
 */
export function getAvailableDynamicValueKinds(
  def: GeoObjectDefinition,
  ev?: EvaluatedObject
): DynamicValueKind[] {
  if (
    POINT_LIKE_KINDS.has(def.kind) ||
    (def.kind === 'transformed_object' && ev && 'x' in ev && ev.x !== undefined) ||
    (def.kind === 'conic_feature' && ev && 'x' in ev && ev.x !== undefined)
  ) {
    return def.kind === 'polar_point'
      ? ['coords_polar', 'coords_cartesian']
      : ['coords_cartesian', 'coords_polar'];
  }
  if (
    def.kind === 'segment_two_points' ||
    (def.kind === 'transformed_object' && ev && 'length' in ev && ev.length !== undefined)
  ) {
    return ['length'];
  }
  if (
    def.kind === 'line_two_points' ||
    def.kind === 'perpendicular_line' ||
    def.kind === 'parallel_line' ||
    def.kind === 'perpendicular_bisector' ||
    def.kind === 'angle_bisector' ||
    def.kind === 'tangent_line' ||
    def.kind === 'conic_feature'
  ) {
    return ['equation', 'slope'];
  }
  if (def.kind === 'ray_two_points') {
    return ['origin_direction'];
  }
  if (def.kind === 'vector_two_points') {
    return ['components', 'magnitude'];
  }
  if (def.kind === 'measurement') {
    return def.metric === 'angle_three_points' || def.metric === 'angle_three_points_ccw' || def.metric === 'angle_three_points_reflex' || def.metric === 'angle_lines'
      ? ['angle_deg', 'angle_rad']
      : ['value'];
  }
  if (
    def.kind === 'circle_center_point' ||
    def.kind === 'circle_center_radius' ||
    def.kind === 'circle_three_points' ||
    def.kind === 'circumcircle' ||
    def.kind === 'incircle' ||
    (def.kind === 'transformed_object' && ev && 'radius' in ev && ev.radius !== undefined)
  ) {
    return ['radius', 'diameter', 'circumference', 'area'];
  }
  if (
    def.kind === 'triangle' ||
    def.kind === 'polygon' ||
    def.kind === 'regular_polygon' ||
    (def.kind === 'transformed_object' && ev && 'vertices' in ev && ev.vertices !== undefined)
  ) {
    return ['area', 'perimeter'];
  }
  if (
    def.kind === 'general_conic' ||
    def.kind === 'conic_five_points' ||
    def.kind === 'parabola_four_points' ||
    def.kind === 'conic_parabola' ||
    def.kind === 'conic_ellipse' ||
    def.kind === 'conic_hyperbola'
  ) {
    return ['classification', 'equation'];
  }
  if (
    def.kind === 'function_plot' ||
    def.kind === 'parametric_curve' ||
    def.kind === 'polar_curve' ||
    def.kind === 'implicit_curve'
  ) {
    return ['equation'];
  }
  if (
    def.kind === 'numeric_slider' ||
    def.kind === 'numeric_expression' ||
    def.kind === 'numerical_analysis'
  ) {
    return ['value'];
  }
  return ['auto'];
}

export function formatDynamicNumber(
  n: number,
  opts: { precision?: number; trimTrailingZeros?: boolean; scientific?: boolean } = {}
): string {
  if (!Number.isFinite(n)) return '\\text{undefined}';
  const prec = Math.max(0, Math.min(8, Math.round(opts.precision ?? 2)));
  const clean = Math.abs(n) < Math.pow(10, -(prec + 3)) ? 0 : n;
  if (opts.scientific && clean !== 0 && (Math.abs(clean) >= 1e4 || Math.abs(clean) < 1e-2)) {
    const expStr = clean.toExponential(prec);
    const [mantissa, exp] = expStr.split('e');
    const expNum = Number(exp);
    const cleanMantissa = opts.trimTrailingZeros ? mantissa!.replace(/\.?0+$/, '') : mantissa!;
    return `${cleanMantissa}\\times 10^{${expNum}}`;
  }
  const fixed = clean.toFixed(prec);
  return opts.trimTrailingZeros && prec > 0 ? fixed.replace(/\.?0+$/, '') : fixed;
}

export interface FormattedDynamicValue {
  latex: string;
  isApproximate: boolean;
  defined: boolean;
}

/**
 * Evaluate and format an object's dynamic mathematical value from the authoritative
 * EvaluatedObject (never builds a second calculation engine and never substitutes 0 for undefined).
 */
export function formatDynamicValueLatex(
  def: GeoObjectDefinition,
  ev: EvaluatedObject | undefined
): FormattedDynamicValue {
  if (!ev || ev.status !== 'defined') {
    return { latex: '\\text{undefined}', isApproximate: false, defined: false };
  }
  const numOpts = {
    precision: def.style.labelValuePrecision ?? (def.kind === 'numerical_analysis' ? (def.displayPrecision ?? 4) : 2),
    trimTrailingZeros: Boolean(def.style.labelValueTrimTrailingZeros),
    scientific: Boolean(def.style.labelValueScientific),
  };
  const fmt = (v: number) => formatDynamicNumber(v, numOpts);
  const avail = getAvailableDynamicValueKinds(def, ev);
  const requested = def.style.labelValueKind;
  const kind: DynamicValueKind =
    requested && requested !== 'auto' && avail.includes(requested)
      ? requested
      : (avail[0] ?? 'auto');

  // Points
  if ('x' in ev && ev.x !== undefined && 'y' in ev && ev.y !== undefined) {
    if (kind === 'coords_polar') {
      const r = Math.hypot(ev.x, ev.y);
      const thetaRad = Math.atan2(ev.y, ev.x);
      if (def.style.labelValueAngleUnit === 'rad') {
        return { latex: `(${fmt(r)},\\, ${fmt(thetaRad)}\\,\\text{rad})`, isApproximate: false, defined: true };
      }
      const deg = (thetaRad * 180) / Math.PI;
      return { latex: `(${fmt(r)},\\, ${fmt(deg)}^\\circ)`, isApproximate: false, defined: true };
    }
    return { latex: `(${fmt(ev.x)},\\, ${fmt(ev.y)})`, isApproximate: false, defined: true };
  }

  // Segments
  if (kind === 'length' && 'length' in ev && ev.length !== undefined) {
    return { latex: fmt(ev.length), isApproximate: false, defined: true };
  }

  // Vectors
  if (def.kind === 'vector_two_points' && 'p1' in ev && ev.p1 && 'p2' in ev && ev.p2) {
    const dx = ev.p2[0] - ev.p1[0];
    const dy = ev.p2[1] - ev.p1[1];
    if (kind === 'magnitude') {
      return { latex: fmt(Math.hypot(dx, dy)), isApproximate: false, defined: true };
    }
    return { latex: `\\langle ${fmt(dx)},\\, ${fmt(dy)} \\rangle`, isApproximate: false, defined: true };
  }

  // Rays
  if (def.kind === 'ray_two_points' && 'p1' in ev && ev.p1 && 'p2' in ev && ev.p2) {
    const dx = ev.p2[0] - ev.p1[0];
    const dy = ev.p2[1] - ev.p1[1];
    const mag = Math.hypot(dx, dy);
    if (mag < 1e-12) return { latex: '\\text{undefined}', isApproximate: false, defined: false };
    return {
      latex: `(${fmt(ev.p1[0])},${fmt(ev.p1[1])}) + t\\langle ${fmt(dx / mag)},${fmt(dy / mag)} \\rangle`,
      isApproximate: false,
      defined: true,
    };
  }

  // Infinite Lines
  if ('p1' in ev && ev.p1 && 'p2' in ev && ev.p2) {
    const dx = ev.p2[0] - ev.p1[0];
    const dy = ev.p2[1] - ev.p1[1];
    if (kind === 'slope') {
      if (Math.abs(dx) < 1e-10) return { latex: '\\text{undefined}', isApproximate: false, defined: false };
      return { latex: fmt(dy / dx), isApproximate: false, defined: true };
    }
    if (Math.abs(dx) < 1e-10) {
      return { latex: `x = ${fmt(ev.p1[0])}`, isApproximate: false, defined: true };
    }
    const m = dy / dx;
    const b = ev.p1[1] - m * ev.p1[0];
    const sign = b >= 0 ? '+' : '-';
    return { latex: `y = ${fmt(m)}x ${sign} ${fmt(Math.abs(b))}`, isApproximate: false, defined: true };
  }

  // Circles
  if ('radius' in ev && ev.radius !== undefined) {
    const r = ev.radius;
    if (kind === 'diameter') return { latex: fmt(2 * r), isApproximate: false, defined: true };
    if (kind === 'circumference') return { latex: fmt(2 * Math.PI * r), isApproximate: false, defined: true };
    if (kind === 'area') return { latex: fmt(Math.PI * r * r), isApproximate: false, defined: true };
    return { latex: `r = ${fmt(r)}`, isApproximate: false, defined: true };
  }

  // Triangles & Polygons
  if ('vertices' in ev && ev.vertices && ev.vertices.length >= 3) {
    const verts = ev.vertices;
    if (kind === 'perimeter') {
      let perim = 0;
      for (let i = 0; i < verts.length; i++) {
        const a = verts[i]!;
        const b = verts[(i + 1) % verts.length]!;
        perim += Math.hypot(b[0] - a[0], b[1] - a[1]);
      }
      return { latex: fmt(perim), isApproximate: false, defined: true };
    }
    let twiceArea = 0;
    for (let i = 0; i < verts.length; i++) {
      const a = verts[i]!;
      const b = verts[(i + 1) % verts.length]!;
      twiceArea += a[0] * b[1] - b[0] * a[1];
    }
    return { latex: fmt(Math.abs(twiceArea) / 2), isApproximate: false, defined: true };
  }

  // Angles
  if (
    def.kind === 'measurement' &&
    (def.metric === 'angle_three_points' || def.metric === 'angle_three_points_ccw' || def.metric === 'angle_three_points_reflex' || def.metric === 'angle_lines') &&
    ev.kind === 'measurement' &&
    ev.value !== undefined
  ) {
    const deg = ev.angleDeg ?? ev.value * 180 / Math.PI;
    if (kind === 'angle_rad' || def.style.labelValueAngleUnit === 'rad') {
      return { latex: `${fmt((deg * Math.PI) / 180)}\\,\\text{rad}`, isApproximate: false, defined: true };
    }
    return { latex: `${fmt(deg)}^\\circ`, isApproximate: false, defined: true };
  }

  // General conics
  if ('analysis' in ev && ev.analysis) {
    if (kind === 'equation') {
      return { latex: ev.analysis.canonicalLatex, isApproximate: false, defined: true };
    }
    return { latex: `\\text{${ev.analysis.labelEn}}`, isApproximate: false, defined: true };
  }

  // Functions & Curves
  if (def.kind === 'function_plot') {
    return { latex: `y = ${def.expression}`, isApproximate: false, defined: true };
  }
  if (def.kind === 'polar_curve') {
    return { latex: `r = ${def.expression}`, isApproximate: false, defined: true };
  }
  if (def.kind === 'implicit_curve') {
    return { latex: `${def.equation}`, isApproximate: false, defined: true };
  }

  // Numerical analysis (explicitly approximate!)
  if (def.kind === 'numerical_analysis' && 'value' in ev && ev.value !== undefined) {
    return { latex: fmt(ev.value), isApproximate: true, defined: true };
  }

  // Measurements & Sliders
  if ('value' in ev && ev.value !== undefined) {
    return { latex: fmt(ev.value), isApproximate: false, defined: true };
  }

  return { latex: '\\text{undefined}', isApproximate: false, defined: false };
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
  // Bare LaTeX commands without $ delimiters (e.g., GeoGebra angle caption "\theta", "2\theta", "\alpha+\beta")
  if (/\\[A-Za-z]+/.test(trimmed)) {
    const hasThai = /[\u0E00-\u0E7F]/.test(trimmed);
    if (!hasThai) {
      return { mode: 'caption_latex', caption: `$${trimmed}$` };
    }
    const wrapped = trimmed.replace(/(\\[A-Za-z]+(?:\{[^{}]*\})*)/g, '$$$1$$');
    return { mode: 'caption_mixed', caption: wrapped };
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
 * Strictly separates internal mathematical identity (`def.name`) from display caption,
 * and integrates Phase A6.2 dynamic mathematical values (`label_only` | `value_only` | `label_and_value` | `hidden`).
 */
export function resolveObjectLabelContent(
  def: GeoObjectDefinition,
  ev: EvaluatedObject | undefined
): ResolvedLabelContent {
  const valDisplayMode = def.style.labelValueDisplayMode;
  if (valDisplayMode === 'hidden') {
    return { text: '', contentType: 'plain', valid: true, hidden: true };
  }

  // Resolve base caption/name first
  const resolveBase = (): ResolvedLabelContent => {
    const mode = def.style.labelMode ?? 'name';
    const rawCaption = (def.style.labelCaption ?? '').trim();
    if (!rawCaption || mode === 'name' || mode === 'value' || mode === 'name_value') {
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
    const check = validateAnnotationContent(rawCaption, 'mixed');
    if (!check.ok) {
      return { text: def.name, contentType: 'plain', valid: false, error: check.message };
    }
    return { text: check.sanitized, contentType: 'mixed', valid: true };
  };

  if (valDisplayMode === 'value_only') {
    const dyn = formatDynamicValueLatex(def, ev);
    const prefix = dyn.isApproximate && dyn.defined ? '\\approx ' : '';
    return {
      text: `${prefix}${dyn.latex}`,
      contentType: 'latex',
      valid: true,
      isApproximate: dyn.isApproximate,
    };
  }

  if (valDisplayMode === 'label_and_value') {
    const base = resolveBase();
    const dyn = formatDynamicValueLatex(def, ev);
    const sepRaw = def.style.labelValueSeparator ?? (dyn.isApproximate ? ' \\approx ' : ' = ');
    const sepLatex = dyn.isApproximate && !def.style.labelValueSeparator ? ' \\approx ' : sepRaw;
    if (base.contentType === 'latex') {
      return {
        text: `${base.text}${sepLatex}${dyn.latex}`,
        contentType: 'latex',
        valid: base.valid,
        isApproximate: dyn.isApproximate,
        error: base.error,
      };
    }
    if (base.contentType === 'mixed') {
      const joiner = def.style.labelValueMultiline ? ' ' : ' ';
      return {
        text: `${base.text}${joiner}$${sepLatex.trim()} ${dyn.latex}$`,
        contentType: 'mixed',
        valid: base.valid,
        isApproximate: dyn.isApproximate,
        error: base.error,
      };
    }
    // Plain base label (e.g. "A", "พื้นที่") + LaTeX value -> mixed or clean LaTeX
    const hasNonAscii = /[^\x20-\x7E]/.test(base.text);
    if (hasNonAscii) {
      return {
        text: `${base.text} $${sepLatex.trim()} ${dyn.latex}$`,
        contentType: 'mixed',
        valid: base.valid,
        isApproximate: dyn.isApproximate,
      };
    }
    return {
      text: `${base.text}${sepLatex}${dyn.latex}`,
      contentType: 'latex',
      valid: base.valid,
      isApproximate: dyn.isApproximate,
    };
  }

  const mode = def.style.labelMode ?? 'name';

  if (ev && def.kind === 'numerical_analysis' && ev.kind === 'numerical_analysis' && ev.value !== undefined) {
    const prec = def.displayPrecision ?? 4;
    const valStr = ev.value.toFixed(prec);
    if (mode === 'value') return { text: `≈ ${valStr}`, contentType: 'plain', valid: true, isApproximate: true };
    if (mode === 'name_value' || mode === 'name') {
      return { text: `${def.name} ≈ ${valStr}`, contentType: 'plain', valid: true, isApproximate: true };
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
