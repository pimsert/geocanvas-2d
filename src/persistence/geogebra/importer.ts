import { evaluateDocument, projectPointOntoObject, type EvaluatedObject } from '../../geometry/evaluation/evaluator';
import {
  createEmptyDocument, DEFAULT_LINE_STYLE, DEFAULT_POINT_STYLE, DEFAULT_POLYGON_STYLE,
  DEFAULT_CIRCLE_STYLE, DEFAULT_MEASUREMENT_STYLE, GeoObjectDefinitionSchema,
  MIN_REGULAR_SIDES, MAX_REGULAR_SIDES,
  isEffectivePoint, isEffectiveLinear, isEffectiveCircle, isEffectivePolygon,
  type GeometryDocument, type GeoStyle,
} from '../../geometry/model/document';
import { inferDisplayLabelMode } from '../../geometry/labels/labelEngine';
import { validateAnnotationContent } from '../../mathematics/latexSafety';
import { parseAndValidateProjectFile } from '../projectFileFormat';
import { readGgbXml } from './archive';

export interface GgbImportDiagnostics {
  helperCount: number;
  categories: {
    unsupportedCommands: string[];
    unsupportedElements: string[];
    missingDependencies: string[];
    invalidGeometry: string[];
    intentionalOmissions: string[];
  };
}

export interface GgbImportReport {
  document: GeometryDocument;
  imported: number;
  total: number;
  omitted: string[];
  notes: string[];
  diagnostics?: GgbImportDiagnostics;
}

const MAX_ELEMENTS = 1000;
const children = (e: Element, name: string) => Array.from(e.children).filter(c => c.tagName === name);
const child = (e: Element, name: string) => children(e, name)[0];
const attr = (e: Element | undefined, name: string) => e?.getAttribute(name) ?? undefined;
const num = (e: Element | undefined, name: string) => {
  const s = attr(e, name);
  return s === undefined || !s.trim() ? NaN : Number(s);
};
const clamp = (n: number, min: number, max: number, fallback: number) =>
  Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;

function coords(e: Element | undefined): [number, number] | undefined {
  if (!e) return;
  const c = child(e, 'coords');
  const x = num(c, 'x'), y = num(c, 'y'), z = num(c, 'z');
  if (Number.isFinite(x / z) && Number.isFinite(y / z) && Math.max(Math.abs(x / z), Math.abs(y / z)) < 1e9) {
    return [x / z, y / z];
  }
}

function style(e: Element, notes: Set<string>, baseFontSize = 14): GeoStyle {
  const type = attr(e, 'type');
  const label = attr(e, 'label') ?? '';
  const base = type === 'point' ? DEFAULT_POINT_STYLE
    : type === 'polygon' ? DEFAULT_POLYGON_STYLE
      : (type === 'conic' || type === 'conicpart') ? DEFAULT_CIRCLE_STYLE
        : type === 'angle' ? DEFAULT_MEASUREMENT_STYLE
          : DEFAULT_LINE_STYLE;
  const color = child(e, 'objColor');
  const rgb = ['r', 'g', 'b'].map(k => num(color, k));
  const hex = rgb.every(n => Number.isInteger(n) && n >= 0 && n <= 255)
    ? '#' + rgb.map(n => n.toString(16).padStart(2, '0')).join('')
    : base.strokeColor;
  const ls = child(e, 'lineStyle'), offset = child(e, 'labelOffset');
  const fontEl = child(e, 'font');
  const sizeM = num(fontEl, 'sizeM');
  const fontSize = Number.isFinite(sizeM) && sizeM > 0
    ? clamp(Math.round(baseFontSize * sizeM), 10, 28, base.fontSize)
    : clamp(Math.round(baseFontSize), 10, 28, base.fontSize);
  const dash = num(ls, 'type');
  const labelMode = num(child(e, 'labelMode'), 'val');
  const caption = attr(child(e, 'caption'), 'val');
  let captionStyle: Partial<GeoStyle> = {};
  if ((labelMode === 3 || labelMode === 9) && caption) {
    const inferred = inferDisplayLabelMode(caption);
    const mode = inferred.mode === 'caption_latex' ? 'latex' : inferred.mode === 'caption_mixed' ? 'mixed' : 'plain';
    const raw = mode === 'latex' ? inferred.caption.replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim() : inferred.caption;
    if (caption.length <= 300 && !caption.includes('{{') && !/[<>]/.test(caption) && validateAnnotationContent(raw, mode).ok) {
      captionStyle = { labelMode: inferred.mode, labelCaption: inferred.caption };
    } else notes.add(label + ': unsupported caption omitted');
  } else if (type !== 'text' && label.includes('_') && /^[\p{L}][\p{L}\p{N}'′]*_(\{[\p{L}\p{N}'′]+\}|[\p{L}\p{N}'′]+)$/u.test(label)) {
    const latexSub = label.includes('{') ? label : label.replace(/_(.+)$/, '_{$1}');
    if (validateAnnotationContent(latexSub, 'latex').ok) {
      captionStyle = { labelMode: 'caption_latex', labelCaption: `$${latexSub}$` };
    }
  }
  return {
    ...base, ...captionStyle, strokeColor: hex, fillColor: hex,
    fontSize,
    labelColorMode: 'inherit_object',
    strokeWidth: clamp(num(ls, 'thickness') / 2, 0.5, 12, base.strokeWidth),
    fillOpacity: type === 'point' ? 1 : clamp(num(color, 'alpha'), 0, 1, base.fillOpacity),
    pointSize: clamp(num(child(e, 'pointSize'), 'val'), 2, 12, base.pointSize),
    dash: dash === 10 ? 1 : dash === 15 ? 2 : dash === 20 || dash === 30 ? 3 : 0,
    labelVisible: attr(child(e, 'show'), 'label') === 'true',
    labelOffsetX: clamp(num(offset, 'x'), -400, 400, base.labelOffsetX),
    labelOffsetY: clamp(-num(offset, 'y'), -400, 400, base.labelOffsetY),
    ...(offset ? { labelPlacementMode: 'manual' as const } : {}),
    ...(labelMode === 1 || labelMode === 2 || labelMode === 9
      ? { labelValueDisplayMode: labelMode === 2 ? 'value_only' as const : 'label_and_value' as const }
      : {}),
  };
}

