import { evaluateDocument, projectPointOntoObject, type EvaluatedObject } from '../../geometry/evaluation/evaluator';
import {
  createEmptyDocument, DEFAULT_LINE_STYLE, DEFAULT_POINT_STYLE, DEFAULT_POLYGON_STYLE,
  DEFAULT_CIRCLE_STYLE, DEFAULT_MEASUREMENT_STYLE, GeoObjectDefinitionSchema,
  isPointKind, type GeometryDocument, type GeoStyle,
} from '../../geometry/model/document';
import { inferDisplayLabelMode } from '../../geometry/labels/labelEngine';
import { validateAnnotationContent } from '../../mathematics/latexSafety';
import { parseAndValidateProjectFile } from '../projectFileFormat';
import { readGgbXml } from './archive';

export interface GgbImportReport {
  document: GeometryDocument;
  imported: number;
  total: number;
  omitted: string[];
  notes: string[];
}
const MAX_ELEMENTS = 1000;
const children = (e: Element, name: string) => Array.from(e.children).filter(c => c.tagName === name);
const child = (e: Element, name: string) => children(e, name)[0];
const attr = (e: Element | undefined, name: string) => e?.getAttribute(name) ?? undefined;
const num = (e: Element | undefined, name: string) => {
  const s = attr(e, name);
  return s === undefined || !s.trim() ? NaN : Number(s);
};
const clamp = (n: number, min: number, max: number, fallback: number) => Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
function coords(e: Element | undefined): [number, number] | undefined {
  if (!e) return;
  const c = child(e, 'coords');
  const x = num(c, 'x'), y = num(c, 'y'), z = num(c, 'z');
  if (Number.isFinite(x / z) && Number.isFinite(y / z) && Math.max(Math.abs(x / z), Math.abs(y / z)) < 1e9) return [x / z, y / z];
}
function style(e: Element, notes: Set<string>, baseFontSize = 14): GeoStyle {
  const type = attr(e, 'type');
  const label = attr(e, 'label') ?? '';
  const base = type === 'point' ? DEFAULT_POINT_STYLE : type === 'polygon' ? DEFAULT_POLYGON_STYLE :
    (type === 'conic' || type === 'conicpart') ? DEFAULT_CIRCLE_STYLE : type === 'angle' ? DEFAULT_MEASUREMENT_STYLE : DEFAULT_LINE_STYLE;
  const color = child(e, 'objColor');
  const rgb = ['r', 'g', 'b'].map(k => num(color, k));
  const hex = rgb.every(n => Number.isInteger(n) && n >= 0 && n <= 255)
    ? '#' + rgb.map(n => n.toString(16).padStart(2, '0')).join('') : base.strokeColor;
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
  if (labelMode === 3 && caption) {
    const inferred = inferDisplayLabelMode(caption);
    const mode = inferred.mode === 'caption_latex' ? 'latex' : inferred.mode === 'caption_mixed' ? 'mixed' : 'plain';
    const raw = mode === 'latex' ? inferred.caption.replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim() : inferred.caption;
    if (caption.length <= 300 && !caption.includes('{{') && !/[<>]/.test(caption) && validateAnnotationContent(raw, mode).ok) {
      captionStyle = { labelMode: inferred.mode, labelCaption: inferred.caption };
    } else notes.add(label + ': unsupported caption omitted');
  } else if (label.includes('_') && /^[\p{L}][\p{L}\p{N}'′]*_(\{[\p{L}\p{N}'′]+\}|[\p{L}\p{N}'′]+)$/u.test(label)) {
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
    ...(labelMode === 1 || labelMode === 2 ? { labelValueDisplayMode: labelMode === 1 ? 'label_and_value' as const : 'value_only' as const } : {}),
  };
}
function indexed(e: Element | undefined): string[] {
  if (!e) return [];
  return Array.from(e.attributes).filter(a => /^a\d+$/.test(a.name))
    .sort((a, b) => Number(a.name.slice(1)) - Number(b.name.slice(1))).map(a => a.value);
}