function indexed(e: Element | undefined): string[] {
  if (!e) return [];
  return Array.from(e.attributes)
    .filter(a => /^a\d+$/.test(a.name))
    .sort((a, b) => Number(a.name.slice(1)) - Number(b.name.slice(1)))
    .map(a => a.value);
}

function unquoteGgbStringLiteral(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 2 || !trimmed.startsWith('"') || !trimmed.endsWith('"')) return null;
  let out = '';
  for (let i = 1; i < trimmed.length - 1; i++) {
    const ch = trimmed[i]!;
    if (ch === '\\' && i + 1 < trimmed.length - 1) {
      const next = trimmed[i + 1]!;
      if (next === '"' || next === '\\') {
        out += next;
        i++;
      } else if (next === 'n') {
        out += '\n';
        i++;
      } else {
        out += '\\' + next;
        i++;
      }
    } else if (ch === '"') {
      // Unescaped quote inside string means concatenation/expression, not a pure literal
      return null;
    } else {
      out += ch;
    }
  }
  return out;
}

function parseAngleConfig(element: Element): {
  metric: 'angle_three_points' | 'angle_three_points_ccw' | 'angle_three_points_reflex';
  effectiveStyle: number;
  emphasizeRightAngle: boolean;
  arcSizePx: number;
} {
  const styleVal = num(child(element, 'angleStyle'), 'val');
  // GeoGebra GeoAngle.AngleStyle: 0 = ANTICLOCKWISE (0..360°), 1 = ISNOTREFLEX (0..180°), 2 = ISREFLEX (180..360°)
  const effectiveStyle = Number.isFinite(styleVal) ? styleVal : 0;
  if (effectiveStyle !== 0 && effectiveStyle !== 1 && effectiveStyle !== 2) {
    throw new Error('Unsupported angle style');
  }
  const metric = effectiveStyle === 1
    ? 'angle_three_points'
    : effectiveStyle === 2
      ? 'angle_three_points_reflex'
      : 'angle_three_points_ccw';
  const emphasizeRightAngle = attr(child(element, 'emphasizeRightAngle'), 'val') !== 'false';
  const arcSizePx = clamp(num(child(element, 'arcSize'), 'val'), 8, 140, 30);
  return { metric, effectiveStyle, emphasizeRightAngle, arcSizePx };
}

function expectedAngleRadians(element: Element): number {
  const saved = num(child(element, 'value'), 'val');
  if (!Number.isFinite(saved)) return NaN;
  const styleVal = num(child(element, 'angleStyle'), 'val');
  const effectiveStyle = Number.isFinite(styleVal) ? styleVal : 0;
  return effectiveStyle === 1
    ? Math.min(saved, 2 * Math.PI - saved)
    : effectiveStyle === 2
      ? Math.max(saved, 2 * Math.PI - saved)
      : saved;
}

const SUPPORTED_COMMANDS = new Set([
  'Segment', 'Line', 'Ray', 'Vector', 'OrthogonalLine', 'PerpendicularLine',
  'Circle', 'CircleArc', 'CircumcircularArc', 'CircleSector', 'CircumcircularSector', 'Semicircle',
  'Polygon', 'Midpoint', 'LineBisector', 'Point', 'Intersect',
  'AngularBisector', 'Tangent', 'Angle', 'InteriorAngles',
  'Rotate', 'Mirror', 'Reflect', 'Translate', 'Dilate',
]);

export function importGgb(bytes: Uint8Array, title: string, locale: 'th' | 'en'): GgbImportReport {
  return importGgbXml(readGgbXml(bytes), title, locale);
}

export function importGgbXml(xml: string, title: string, locale: 'th' | 'en'): GgbImportReport {
  if (xml.length > 4 * 1024 * 1024 || /<!\s*(?:DOCTYPE|ENTITY)/i.test(xml)) {
    throw new Error('Unsafe or oversized GeoGebra XML');
  }
  const parsed = new DOMParser().parseFromString(xml, 'application/xml');
  const root = parsed.documentElement;
  if (!root || root.tagName !== 'geogebra' || root.namespaceURI || parsed.getElementsByTagName('parsererror').length) {
    throw new Error('Invalid GeoGebra XML');
  }
  const construction = child(root, 'construction');
  if (!construction || children(root, 'construction').length !== 1) {
    throw new Error('Missing or ambiguous construction');
  }
  const elements = children(construction, 'element');
  const commands = children(construction, 'command');
  if (!elements.length || elements.length > MAX_ELEMENTS || commands.length > MAX_ELEMENTS) {
    throw new Error('Unsupported construction size');
  }
  const source = new Map<string, Element>();
  for (const e of elements) {
    const label = attr(e, 'label');
    if (!label || !/^[\p{L}\p{N}_'{}′]{1,48}$/u.test(label) || source.has(label)) {
      throw new Error('Invalid or duplicate object label');
    }
    source.set(label, e);
  }
  const doc = createEmptyDocument(locale);
  doc.metadata.title = title.slice(0, 200) || 'GeoGebra';
  const ids = new Map<string, string>();
  const omitted = new Map<string, string>();
  const diagCats: GgbImportDiagnostics['categories'] = {
    unsupportedCommands: [],
    unsupportedElements: [],
    missingDependencies: [],
    invalidGeometry: [],
    intentionalOmissions: [],
  };
  const notes = new Set<string>();
  const produced = new Set<string>();
  const expressionMap = new Map<string, string>();
  for (const ex of children(construction, 'expression')) {
    const lbl = attr(ex, 'label');
    const exp = attr(ex, 'exp');
    if (lbl && exp !== undefined) expressionMap.set(lbl, exp);
  }
  for (const c of commands) {
    for (const label of indexed(child(c, 'output'))) {
      if (!label) continue;
      if (produced.has(label)) throw new Error('Duplicate construction output');
      produced.add(label);
    }
  }
  const guiFont = num(child(child(root, 'gui') ?? root, 'font'), 'size');
  const baseFontSize = clamp(guiFont, 10, 24, 14);
  const view = child(root, 'euclidianView');
  if (view) {
    const cs = child(view, 'coordSystem'), size = child(view, 'size');
    const x0 = num(cs, 'xZero'), y0 = num(cs, 'yZero'), sx = num(cs, 'scale'), sy = num(cs, 'yscale');
    const w = num(size, 'width'), h = num(size, 'height');
    const bbox: GeometryDocument['viewport']['boundingBox'] = [-x0 / sx, y0 / sy, (w - x0) / sx, (y0 - h) / sy];
    if (sx > 0 && sy > 0 && w > 0 && h > 0 && bbox.every(n => Number.isFinite(n) && Math.abs(n) < 1e9)) {
      doc.viewport.boundingBox = bbox;
    }
    doc.viewport.showAxes = attr(child(view, 'evSettings'), 'axes') !== 'false';
    doc.viewport.showGrid = attr(child(view, 'evSettings'), 'grid') === 'true';
  }
  let serial = 0;
  let helperCount = 0;
  const nextId = () => 'ggb_' + ++serial;

  function insert(label: string, definition: Record<string, unknown>, helper = false): string {
    if (doc.constructionOrder.length >= 2000) throw new Error('Imported object limit exceeded');
    const e = source.get(label);
    const id = nextId();
    const obj = GeoObjectDefinitionSchema.parse({
      id,
      name: helper ? ('GgbAux' + serial + (source.has('GgbAux' + serial) ? '_import' : '')) : label,
      visible: !helper && attr(e && child(e, 'show'), 'object') !== 'false',
      auxiliary: helper || attr(e && child(e, 'auxiliary'), 'val') === 'true',
      locked: helper || attr(e && child(e, 'fixed'), 'val') === 'true',
      style: e && !helper ? style(e, notes, baseFontSize) : { ...DEFAULT_LINE_STYLE, labelVisible: false },
      ...definition,
    });
    doc.objects[id] = obj;
    doc.constructionOrder.push(id);
    if (helper) {
      helperCount++;
    } else {
      ids.set(label, id);
      omitted.delete(label);
    }
    return id;
  }

  function recordOmission(
    label: string,
    reason: string,
    category: keyof GgbImportDiagnostics['categories']
  ): void {
    if (omitted.has(label)) return;
    omitted.set(label, reason);
    diagCats[category].push(`${label}: ${reason}`);
  }

  // Lazy built-in coordinate references (xAxis, yAxis, origin)
  let originHelperId: string | undefined;
  const axisHelperIds: { xAxis?: string; yAxis?: string } = {};
  function getOriginHelper(): string {
    if (!originHelperId) {
      originHelperId = insert('', { kind: 'free_point', parents: [], x: 0, y: 0 }, true);
    }
    return originHelperId;
  }
  function resolveAxis(axisName: 'xAxis' | 'yAxis'): string {
    if (axisHelperIds[axisName]) return axisHelperIds[axisName]!;
    const origin = getOriginHelper();
    const unit = insert('', {
      kind: 'free_point',
      parents: [],
      x: axisName === 'xAxis' ? 1 : 0,
      y: axisName === 'yAxis' ? 1 : 0,
    }, true);
    const lineId = insert('', { kind: 'line_two_points', parents: [origin, unit], p1: origin, p2: unit }, true);
    axisHelperIds[axisName] = lineId;
    return lineId;
  }

  // Cache hidden length measurements for segments used inside radius expressions
  const segLengthHelperIds = new Map<string, string>();
  function getSegmentLengthHelper(segId: string): string {
    const existing = segLengthHelperIds.get(segId);
    if (existing) return existing;
    const lenId = insert('', { kind: 'measurement', parents: [segId], metric: 'segment_length' }, true);
    segLengthHelperIds.set(segId, lenId);
    return lenId;
  }

  const evaluate = () => evaluateDocument({ ...doc });
  const point = (id: string) => !!id && isEffectivePoint(doc, doc.objects[id]);
  const linear = (id: string) => !!id && isEffectiveLinear(doc, doc.objects[id]);
  const arc = (id: string) => !!id && doc.objects[id]?.kind === 'circular_arc';
  const circle = (id: string) => !!id && isEffectiveCircle(doc, doc.objects[id]);
  const polygon = (id: string) => !!id && isEffectivePolygon(doc, doc.objects[id]);
  const pair = (kind: string, a: string, b: string) => ({ kind, parents: [a, b], p1: a, p2: b });
  const uniqueParents = (list: string[]) => Array.from(new Set(list.filter(Boolean)));

  const pointError = (ev: EvaluatedObject | undefined, xy: [number, number]) =>
    ev?.status === 'defined' && 'x' in ev && 'y' in ev && ev.x !== undefined && ev.y !== undefined
      ? Math.hypot(ev.x - xy[0], ev.y - xy[1])
      : Infinity;
  const lineError = (ev: EvaluatedObject | undefined, e: Element) => {
    const c = child(e, 'coords'), a = num(c, 'x'), b = num(c, 'y'), d = num(c, 'z');
    if (!ev || ev.status !== 'defined' || !('p1' in ev) || !ev.p1 || !ev.p2 || !Number.isFinite(d)) return Infinity;
    const norm = Math.hypot(a, b);
    return (Math.abs(a * ev.p1[0] + b * ev.p1[1] + d) + Math.abs(a * ev.p2[0] + b * ev.p2[1] + d)) / norm;
  };
  const angleError = (ev: EvaluatedObject | undefined, e: Element) => {
    const expected = expectedAngleRadians(e);
    if (!Number.isFinite(expected) || ev?.kind !== 'measurement' || ev.status !== 'defined' || ev.value === undefined) {
      return Infinity;
    }
    return Math.abs(ev.value - expected);
  };

  function branch(
    label: string,
    first: Record<string, unknown>,
    second: Record<string, unknown>,
    fallback = 0
  ): number {
    const id = insert(label, first);
    const e = source.get(label)!;
    const xy = coords(e);
    const t = attr(e, 'type');
    const error = (obj: EvaluatedObject | undefined) =>
      t === 'point' ? (xy ? pointError(obj, xy) : Infinity)
        : t === 'angle' ? angleError(obj, e)
          : lineError(obj, e);
    const e0 = error(evaluate().get(id));
    const original = doc.objects[id]!;
    doc.objects[id] = GeoObjectDefinitionSchema.parse({ ...original, ...second });
    const e1 = error(evaluate().get(id));
    const selected = e1 < e0 || (!Number.isFinite(e0) && !Number.isFinite(e1) && fallback === 1) ? 1 : 0;
    if (!selected) doc.objects[id] = original;
    return selected;
  }

  function extend(id: string): string {
    const def = doc.objects[id];
    if (def?.kind === 'segment_two_points') return insert('', pair('line_two_points', def.p1, def.p2), true);
    if (def?.kind === 'ray_two_points') return insert('', pair('line_two_points', def.origin, def.through), true);
    return id;
  }

  // Safe arithmetic translator for GeoGebra angle expressions (e.g. "80°", "-90°", "(-α)", "2*α")
  function translateAngleExpr(raw: string): { expr: string; parents: string[] } | null {
    const s = raw.trim();
    if (!s || s.length > 160) return null;
    const tokenRe = /\s*(\d+(?:\.\d+)?°?|[\p{L}][\p{L}\p{N}_'{}′]*|[+\-*/()])/uy;
    let pos = 0;
    const out: string[] = [];
    const extraParents: string[] = [];
    while (pos < s.length) {
      const wsMatch = /^\s+/.exec(s.slice(pos));
      if (wsMatch) { pos += wsMatch[0].length; if (pos >= s.length) break; }
      tokenRe.lastIndex = pos;
      const m = tokenRe.exec(s);
      if (!m || m.index !== pos) return null;
      const tok = m[1]!;
      pos = tokenRe.lastIndex;
      if (/^[+\-*/()]$/.test(tok)) {
        out.push(tok);
      } else if (/^\d+(?:\.\d+)?°$/.test(tok)) {
        const deg = Number(tok.slice(0, -1));
        if (!Number.isFinite(deg)) return null;
        out.push(`((${deg}) * pi / 180)`);
      } else if (/^\d+(?:\.\d+)?$/.test(tok)) {
        const val = Number(tok);
        if (!Number.isFinite(val)) return null;
        out.push(String(val));
      } else if (tok === 'pi' || tok === 'π') {
        out.push('pi');
      } else {
        const refId = ids.get(tok);
        const refObj = refId ? doc.objects[refId] : undefined;
        if (
          refId &&
          refObj &&
          (refObj.kind === 'numeric_slider' ||
            (refObj.kind === 'measurement' &&
              ['angle_three_points', 'angle_three_points_ccw', 'angle_three_points_reflex', 'angle_lines'].includes(refObj.metric)))
        ) {
          out.push(refId);
          extraParents.push(refId);
        } else {
          return null;
        }
      }
    }
    if (!out.length) return null;
    return { expr: out.join(' '), parents: uniqueParents(extraParents) };
  }

  // Safe arithmetic translator for GeoGebra radius/length expressions (e.g. "f", "k + m", "2 * f")
  function translateLengthExpr(raw: string): { expr: string; parents: string[] } | null {
    const s = raw.trim();
    if (!s || s.length > 160) return null;
    const tokenRe = /\s*(\d+(?:\.\d+)?|[\p{L}][\p{L}\p{N}_'{}′]*|[+\-*/()])/uy;
    let pos = 0;
    const out: string[] = [];
    const extraParents: string[] = [];
    while (pos < s.length) {
      const wsMatch = /^\s+/.exec(s.slice(pos));
      if (wsMatch) { pos += wsMatch[0].length; if (pos >= s.length) break; }
      tokenRe.lastIndex = pos;
      const m = tokenRe.exec(s);
      if (!m || m.index !== pos) return null;
      const tok = m[1]!;
      pos = tokenRe.lastIndex;
      if (/^[+\-*/()]$/.test(tok)) {
        out.push(tok);
      } else if (/^\d+(?:\.\d+)?$/.test(tok)) {
        const val = Number(tok);
        if (!Number.isFinite(val)) return null;
        out.push(String(val));
      } else if (tok === 'pi' || tok === 'π') {
        out.push('pi');
      } else if (tok === 'sqrt' || tok === 'abs') {
        out.push(tok);
      } else {
        const refId = ids.get(tok);
        const refObj = refId ? doc.objects[refId] : undefined;
        if (refId && refObj?.kind === 'segment_two_points') {
          const lenId = getSegmentLengthHelper(refId);
          out.push(lenId);
          extraParents.push(lenId);
        } else if (refId && (refObj?.kind === 'numeric_slider' || refObj?.kind === 'measurement')) {
          out.push(refId);
          extraParents.push(refId);
        } else {
          return null;
        }
      }
    }
    if (!out.length) return null;
    return { expr: out.join(' '), parents: uniqueParents(extraParents) };
  }

  // Pass 1: Independent source points (skip produced commands and expression-defined objects)
  for (const [label, e] of source) {
    if (produced.has(label) || expressionMap.has(label)) continue;
    const xy = coords(e);
    if (attr(e, 'type') === 'point' && xy) {
      insert(label, { kind: 'free_point', parents: [], x: xy[0], y: xy[1] });
    } else if (attr(e, 'type') !== 'text') {
      recordOmission(label, 'unsupported independent object', 'unsupportedElements');
    }
  }

  // Pass 2: Commands in construction order
  for (const c of commands) {
    const name = attr(c, 'name') ?? 'unknown';
    const args = indexed(child(c, 'input')), out = indexed(child(c, 'output'));
    const a = args.map(v => {
      if (ids.has(v)) return ids.get(v)!;
      if ((v === 'xAxis' || v === 'yAxis') && !source.has(v)) return resolveAxis(v);
      return '';
    });
    const [p = '', q = '', r = ''] = a;
    const outputs = out.filter(l => source.has(l));
    if (!outputs.length) continue;
    const label = outputs[0]!;
    const before = doc.constructionOrder.length;
    const beforeHelpers = helperCount;
    let failedEval = false;

    try {
      if (name === 'Segment' && a.length === 2 && point(p) && point(q)) {
        insert(label, pair('segment_two_points', p, q));
      } else if (name === 'Line' && a.length === 2 && point(p) && point(q)) {
        insert(label, pair('line_two_points', p, q));
      } else if (name === 'Ray' && a.length === 2 && point(p) && point(q)) {
        insert(label, { kind: 'ray_two_points', parents: [p, q], origin: p, through: q });
      } else if (name === 'Vector' && a.length === 2 && point(p) && point(q)) {
        insert(label, { kind: 'vector_two_points', parents: [p, q], from: p, to: q });
      } else if (['Line', 'OrthogonalLine', 'PerpendicularLine'].includes(name) && a.length === 2 && point(p) && linear(q)) {
        insert(label, { kind: name === 'Line' ? 'parallel_line' : 'perpendicular_line', parents: [p, q], pointId: p, lineId: q });
      } else if (name === 'Circle' && a.length === 2 && point(p) && point(q)) {
        insert(label, { kind: 'circle_center_point', parents: [p, q], center: p, through: q });
      } else if (name === 'Circle' && a.length === 2 && point(p) && Number(args[1]) > 0 && Number.isFinite(Number(args[1]))) {
        insert(label, { kind: 'circle_center_radius', parents: [p], center: p, radius: Number(args[1]) });
      } else if (name === 'Circle' && a.length === 2 && point(p)) {
        const rad = translateLengthExpr(args[1] ?? '');
        if (rad) {
          insert(label, {
            kind: 'circle_center_radius',
            parents: uniqueParents([p, ...rad.parents]),
            center: p,
            radius: 1,
            radiusExpr: rad.expr,
          });
        }
      } else if (name === 'Circle' && a.length === 3 && a.every(point)) {
        insert(label, { ...pair('circle_three_points', p, q), parents: [p, q, r], p3: r });
      } else if (name === 'CircleArc' && a.length === 3 && a.every(point)) {
        insert(label, { kind: 'circular_arc', parents: [p, q, r], arcMode: 'center_start_end' });
      } else if (name === 'CircumcircularArc' && a.length === 3 && a.every(point)) {
        insert(label, { kind: 'circular_arc', parents: [p, q, r], arcMode: 'three_points' });
      } else if (name === 'CircleSector' && a.length === 3 && a.every(point)) {
        insert(label, { kind: 'circular_sector', parents: [p, q, r], sectorMode: 'center_start_end' });
      } else if (name === 'CircumcircularSector' && a.length === 3 && a.every(point)) {
        insert(label, { kind: 'circular_sector', parents: [p, q, r], sectorMode: 'three_points' });
      } else if (name === 'Semicircle' && a.length === 2 && a.every(point)) {
        insert(label, { kind: 'circular_arc', parents: [p, q], arcMode: 'semicircle' });
      } else if (
        name === 'Polygon' &&
        a.length === 3 &&
        point(p) &&
        point(q) &&
        !point(r) &&
        Number.isInteger(Number(args[2])) &&
        Number(args[2]) >= MIN_REGULAR_SIDES &&
        Number(args[2]) <= MAX_REGULAR_SIDES
      ) {
        const sides = Number(args[2]);
        const polyId = insert(label, {
          kind: 'regular_polygon',
          parents: [p, q],
          p1: p,
          p2: q,
          sides,
          orientation: 'ccw',
        });
        // Check saved third vertex coordinates (out[sides + 1]) to confirm ccw vs cw orientation
        const v2OutLabel = out[sides + 1];
        const v2Saved = v2OutLabel ? coords(source.get(v2OutLabel)) : undefined;
        if (v2Saved) {
          const evCcw = evaluate().get(polyId);
          const ccwV2 = evCcw?.kind === 'regular_polygon' && evCcw.vertices?.[2] ? evCcw.vertices[2] : undefined;
          const errCcw = ccwV2 ? Math.hypot(ccwV2[0] - v2Saved[0], ccwV2[1] - v2Saved[1]) : Infinity;
          if (errCcw > 1e-3) {
            const origPoly = doc.objects[polyId]!;
            doc.objects[polyId] = GeoObjectDefinitionSchema.parse({ ...origPoly, orientation: 'cw' });
            const evCw = evaluate().get(polyId);
            const cwV2 = evCw?.kind === 'regular_polygon' && evCw.vertices?.[2] ? evCw.vertices[2] : undefined;
            const errCw = cwV2 ? Math.hypot(cwV2[0] - v2Saved[0], cwV2[1] - v2Saved[1]) : Infinity;
            if (!(errCw < errCcw)) doc.objects[polyId] = origPoly;
          }
        }
        const vertIds: string[] = [p, q];
        for (let k = 2; k < sides; k++) {
          const vLabel = out[sides + k - 1];
          if (vLabel && source.has(vLabel)) {
            vertIds.push(insert(vLabel, { kind: 'polygon_vertex', parents: [polyId], polygonId: polyId, vertexIndex: k }));
          } else {
            vertIds.push(insert('', { kind: 'polygon_vertex', parents: [polyId], polygonId: polyId, vertexIndex: k }, true));
          }
        }
        for (let i = 0; i < sides; i++) {
          const edgeLabel = out[i + 1];
          if (edgeLabel && source.has(edgeLabel)) {
            insert(edgeLabel, pair('segment_two_points', vertIds[i]!, vertIds[(i + 1) % sides]!));
          }
        }
      } else if (name === 'Polygon' && a.length >= 3 && a.every(point)) {
        insert(label, { kind: a.length === 3 ? 'triangle' : 'polygon', parents: a, vertices: a });
        for (let i = 1; i < out.length && i <= a.length; i++) {
          if (source.has(out[i]!)) insert(out[i]!, pair('segment_two_points', a[i - 1]!, a[i % a.length]!));
        }
      } else if (name === 'Midpoint' && a.length === 2 && point(p) && point(q)) {
        insert(label, pair('midpoint_two_points', p, q));
      } else if (name === 'Midpoint' && a.length === 1 && doc.objects[p]?.kind === 'segment_two_points') {
        insert(label, { kind: 'midpoint_segment', parents: [p], segmentId: p });
      } else if (name === 'LineBisector' && a.length === 1 && doc.objects[p]?.kind === 'segment_two_points') {
        insert(label, { kind: 'perpendicular_bisector', parents: [p], segmentId: p });
      } else if (name === 'LineBisector' && a.length === 2 && point(p) && point(q)) {
        insert(label, pair('perpendicular_bisector', p, q));
      } else if (name === 'Point' && a.length === 1 && p) {
        const xy = coords(source.get(label));
        const ev = evaluate().get(p);
        const projection = xy && ev && projectPointOntoObject(...xy, ev);
        if (projection) {
          insert(label, {
            kind: 'point_on_object',
            parents: [p],
            targetId: p,
            paramType: projection.paramType,
            parameter: projection.parameter,
            edgeIndex: projection.edgeIndex,
          });
        }
      } else if (
        name === 'Intersect' &&
        (a.length === 2 || (a.length === 3 && /^\d+$/.test(args[2] ?? ''))) &&
        [p, q].every(v => linear(v) || circle(v) || arc(v) || polygon(v))
      ) {
        const base = { kind: 'intersection_point', parents: [p, q], obj1: p, obj2: q };
        const hasPoly = polygon(p) || polygon(q);
        if (!hasPoly && outputs.length <= 2) {
          let previous: number | undefined;
          for (const l of outputs) {
            if (previous === undefined) {
              previous = branch(l, { ...base, branchIndex: 0 }, { ...base, branchIndex: 1 }, Number(args[2]) === 2 ? 1 : 0);
            } else {
              insert(l, { ...base, branchIndex: 1 - previous });
            }
          }
        } else {
          // Multi-branch matching (for polygon boundaries or >2 outputs)
          const usedBranches = new Set<number>();
          const maxBranch = hasPoly ? 32 : 2;
          for (const l of outputs) {
            const xy = coords(source.get(l));
            let bestBranch = -1;
            let bestErr = Infinity;
            const probeId = insert(l, { ...base, branchIndex: 0 });
            const baseObj = doc.objects[probeId]!;
            for (let b = 0; b < maxBranch; b++) {
              if (usedBranches.has(b)) continue;
              doc.objects[probeId] = GeoObjectDefinitionSchema.parse({ ...baseObj, branchIndex: b });
              const evPt = evaluate().get(probeId);
              if (evPt?.status !== 'defined') {
                if (b > 1 && bestBranch >= 0) break;
                continue;
              }
              const err = xy ? pointError(evPt, xy) : b;
              if (err < bestErr) {
                bestErr = err;
                bestBranch = b;
                if (err < 1e-6) break;
              }
            }
            const chosen = bestBranch >= 0 ? bestBranch : Math.max(0, (Number(args[2]) || 1) - 1);
            usedBranches.add(chosen);
            doc.objects[probeId] = GeoObjectDefinitionSchema.parse({ ...baseObj, branchIndex: chosen });
          }
        }
      } else if (name === 'AngularBisector' && a.length === 3 && a.every(point)) {
        insert(label, { kind: 'angle_bisector', parents: [p, q, r], p1: p, vertex: q, p2: r, variant: 'internal' });
      } else if (name === 'AngularBisector' && a.length === 2 && linear(p) && linear(q)) {
        const l1 = extend(p), l2 = extend(q);
        const vertex = insert('', { kind: 'intersection_point', parents: [l1, l2], obj1: l1, obj2: l2, branchIndex: 0 }, true);
        const ev = evaluate();
        const v = ev.get(vertex);
        if (!v || v.status !== 'defined' || !('x' in v) || v.x === undefined || v.y === undefined) {
          throw new Error('Parallel or undefined bisector');
        }
        const arms = [l1, l2].map(l => {
          const line = ev.get(l);
          if (!line || !('p1' in line) || !line.p1 || !line.p2) throw new Error('Undefined bisector arm');
          const t = pointError(v, [...line.p1]) > pointError(v, [...line.p2]) ? 0 : 1;
          return insert('', { kind: 'point_on_object', parents: [l], targetId: l, paramType: 'line', parameter: t }, true);
        });
        const base = { kind: 'angle_bisector', parents: [arms[0], vertex, arms[1]], p1: arms[0], vertex, p2: arms[1] };
        const selected = branch(label, { ...base, variant: 'internal' }, { ...base, variant: 'external' });
        if (outputs[1]) insert(outputs[1], { ...base, variant: selected ? 'internal' : 'external' });
      } else if (name === 'Tangent' && a.length === 2 && point(p) && circle(q)) {
        const base = { kind: 'tangent_line', parents: [p, q], pointId: p, circleId: q };
        const selected = branch(label, { ...base, branchIndex: 0 }, { ...base, branchIndex: 1 });
        if (outputs[1]) insert(outputs[1], { ...base, branchIndex: 1 - selected });
      } else if (name === 'Angle' && a.length === 3 && a.every(point)) {
        const element = source.get(label)!;
        const { metric, emphasizeRightAngle, arcSizePx } = parseAngleConfig(element);
        insert(label, { kind: 'measurement', parents: [p, q, r], metric, displayUnit: 'deg', emphasizeRightAngle, arcSizePx });
      } else if (name === 'Angle' && a.length === 2 && linear(p) && linear(q)) {
        const element = source.get(label)!;
        const { metric, emphasizeRightAngle, arcSizePx } = parseAngleConfig(element);
        const l1 = extend(p), l2 = extend(q);
        const vertex = insert('', { kind: 'intersection_point', parents: [l1, l2], obj1: l1, obj2: l2, branchIndex: 0 }, true);
        const ev0 = evaluate();
        const vEv = ev0.get(vertex);
        if (!vEv || vEv.status !== 'defined') throw new Error('Parallel or undefined lines for Angle');
        // Build dynamic direction vectors along l1 and l2 so arms stay at V ± d even when dragging
        const l1a = insert('', { kind: 'point_on_object', parents: [l1], targetId: l1, paramType: 'line', parameter: 0 }, true);
        const l1b = insert('', { kind: 'point_on_object', parents: [l1], targetId: l1, paramType: 'line', parameter: 1 }, true);
        const l2a = insert('', { kind: 'point_on_object', parents: [l2], targetId: l2, paramType: 'line', parameter: 0 }, true);
        const l2b = insert('', { kind: 'point_on_object', parents: [l2], targetId: l2, paramType: 'line', parameter: 1 }, true);
        const v1Pos = insert('', { kind: 'vector_two_points', parents: [l1a, l1b], from: l1a, to: l1b }, true);
        const v1Neg = insert('', { kind: 'vector_two_points', parents: [l1b, l1a], from: l1b, to: l1a }, true);
        const v2Pos = insert('', { kind: 'vector_two_points', parents: [l2a, l2b], from: l2a, to: l2b }, true);
        const v2Neg = insert('', { kind: 'vector_two_points', parents: [l2b, l2a], from: l2b, to: l2a }, true);
        const arm1Pos = insert('', { kind: 'transformed_object', parents: [vertex, v1Pos], sourceId: vertex, op: 'translate', vectorId: v1Pos }, true);
        const arm1Neg = insert('', { kind: 'transformed_object', parents: [vertex, v1Neg], sourceId: vertex, op: 'translate', vectorId: v1Neg }, true);
        const arm2Pos = insert('', { kind: 'transformed_object', parents: [vertex, v2Pos], sourceId: vertex, op: 'translate', vectorId: v2Pos }, true);
        const arm2Neg = insert('', { kind: 'transformed_object', parents: [vertex, v2Neg], sourceId: vertex, op: 'translate', vectorId: v2Neg }, true);
        const candidates: Array<[string, string]> = [
          [arm1Pos, arm2Pos],
          [arm1Pos, arm2Neg],
          [arm1Neg, arm2Pos],
          [arm1Neg, arm2Neg],
        ];
        const angId = insert(label, {
          kind: 'measurement',
          parents: [arm1Pos, vertex, arm2Pos],
          metric,
          displayUnit: 'deg',
          emphasizeRightAngle,
          arcSizePx,
        });
        const baseObj = doc.objects[angId]!;
        let bestErr = Infinity;
        let bestPair = candidates[0]!;
        for (const cand of candidates) {
          doc.objects[angId] = GeoObjectDefinitionSchema.parse({ ...baseObj, parents: [cand[0], vertex, cand[1]] });
          const err = angleError(evaluate().get(angId), element);
          if (err < bestErr) {
            bestErr = err;
            bestPair = cand;
            if (err < 1e-6) break;
          }
        }
        doc.objects[angId] = GeoObjectDefinitionSchema.parse({ ...baseObj, parents: [bestPair[0], vertex, bestPair[1]] });
      } else if (name === 'InteriorAngles' && a.length === 1 && polygon(p)) {
        const polyDef = doc.objects[p]!;
        let vertIds: string[] = [];
        if (polyDef.kind === 'triangle' || polyDef.kind === 'polygon') {
          vertIds = [...polyDef.vertices];
        } else if (polyDef.kind === 'regular_polygon') {
          vertIds = [polyDef.p1, polyDef.p2];
          for (let k = 2; k < polyDef.sides; k++) {
            vertIds.push(insert('', { kind: 'polygon_vertex', parents: [p], polygonId: p, vertexIndex: k }, true));
          }
        } else {
          const evPoly = evaluate().get(p);
          const nVerts = evPoly && 'vertices' in evPoly && Array.isArray(evPoly.vertices) ? evPoly.vertices.length : 0;
          for (let k = 0; k < nVerts; k++) {
            vertIds.push(insert('', { kind: 'polygon_vertex', parents: [p], polygonId: p, vertexIndex: k }, true));
          }
        }
        const n = vertIds.length;
        if (n >= 3) {
          for (let i = 0; i < n && i < out.length; i++) {
            const angLabel = out[i];
            if (!angLabel || !source.has(angLabel)) continue;
            const element = source.get(angLabel)!;
            const { metric, emphasizeRightAngle, arcSizePx } = parseAngleConfig(element);
            const prev = vertIds[(i - 1 + n) % n]!;
            const curr = vertIds[i]!;
            const next = vertIds[(i + 1) % n]!;
            const baseDef = { kind: 'measurement', metric, displayUnit: 'deg', emphasizeRightAngle, arcSizePx };
            branch(
              angLabel,
              { ...baseDef, parents: [next, curr, prev] },
              { ...baseDef, parents: [prev, curr, next] }
            );
          }
        }
      } else if (name === 'Rotate' && (a.length === 2 || (a.length === 3 && point(r))) && p) {
        const ang = translateAngleExpr(args[1] ?? '');
        if (ang) {
          const centerId = a.length === 3 ? r : getOriginHelper();
          insert(label, {
            kind: 'transformed_object',
            parents: uniqueParents([p, centerId, ...ang.parents]),
            sourceId: p,
            op: 'rotate',
            centerId,
            angleExpr: ang.expr,
          });
        }
      } else if ((name === 'Mirror' || name === 'Reflect') && a.length === 2 && p && (linear(q) || point(q))) {
        if (linear(q)) {
          insert(label, {
            kind: 'transformed_object',
            parents: uniqueParents([p, q]),
            sourceId: p,
            op: 'reflect_line',
            axisId: q,
          });
        } else {
          insert(label, {
            kind: 'transformed_object',
            parents: uniqueParents([p, q]),
            sourceId: p,
            op: 'reflect_point',
            centerId: q,
          });
        }
      } else if (name === 'Translate' && a.length === 2 && p && doc.objects[q]?.kind === 'vector_two_points') {
        insert(label, {
          kind: 'transformed_object',
          parents: uniqueParents([p, q]),
          sourceId: p,
          op: 'translate',
          vectorId: q,
        });
      } else if (name === 'Dilate' && (a.length === 2 || (a.length === 3 && point(r))) && p) {
        const fac = Number(args[1]);
        if (Number.isFinite(fac) && fac !== 0) {
          const centerId = a.length === 3 ? r : getOriginHelper();
          insert(label, {
            kind: 'transformed_object',
            parents: uniqueParents([p, centerId]),
            sourceId: p,
            op: 'dilate',
            centerId,
            factorExpr: String(fac),
          });
        }
      }
    } catch {
      failedEval = true;
      // A failed command must not leave orphaned partial outputs/helpers.
      for (const id of doc.constructionOrder.splice(before)) {
        delete doc.objects[id];
        for (const [key, value] of ids) if (value === id) ids.delete(key);
      }
      helperCount = beforeHelpers;
    }

    for (const l of outputs) {
      if (!ids.has(l)) {
        const hasMissingDep = args.some(arg => source.has(arg) && !ids.has(arg));
        if (failedEval) {
          recordOmission(l, `${name} (invalid or degenerate geometry)`, 'invalidGeometry');
        } else if (hasMissingDep) {
          recordOmission(l, `${name} (missing dependency)`, 'missingDependencies');
        } else if (!SUPPORTED_COMMANDS.has(name)) {
          recordOmission(l, `${name} (unsupported command)`, 'unsupportedCommands');
        } else {
          recordOmission(l, `${name} (unsupported signature or argument)`, 'unsupportedCommands');
        }
      }
    }
  }

  // Pass 3: Safe text annotations (independent or expression-defined string literals)
  for (const [label, e] of source) {
    if (ids.has(label) || omitted.has(label)) continue;
    if (attr(e, 'type') !== 'text') continue;
    const rawExp = expressionMap.get(label);
    const textContent = rawExp !== undefined ? unquoteGgbStringLiteral(rawExp) : null;
    if (!textContent || !textContent.trim() || textContent.length > 500 || textContent.includes('{{')) {
      recordOmission(label, 'unsupported dynamic text expression', 'unsupportedElements');
      continue;
    }
    const isLatexFlag = attr(child(e, 'isLaTeX'), 'val') === 'true';
    const inferred = inferDisplayLabelMode(textContent);
    const contentType: 'plain' | 'latex' | 'mixed' =
      inferred.mode === 'caption_latex' ? 'latex'
        : inferred.mode === 'caption_mixed' ? 'mixed'
          : isLatexFlag ? 'latex' : 'plain';
    const cleanText = contentType === 'latex'
      ? textContent.replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim()
      : textContent;
    if (!cleanText || !validateAnnotationContent(cleanText, contentType).ok) {
      recordOmission(label, 'unsafe or unsupported text LaTeX content', 'intentionalOmissions');
      continue;
    }
    const sp = child(e, 'startPoint');
    const anchorName = attr(sp, 'exp');
    const anchorId = anchorName ? ids.get(anchorName) : undefined;
    const spX = num(sp, 'x'), spY = num(sp, 'y'), spZ = num(sp, 'z');
    const hasCoords = Number.isFinite(spX) && Number.isFinite(spY) && (Number.isNaN(spZ) || spZ !== 0);
    const x = hasCoords ? (Number.isFinite(spZ) && spZ !== 0 ? spX / spZ : spX) : 0;
    const y = hasCoords ? (Number.isFinite(spZ) && spZ !== 0 ? spY / spZ : spY) : 0;
    if (!anchorId && !hasCoords) {
      recordOmission(label, 'text missing valid position', 'invalidGeometry');
      continue;
    }
    const fontEl = child(e, 'font');
    const fontFamily = attr(fontEl, 'serif') === 'true' ? 'serif' : 'sans';
    insert(label, {
      kind: 'text_annotation',
      parents: anchorId ? [anchorId] : [],
      text: cleanText,
      contentType,
      fontFamily,
      x: anchorId ? 0 : x,
      y: anchorId ? 0 : y,
      ...(anchorId ? { anchorId } : {}),
      offsetX: 0,
      offsetY: 0,
    });
  }

  for (const label of source.keys()) {
    if (!ids.has(label) && !omitted.has(label)) {
      recordOmission(label, 'unsupported expression or object', 'unsupportedElements');
    }
  }
  if (!ids.size) throw new Error('No supported geometry objects found');

  // Explicitly disclose any mismatch; never freeze a dependent point at its saved position.
  const finalEval = evaluate();
  for (const [label, id] of ids) {
    const e = source.get(label)!;
    const xy = attr(e, 'type') === 'point' ? coords(e) : undefined;
    if (xy && pointError(finalEval.get(id), xy) > 1e-5 * Math.max(1, Math.hypot(...xy))) {
      notes.add(label + ': saved coordinate differs from reconstructed geometry');
    }
    if (attr(e, 'type') === 'angle') {
      const expected = expectedAngleRadians(e);
      const ev = finalEval.get(id);
      if (Number.isFinite(expected) && (ev?.kind !== 'measurement' || ev.value === undefined || Math.abs(ev.value - expected) > 1e-5)) {
        notes.add(label + ': saved angle differs from reconstructed geometry');
      }
    }
    if (['line', 'segment'].includes(attr(e, 'type') ?? '') && lineError(finalEval.get(id), e) > 1e-5) {
      notes.add(label + ': saved line differs from reconstructed geometry');
    }
  }

  const checked = parseAndValidateProjectFile(JSON.stringify(doc));
  if (!checked.ok) throw new Error(checked.message);
  return {
    document: checked.project.document,
    imported: ids.size,
    total: source.size,
    omitted: [...omitted].map(([l, r]) => l + ': ' + r),
    notes: [...notes],
    diagnostics: {
      helperCount,
      categories: diagCats,
    },
  };
}