export function importGgb(bytes: Uint8Array, title: string, locale: 'th' | 'en'): GgbImportReport {
  return importGgbXml(readGgbXml(bytes), title, locale);
}

export function importGgbXml(xml: string, title: string, locale: 'th' | 'en'): GgbImportReport {
  if (xml.length > 4 * 1024 * 1024 || /<!\s*(?:DOCTYPE|ENTITY)/i.test(xml)) throw new Error('Unsafe or oversized GeoGebra XML');
  const parsed = new DOMParser().parseFromString(xml, 'application/xml');
  const root = parsed.documentElement;
  if (!root || root.tagName !== 'geogebra' || root.namespaceURI || parsed.getElementsByTagName('parsererror').length) throw new Error('Invalid GeoGebra XML');
  const construction = child(root, 'construction');
  if (!construction || children(root, 'construction').length !== 1) throw new Error('Missing or ambiguous construction');
  const elements = children(construction, 'element');
  const commands = children(construction, 'command');
  if (!elements.length || elements.length > MAX_ELEMENTS || commands.length > MAX_ELEMENTS) throw new Error('Unsupported construction size');
  const source = new Map<string, Element>();
  for (const e of elements) {
    const label = attr(e, 'label');
    if (!label || !/^[\p{L}\p{N}_'{}′]{1,48}$/u.test(label) || source.has(label)) throw new Error('Invalid or duplicate object label');
    source.set(label, e);
  }
  const doc = createEmptyDocument(locale);
  doc.metadata.title = title.slice(0, 200) || 'GeoGebra';
  const ids = new Map<string, string>();
  const omitted = new Map<string, string>();
  const notes = new Set<string>();
  const produced = new Set<string>();
  const expressions = new Set(children(construction, 'expression').map(e => attr(e, 'label')));
  for (const c of commands) for (const label of indexed(child(c, 'output'))) {
    if (!label) continue;
    if (produced.has(label)) throw new Error('Duplicate construction output');
    produced.add(label);
  }
  const guiFont = num(child(child(root, 'gui') ?? root, 'font'), 'size');
  const baseFontSize = clamp(guiFont, 10, 24, 14);
  const view = child(root, 'euclidianView');
  if (view) {
    const cs = child(view, 'coordSystem'), size = child(view, 'size');
    const x0 = num(cs, 'xZero'), y0 = num(cs, 'yZero'), sx = num(cs, 'scale'), sy = num(cs, 'yscale');
    const w = num(size, 'width'), h = num(size, 'height');
    const bbox: GeometryDocument['viewport']['boundingBox'] = [-x0 / sx, y0 / sy, (w - x0) / sx, (y0 - h) / sy];
    if (sx > 0 && sy > 0 && w > 0 && h > 0 && bbox.every(n => Number.isFinite(n) && Math.abs(n) < 1e9)) doc.viewport.boundingBox = bbox;
    doc.viewport.showAxes = attr(child(view, 'evSettings'), 'axes') !== 'false';
    doc.viewport.showGrid = attr(child(view, 'evSettings'), 'grid') === 'true';
  }
  let serial = 0;
  const nextId = () => 'ggb_' + ++serial;
  function insert(label: string, definition: Record<string, unknown>, helper = false): string {
    if (doc.constructionOrder.length >= 2000) throw new Error('Imported object limit exceeded');
    const e = source.get(label);
    const id = nextId();
    const obj = GeoObjectDefinitionSchema.parse({
      id, name: helper ? ('GgbAux' + serial + (source.has('GgbAux' + serial) ? '_import' : '')) : label, visible: !helper && attr(e && child(e, 'show'), 'object') !== 'false',
      auxiliary: helper || attr(e && child(e, 'auxiliary'), 'val') === 'true',
      locked: helper || attr(e && child(e, 'fixed'), 'val') === 'true',
      style: e && !helper ? style(e, notes, baseFontSize) : { ...DEFAULT_LINE_STYLE, labelVisible: false },
      ...definition,
    });
    doc.objects[id] = obj;
    doc.constructionOrder.push(id);
    if (!helper) { ids.set(label, id); omitted.delete(label); }
    return id;
  }
  const evaluate = () => evaluateDocument({ ...doc });
  const point = (id: string) => { const def = doc.objects[id]; return !!def && isPointKind(def.kind); };
  const linear = (id: string) => ['line_two_points', 'segment_two_points', 'ray_two_points', 'parallel_line', 'perpendicular_line', 'perpendicular_bisector', 'angle_bisector', 'tangent_line'].includes(doc.objects[id]?.kind ?? '');
  const arc = (id: string) => doc.objects[id]?.kind === 'circular_arc';
  const circle = (id: string) => ['circle_center_point', 'circle_center_radius', 'circle_three_points'].includes(doc.objects[id]?.kind ?? '');
  const pair = (kind: string, a: string, b: string) => ({ kind, parents: [a,b], p1: a, p2: b });
  const pointError = (ev: EvaluatedObject | undefined, xy: [number,number]) =>
    ev?.status === 'defined' && 'x' in ev && 'y' in ev && ev.x !== undefined && ev.y !== undefined ? Math.hypot(ev.x - xy[0], ev.y - xy[1]) : Infinity;
  const lineError = (ev: EvaluatedObject | undefined, e: Element) => {
    const c = child(e, 'coords'), a = num(c,'x'), b = num(c,'y'), d = num(c,'z');
    if (!ev || ev.status !== 'defined' || !('p1' in ev) || !ev.p1 || !ev.p2 || !Number.isFinite(d)) return Infinity;
    const norm = Math.hypot(a,b);
    return (Math.abs(a*ev.p1[0]+b*ev.p1[1]+d) + Math.abs(a*ev.p2[0]+b*ev.p2[1]+d)) / norm;
  };
  function branch(label: string, first: Record<string,unknown>, second: Record<string,unknown>, fallback = 0): number {
    const id = insert(label, first);
    const e = source.get(label)!;
    const xy = coords(e);
    const error = (obj: EvaluatedObject | undefined) => attr(e,'type') === 'point' ? xy ? pointError(obj,xy) : Infinity : lineError(obj,e);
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
    if (def?.kind === 'segment_two_points') return insert('', pair('line_two_points',def.p1,def.p2),true);
    return id;
  }
  for (const [label,e] of source) {
    if (produced.has(label) || expressions.has(label)) continue;
    const xy = coords(e);
    if (attr(e,'type') === 'point' && xy) insert(label,{kind:'free_point', parents:[],x:xy[0],y:xy[1]});
    else omitted.set(label,'unsupported independent object');
  }
  for (const c of commands) {
    const name = attr(c,'name') ?? 'unknown';
    const args = indexed(child(c,'input')), out = indexed(child(c,'output'));
    const a = args.map(v => ids.get(v) ?? '');
    const [p = '',q = '',r = ''] = a;
    const outputs = out.filter(l => source.has(l));
    if (!outputs.length) continue;
    const label = outputs[0]!;
    const before = doc.constructionOrder.length;
    try {
      if (name === 'Segment' && a.length === 2 && point(p) && point(q)) insert(label,pair('segment_two_points',p,q));
      else if (name === 'Line' && a.length === 2 && point(p) && point(q)) insert(label,pair('line_two_points',p,q));
      else if (['Line','OrthogonalLine','PerpendicularLine'].includes(name) && a.length === 2 && point(p) && linear(q))
        insert(label,{kind:name === 'Line' ? 'parallel_line':'perpendicular_line',parents:[p,q],pointId:p,lineId:q});
      else if (name === 'Circle' && a.length === 2 && point(p) && point(q))
        insert(label,{kind:'circle_center_point',parents:[p,q],center:p,through:q});
      else if (name === 'Circle' && a.length === 2 && point(p) && Number(args[1]) > 0 && Number.isFinite(Number(args[1])))
        insert(label,{kind:'circle_center_radius',parents:[p],center:p,radius:Number(args[1])});
      else if (name === 'Circle' && a.length === 3 && a.every(point))
        insert(label,{...pair('circle_three_points',p,q),parents:[p,q,r],p3:r});
      else if (name === 'CircleArc' && a.length === 3 && a.every(point))
        insert(label,{kind:'circular_arc',parents:[p,q,r],arcMode:'center_start_end'});
      else if (name === 'CircumcircularArc' && a.length === 3 && a.every(point))
        insert(label,{kind:'circular_arc',parents:[p,q,r],arcMode:'three_points'});
      else if (name === 'CircleSector' && a.length === 3 && a.every(point))
        insert(label,{kind:'circular_sector',parents:[p,q,r],sectorMode:'center_start_end'});
      else if (name === 'CircumcircularSector' && a.length === 3 && a.every(point))
        insert(label,{kind:'circular_sector',parents:[p,q,r],sectorMode:'three_points'});
      else if (name === 'Semicircle' && a.length === 2 && a.every(point))
        insert(label,{kind:'circular_arc',parents:[p,q],arcMode:'semicircle'});
      else if (name === 'Polygon' && a.length >= 3 && a.every(point)) {
        insert(label,{kind:a.length===3?'triangle':'polygon',parents:a,vertices:a});
        for (let i=1;i<out.length && i<=a.length;i++) if (source.has(out[i]!)) insert(out[i]!,pair('segment_two_points',a[i-1]!,a[i%a.length]!));
      }
      else if (name === 'Midpoint' && a.length === 2 && point(p) && point(q)) insert(label,pair('midpoint_two_points',p,q));
      else if (name === 'Midpoint' && a.length === 1 && doc.objects[p]?.kind === 'segment_two_points')
        insert(label,{kind:'midpoint_segment',parents:[p],segmentId:p});
      else if (name === 'LineBisector' && a.length === 1 && doc.objects[p]?.kind === 'segment_two_points')
        insert(label,{kind:'perpendicular_bisector',parents:[p],segmentId:p});
      else if (name === 'LineBisector' && a.length === 2 && point(p) && point(q)) insert(label,pair('perpendicular_bisector',p,q));
      else if (name === 'Point' && a.length === 1 && p) {
        const xy = coords(source.get(label));
        const ev = evaluate().get(p);
        const projection = xy && ev && projectPointOntoObject(...xy,ev);
        if (projection) insert(label,{kind:'point_on_object',parents:[p],targetId:p,paramType:projection.paramType,parameter:projection.parameter,edgeIndex:projection.edgeIndex});
      }
      else if (name === 'Intersect' && (a.length === 2 || (a.length === 3 && /^[12]$/.test(args[2] ?? ''))) && [p,q].every(v=>linear(v)||circle(v)||arc(v))) {
        const base = {kind:'intersection_point',parents:[p,q],obj1:p,obj2:q};
        let previous: number | undefined;
        for (const l of outputs) {
          if (previous === undefined) previous = branch(l,{...base,branchIndex:0},{...base,branchIndex:1},Number(args[2])===2?1:0);
          else insert(l,{...base,branchIndex:1-previous});
        }
      }
      else if (name === 'AngularBisector' && a.length === 3 && a.every(point))
        insert(label,{kind:'angle_bisector',parents:[p,q,r],p1:p,vertex:q,p2:r,variant:'internal'});
      else if (name === 'AngularBisector' && a.length === 2 && linear(p) && linear(q)) {
        const l1=extend(p), l2=extend(q);
        const vertex=insert('',{kind:'intersection_point',parents:[l1,l2],obj1:l1,obj2:l2,branchIndex:0},true);
        const ev=evaluate();
        const v=ev.get(vertex);
        if (!v || v.status !== 'defined' || !('x' in v) || v.x === undefined || v.y === undefined) throw new Error('Parallel or undefined bisector');
        const arms=[l1,l2].map(l=>{
          const line=ev.get(l);
          if (!line || !('p1' in line) || !line.p1 || !line.p2) throw new Error('Undefined bisector arm');
          const t=pointError(v,[...line.p1])>pointError(v,[...line.p2])?0:1;
          return insert('',{kind:'point_on_object',parents:[l],targetId:l,paramType:'line',parameter:t},true);
        });
        const base={kind:'angle_bisector',parents:[arms[0],vertex,arms[1]],p1:arms[0],vertex,p2:arms[1]};
        const selected=branch(label,{...base,variant:'internal'},{...base,variant:'external'});
        if (outputs[1]) insert(outputs[1],{...base,variant:selected?'internal':'external'});
      }
      else if (name === 'Tangent' && a.length === 2 && point(p) && circle(q)) {
        const base={kind:'tangent_line',parents:[p,q],pointId:p,circleId:q};
        const selected=branch(label,{...base,branchIndex:0},{...base,branchIndex:1});
        if (outputs[1]) insert(outputs[1],{...base,branchIndex:1-selected});
      }
      else if (name === 'Angle' && a.length===3 && a.every(point)) {
        const element=source.get(label)!;
        const styleVal = num(child(element, 'angleStyle'), 'val');
        // GeoGebra GeoAngle.AngleStyle: 0 = ANTICLOCKWISE (0..360°), 1 = ISNOTREFLEX (0..180°), 2 = ISREFLEX (180..360°), 3 = UNBOUNDED
        const effectiveStyle = Number.isFinite(styleVal) ? styleVal : 0;
        if (effectiveStyle !== 0 && effectiveStyle !== 1 && effectiveStyle !== 2) throw new Error('Unsupported angle style');
        const metric = effectiveStyle === 1 ? 'angle_three_points' : effectiveStyle === 2 ? 'angle_three_points_reflex' : 'angle_three_points_ccw';
        const emphasizeRightAngle = attr(child(element, 'emphasizeRightAngle'), 'val') !== 'false';
        const arcSizePx = clamp(num(child(element, 'arcSize'), 'val'), 8, 140, 30);
        insert(label, { kind: 'measurement', parents: [p, q, r], metric, displayUnit: 'deg', emphasizeRightAngle, arcSizePx });
      }
    } catch {
      // A failed command must not leave orphaned partial outputs/helpers.
      for (const id of doc.constructionOrder.splice(before)) {
        delete doc.objects[id];
        for (const [key,value] of ids) if (value===id) ids.delete(key);
      }
    }
    for (const l of outputs) if (!ids.has(l)) omitted.set(l,name + ' (unsupported or missing dependency)');
  }
  for (const label of source.keys()) if (!ids.has(label) && !omitted.has(label)) omitted.set(label,'unsupported expression or object');
  if (!ids.size) throw new Error('No supported geometry objects found');
  // Explicitly disclose any mismatch; never freeze a dependent point at its saved position.
  const finalEval=evaluate();
  for (const [label,id] of ids) {
    const e=source.get(label)!;
    const xy=attr(e,'type')==='point'?coords(e):undefined;
    if (xy && pointError(finalEval.get(id),xy)>1e-5*Math.max(1,Math.hypot(...xy))) notes.add(label+': saved coordinate differs from reconstructed geometry');
    if (attr(e,'type')==='angle') {
      const saved=num(child(e,'value'),'val'), ev=finalEval.get(id);
      const styleVal = num(child(e, 'angleStyle'), 'val');
      const effectiveStyle = Number.isFinite(styleVal) ? styleVal : 0;
      const expected = Number.isFinite(saved)
        ? effectiveStyle === 1
          ? Math.min(saved, 2 * Math.PI - saved)
          : effectiveStyle === 2
            ? Math.max(saved, 2 * Math.PI - saved)
            : saved
        : NaN;
      if (Number.isFinite(expected) && (ev?.kind!=='measurement' || ev.value===undefined || Math.abs(ev.value-expected)>1e-5))
        notes.add(label+': saved angle differs from reconstructed geometry');
    }
    if (['line','segment'].includes(attr(e,'type') ?? '') && lineError(finalEval.get(id),e)>1e-5) notes.add(label+': saved line differs from reconstructed geometry');

  }
  const checked=parseAndValidateProjectFile(JSON.stringify(doc));
  if (!checked.ok) throw new Error(checked.message);
  return {document:checked.project.document, imported:ids.size,total:source.size,omitted:[...omitted].map(([l,r])=>l+': '+r),notes:[...notes]};
}
