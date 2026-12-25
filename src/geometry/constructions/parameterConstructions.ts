import {
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_POLYGON_STYLE,
  DEFAULT_SEGMENT_STYLE,
  MAX_NUMERIC_RADIUS,
  MAX_REGULAR_SIDES,
  MIN_REGULAR_SIDES,
  generateNextNamedSeries,
  generateObjectId,
  isEffectiveLinear,
  isEffectivePolygon,
  resolveEffectiveShapeKind,
  type GeoObjectDefinition,
  type GeometryDocument,
  type ObjectId,
  type RegularPolygonOrientation,
} from '../model/document';
import { evaluateDocument } from '../evaluation/evaluator';
import {
  extractReferencedSymbols,
  parseExpression,
} from '../../mathematics/expressionEngine';

export interface ParameterBuildSuccess {
  ok: true;
  items: GeoObjectDefinition[];
  selectId: ObjectId;
  description: string;
}

export interface ParameterBuildError {
  ok: false;
  error: string;
}

export type ParameterBuildResult = ParameterBuildSuccess | ParameterBuildError;

export function isSegmentLikeObject(
  doc: GeometryDocument,
  obj: GeoObjectDefinition | undefined
): boolean {
  if (!obj) return false;
  return resolveEffectiveShapeKind(doc, obj) === 'segment';
}

export function isAngleMeasurementObject(obj: GeoObjectDefinition | undefined): boolean {
  if (!obj || obj.kind !== 'measurement') return false;
  return (
    obj.metric === 'angle_three_points' ||
    obj.metric === 'angle_three_points_ccw' ||
    obj.metric === 'angle_three_points_cw' ||
    obj.metric === 'angle_three_points_reflex' ||
    obj.metric === 'angle_lines'
  );
}

export function isNumericSourceObject(obj: GeoObjectDefinition | undefined): boolean {
  if (!obj) return false;
  return (
    obj.kind === 'numeric_slider' ||
    obj.kind === 'numeric_expression' ||
    obj.kind === 'measurement' ||
    obj.kind === 'numerical_analysis'
  );
}

/**
 * Resolves identifiers inside a radius/length expression, supporting:
 * - numeric sliders, numeric expressions, measurements
 * - segment objects (including transformed segments), auto-creating hidden `segment_length` helpers
 */
export function resolveRadiusExpression(
  rawExpr: string,
  doc: GeometryDocument,
  locale: 'th' | 'en' = 'en'
):
  | {
      ok: true;
      expr: string;
      parentIds: ObjectId[];
      helperItems: GeoObjectDefinition[];
      evaluatedValue: number;
      isDynamic: boolean;
    }
  | ParameterBuildError {
  const trimmed = rawExpr.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: locale === 'th' ? 'กรุณาระบุรัศมีหรือนิพจน์' : 'Please enter a radius value or expression',
    };
  }
  const parsed = parseExpression(trimmed);
  if (!parsed.ok) {
    return {
      ok: false,
      error: locale === 'th' ? `นิพจน์ไม่ถูกต้อง: ${parsed.message}` : `Invalid expression: ${parsed.message}`,
    };
  }

  const idents = extractReferencedSymbols(parsed.ast);
  const byName = new Map<string, GeoObjectDefinition>();
  for (const obj of Object.values(doc.objects)) {
    byName.set(obj.name, obj);
  }

  const existingNames = new Set(Object.values(doc.objects).map((o) => o.name));
  const parentIds: ObjectId[] = [];
  const helperItems: GeoObjectDefinition[] = [];
  const segHelperNameBySegName = new Map<string, string>();

  for (const ident of idents) {
    const target = byName.get(ident);
    if (!target) {
      return {
        ok: false,
        error:
          locale === 'th'
            ? `ไม่พบตัวแปรหรือวัตถุ "${ident}"`
            : `Unknown variable or object "${ident}"`,
      };
    }
    if (isNumericSourceObject(target)) {
      parentIds.push(target.id);
    } else if (isSegmentLikeObject(doc, target)) {
      let helperName = segHelperNameBySegName.get(ident);
      if (!helperName) {
        helperName = generateNextNamedSeries('len_', existingNames);
        existingNames.add(helperName);
        const helperId = generateObjectId('msr');
        helperItems.push({
          id: helperId,
          name: helperName,
          kind: 'measurement',
          parents: [target.id],
          metric: 'segment_length',
          visible: false,
          auxiliary: true,
          locked: true,
          style: { ...DEFAULT_POINT_STYLE, labelVisible: false },
        });
        parentIds.push(helperId);
        segHelperNameBySegName.set(ident, helperName);
      }
    } else {
      return {
        ok: false,
        error:
          locale === 'th'
            ? `"${ident}" ไม่ใช่ค่าตัวเลขหรือส่วนของเส้นตรง`
            : `"${ident}" is not a numeric value or segment`,
      };
    }
  }

  // Rewrite segment identifiers to their hidden measurement helper names (word-boundary safe)
  let finalExpr = trimmed;
  for (const [segName, helperName] of segHelperNameBySegName) {
    const escaped = segName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    finalExpr = finalExpr.replace(
      new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'gu'),
      helperName
    );
  }

  // Evaluate against a temporary document containing any new helpers to verify positivity & finiteness
  const tempDoc: GeometryDocument =
    helperItems.length > 0
      ? {
          ...doc,
          objects: {
            ...doc.objects,
            ...Object.fromEntries(helperItems.map((h) => [h.id, h])),
          },
          constructionOrder: [...doc.constructionOrder, ...helperItems.map((h) => h.id)],
        }
      : doc;

  const evalMap = evaluateDocument(tempDoc);
  const vars: Record<string, number> = {};
  for (const [id, ev] of evalMap) {
    const def = tempDoc.objects[id];
    if (def && ev.status === 'defined' && 'value' in ev && typeof ev.value === 'number' && Number.isFinite(ev.value)) {
      vars[def.name] = ev.value;
      vars[def.id] = ev.value;
    }
  }

  const probeId = '__radius_probe__';
  const probeDoc: GeometryDocument = {
    ...tempDoc,
    objects: {
      ...tempDoc.objects,
      [probeId]: {
        id: probeId,
        name: probeId,
        kind: 'numeric_expression',
        parents: Array.from(new Set(parentIds)),
        expression: finalExpr,
        visible: false,
        auxiliary: true,
        locked: true,
        style: { ...DEFAULT_POINT_STYLE, labelVisible: false },
      },
    },
    constructionOrder: [...tempDoc.constructionOrder, probeId],
  };
  const probeEv = evaluateDocument(probeDoc).get(probeId);
  const val =
    probeEv?.kind === 'numeric_expression' && probeEv.status === 'defined'
      ? probeEv.value
      : undefined;

  if (val === undefined || !Number.isFinite(val)) {
    return {
      ok: false,
      error:
        locale === 'th'
          ? 'นิพจน์รัศมีไม่นิยามหรือไม่มีค่าจำนวนจริง'
          : 'Radius expression evaluates to an undefined or non-finite value',
    };
  }
  if (val <= 0 || val > MAX_NUMERIC_RADIUS) {
    return {
      ok: false,
      error:
        locale === 'th'
          ? `รัศมีต้องมีค่ามากกว่า 0 และไม่เกิน ${MAX_NUMERIC_RADIUS}`
          : `Radius must be positive and at most ${MAX_NUMERIC_RADIUS}`,
    };
  }

  return {
    ok: true,
    expr: finalExpr,
    parentIds: Array.from(new Set(parentIds)),
    helperItems,
    evaluatedValue: val,
    isDynamic: parentIds.length > 0,
  };
}

/**
 * Builds a dynamic circle with center + radius expression (constant, slider, variable, segment, or expression).
 */
export function buildDynamicCircleFromExpression(params: {
  centerId: ObjectId;
  rawExpr: string;
  doc: GeometryDocument;
  locale: 'th' | 'en';
  assignedName?: string;
  stagedPoints?: GeoObjectDefinition[];
}): ParameterBuildResult {
  const { centerId, rawExpr, doc, locale, assignedName, stagedPoints = [] } = params;
  const resolved = resolveRadiusExpression(rawExpr, doc, locale);
  if (!resolved.ok) return resolved;

  const existingNames = new Set([
    ...Object.values(doc.objects).map((o) => o.name),
    ...stagedPoints.map((p) => p.name),
    ...resolved.helperItems.map((h) => h.name),
  ]);
  const name = assignedName ?? generateNextNamedSeries('c', existingNames);
  const circleObj: GeoObjectDefinition = {
    id: generateObjectId('cir'),
    name,
    kind: 'circle_center_radius',
    parents: Array.from(new Set([centerId, ...resolved.parentIds])),
    center: centerId,
    radius: resolved.evaluatedValue,
    ...(resolved.isDynamic ? { radiusExpr: resolved.expr } : {}),
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_CIRCLE_STYLE },
  };

  return {
    ok: true,
    items: [...stagedPoints, ...resolved.helperItems, circleObj],
    selectId: circleObj.id,
    description: `Circle ${name}`,
  };
}

/**
 * Builds a dynamic circle whose radius equals a Segment or Polygon Edge length.
 */
export function buildDynamicCircleFromLinearOrEdge(params: {
  centerId: ObjectId;
  sourceId: ObjectId;
  edgeIndex?: number;
  doc: GeometryDocument;
  locale: 'th' | 'en';
  assignedName?: string;
  stagedPoints?: GeoObjectDefinition[];
}): ParameterBuildResult {
  const { centerId, sourceId, edgeIndex, doc, locale, assignedName, stagedPoints = [] } = params;
  const srcObj = doc.objects[sourceId];
  const validLinear = isEffectiveLinear(doc, srcObj);
  const validPolyEdge = edgeIndex !== undefined && isEffectivePolygon(doc, srcObj);
  if (!srcObj || (!validLinear && !validPolyEdge)) {
    return {
      ok: false,
      error:
        locale === 'th'
          ? 'กรุณาเลือกส่วนของเส้นตรงหรือด้านของรูปหลายเหลี่ยม'
          : 'Please select a segment or polygon edge',
    };
  }

  const existingNames = new Set([
    ...Object.values(doc.objects).map((o) => o.name),
    ...stagedPoints.map((p) => p.name),
  ]);
  const lenName = generateNextNamedSeries('len_', existingNames);
  existingNames.add(lenName);
  const lenId = generateObjectId('msr');
  const lenHelper: GeoObjectDefinition = {
    id: lenId,
    name: lenName,
    kind: 'measurement',
    parents: [sourceId],
    metric: 'segment_length',
    ...(edgeIndex !== undefined ? { edgeIndex } : {}),
    visible: false,
    auxiliary: true,
    locked: true,
    style: { ...DEFAULT_POINT_STYLE, labelVisible: false },
  };

  const name = assignedName ?? generateNextNamedSeries('c', existingNames);
  const circleObj: GeoObjectDefinition = {
    id: generateObjectId('cir'),
    name,
    kind: 'circle_center_radius',
    parents: Array.from(new Set([centerId, lenId])),
    center: centerId,
    radius: 1,
    radiusExpr: lenName,
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_CIRCLE_STYLE },
  };

  return {
    ok: true,
    items: [...stagedPoints, lenHelper, circleObj],
    selectId: circleObj.id,
    description: `Circle ${name} (r = ${srcObj.name})`,
  };
}

/**
 * Normalizes and validates an angle expression in radians without double-converting angle measurements.
 * Bare numeric literals (e.g. "45") append "°" when unitMode === 'deg'.
 * Existing angle measurements (e.g. "ang1", "ang1/2", "2*ang1") and expressions containing "°" or "pi"
 * are preserved as-is so radians stay radians.
 */
export function resolveAngleExpression(params: {
  rawExpr: string;
  unitMode: 'deg' | 'rad';
  direction: 'ccw' | 'cw';
  doc: GeometryDocument;
  locale: 'th' | 'en';
}):
  | { ok: true; expr: string; parentIds: ObjectId[] }
  | ParameterBuildError {
  const { rawExpr, unitMode, direction, doc, locale } = params;
  const trimmed = rawExpr.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: locale === 'th' ? 'กรุณาระบุขนาดมุมหรือนิพจน์' : 'Please enter an angle value or expression',
    };
  }

  // Only append ° to bare numeric literals in degree mode (never double-convert ang1, pi/3, or 45°)
  const isBareNumber = /^[+-]?\d+(?:\.\d+)?$/.test(trimmed);
  let normalized = isBareNumber && unitMode === 'deg' ? `${trimmed}°` : trimmed;
  if (direction === 'cw') {
    normalized = `-(${normalized})`;
  }

  const parsed = parseExpression(normalized);
  if (!parsed.ok) {
    return {
      ok: false,
      error: locale === 'th' ? `นิพจน์มุมไม่ถูกต้อง: ${parsed.message}` : `Invalid angle expression: ${parsed.message}`,
    };
  }

  const byName = new Map<string, GeoObjectDefinition>();
  for (const obj of Object.values(doc.objects)) {
    byName.set(obj.name, obj);
  }
  const parentIds: ObjectId[] = [];
  for (const ident of extractReferencedSymbols(parsed.ast)) {
    const target = byName.get(ident);
    if (!target || !isNumericSourceObject(target)) {
      return {
        ok: false,
        error:
          locale === 'th'
            ? `ไม่พบตัวแปรหรือมุม "${ident}"`
            : `Unknown angle or numeric variable "${ident}"`,
      };
    }
    parentIds.push(target.id);
  }

  return {
    ok: true,
    expr: normalized,
    parentIds: Array.from(new Set(parentIds)),
  };
}

/**
 * Builds an Angle with Given Size: rotated arm point A' + dynamic angle measurement marker [A, B, A'].
 */
export function buildAngleGivenSizeObjects(params: {
  armId: ObjectId;
  vertexId: ObjectId;
  rawExpr: string;
  unitMode: 'deg' | 'rad';
  direction: 'ccw' | 'cw';
  doc: GeometryDocument;
  locale: 'th' | 'en';
  assignedName?: string;
  stagedPoints?: GeoObjectDefinition[];
}): ParameterBuildResult {
  const {
    armId,
    vertexId,
    rawExpr,
    unitMode,
    direction,
    doc,
    locale,
    assignedName,
    stagedPoints = [],
  } = params;
  const resolved = resolveAngleExpression({ rawExpr, unitMode, direction, doc, locale });
  if (!resolved.ok) return resolved;

  const existingNames = new Set([
    ...Object.values(doc.objects).map((o) => o.name),
    ...stagedPoints.map((p) => p.name),
  ]);
  const armObj =
    doc.objects[armId] ?? stagedPoints.find((p) => p.id === armId);
  const rotPtName = generateNextNamedSeries(
    armObj ? `${armObj.name}'` : "A'",
    existingNames
  );
  existingNames.add(rotPtName);

  const rotPtId = generateObjectId('tr');
  const rotPt: GeoObjectDefinition = {
    id: rotPtId,
    name: rotPtName,
    kind: 'transformed_object',
    parents: Array.from(new Set([armId, vertexId, ...resolved.parentIds])),
    sourceId: armId,
    op: 'rotate',
    centerId: vertexId,
    angleExpr: resolved.expr,
    visible: true,
    auxiliary: false,
    locked: true,
    style: { ...DEFAULT_POINT_STYLE, strokeColor: '#0284c7', fillColor: '#0284c7' },
  };

  const angName = assignedName ?? generateNextNamedSeries('ang', existingNames);
  const angId = generateObjectId('msr');
  const angObj: GeoObjectDefinition = {
    id: angId,
    name: angName,
    kind: 'measurement',
    parents: [armId, vertexId, rotPtId],
    metric: direction === 'ccw' ? 'angle_three_points_ccw' : 'angle_three_points_cw',
    displayUnit: 'deg',
    emphasizeRightAngle: true,
    angleMarkerMode: 'auto',
    visible: true,
    auxiliary: false,
    locked: true,
    style: { ...DEFAULT_POINT_STYLE, strokeColor: '#d97706', fillColor: '#d97706', fillOpacity: 0.16 },
  };

  return {
    ok: true,
    items: [...stagedPoints, rotPt, angObj],
    selectId: angId,
    description: `Angle ${angName} (${rawExpr.trim()})`,
  };
}

/**
 * Builds a dynamic Rotate transformation object.
 */
export function buildRotateObject(params: {
  targetId: ObjectId;
  centerId: ObjectId;
  rawExpr: string;
  unitMode: 'deg' | 'rad';
  direction: 'ccw' | 'cw';
  doc: GeometryDocument;
  locale: 'th' | 'en';
}): ParameterBuildResult {
  const { targetId, centerId, rawExpr, unitMode, direction, doc, locale } = params;
  const targetObj = doc.objects[targetId];
  if (!targetObj) {
    return { ok: false, error: locale === 'th' ? 'ไม่พบวัตถุต้นทาง' : 'Source object not found' };
  }
  const resolved = resolveAngleExpression({ rawExpr, unitMode, direction, doc, locale });
  if (!resolved.ok) return resolved;

  const existingNames = new Set(Object.values(doc.objects).map((o) => o.name));
  const name = generateNextNamedSeries(`${targetObj.name}_rot`, existingNames);
  const obj: GeoObjectDefinition = {
    id: generateObjectId('tr'),
    name,
    kind: 'transformed_object',
    parents: Array.from(new Set([targetId, centerId, ...resolved.parentIds])),
    sourceId: targetId,
    op: 'rotate',
    centerId,
    angleExpr: resolved.expr,
    visible: true,
    auxiliary: false,
    locked: true,
    style: { ...targetObj.style, strokeColor: '#d97706', fillColor: '#d97706' },
  };
  return {
    ok: true,
    items: [obj],
    selectId: obj.id,
    description: `Rotate ${targetObj.name}`,
  };
}

/**
 * Builds a dynamic Dilate transformation object.
 */
export function buildDilateObject(params: {
  targetId: ObjectId;
  centerId: ObjectId;
  rawExpr: string;
  doc: GeometryDocument;
  locale: 'th' | 'en';
}): ParameterBuildResult {
  const { targetId, centerId, rawExpr, doc, locale } = params;
  const targetObj = doc.objects[targetId];
  if (!targetObj) {
    return { ok: false, error: locale === 'th' ? 'ไม่พบวัตถุต้นทาง' : 'Source object not found' };
  }
  const trimmed = rawExpr.trim();
  if (!trimmed) {
    return { ok: false, error: locale === 'th' ? 'กรุณาระบุอัตราส่วนขยาย' : 'Please enter a scale factor' };
  }
  const parsed = parseExpression(trimmed);
  if (!parsed.ok) {
    return {
      ok: false,
      error: locale === 'th' ? `นิพจน์ไม่ถูกต้อง: ${parsed.message}` : `Invalid expression: ${parsed.message}`,
    };
  }
  const byName = new Map<string, GeoObjectDefinition>();
  for (const obj of Object.values(doc.objects)) byName.set(obj.name, obj);
  const extraParents: ObjectId[] = [];
  for (const ident of extractReferencedSymbols(parsed.ast)) {
    const ref = byName.get(ident);
    if (!ref || !isNumericSourceObject(ref)) {
      return {
        ok: false,
        error:
          locale === 'th'
            ? `ไม่พบตัวแปรตัวเลข "${ident}"`
            : `Unknown numeric variable "${ident}"`,
      };
    }
    extraParents.push(ref.id);
  }

  const existingNames = new Set(Object.values(doc.objects).map((o) => o.name));
  const name = generateNextNamedSeries(`${targetObj.name}_dil`, existingNames);
  const obj: GeoObjectDefinition = {
    id: generateObjectId('tr'),
    name,
    kind: 'transformed_object',
    parents: Array.from(new Set([targetId, centerId, ...extraParents])),
    sourceId: targetId,
    op: 'dilate',
    centerId,
    factorExpr: trimmed,
    visible: true,
    auxiliary: false,
    locked: true,
    style: { ...targetObj.style, strokeColor: '#0284c7', fillColor: '#0284c7' },
  };
  return {
    ok: true,
    items: [obj],
    selectId: obj.id,
    description: `Dilate ${targetObj.name}`,
  };
}

/**
 * Builds a Regular Polygon with generated dynamic `polygon_vertex` points.
 */
export function buildRegularPolygonObjects(params: {
  p1Id: ObjectId;
  p2Id: ObjectId;
  sides: number;
  orientation: RegularPolygonOrientation;
  doc: GeometryDocument;
  locale: 'th' | 'en';
  stagedPoints?: GeoObjectDefinition[];
}): ParameterBuildResult {
  const { p1Id, p2Id, sides, orientation, doc, locale, stagedPoints = [] } = params;
  const n = Math.round(sides);
  if (!Number.isInteger(n) || n < MIN_REGULAR_SIDES || n > MAX_REGULAR_SIDES) {
    return {
      ok: false,
      error:
        locale === 'th'
          ? `จำนวนด้านต้องเป็นจำนวนเต็มระหว่าง ${MIN_REGULAR_SIDES} ถึง ${MAX_REGULAR_SIDES}`
          : `Sides must be an integer between ${MIN_REGULAR_SIDES} and ${MAX_REGULAR_SIDES}`,
    };
  }
  const existingNames = new Set([
    ...Object.values(doc.objects).map((o) => o.name),
    ...stagedPoints.map((p) => p.name),
  ]);
  const polyId = generateObjectId('reg');
  const polyName = generateNextNamedSeries(`reg${n}_`, existingNames);
  existingNames.add(polyName);
  const polyObj: GeoObjectDefinition = {
    id: polyId,
    name: polyName,
    kind: 'regular_polygon',
    parents: [p1Id, p2Id],
    p1: p1Id,
    p2: p2Id,
    sides: n,
    orientation,
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_POLYGON_STYLE },
  };

  const vertexObjs: GeoObjectDefinition[] = [];
  for (let i = 2; i < n; i++) {
    const vName = generateNextNamedSeries('V', existingNames);
    existingNames.add(vName);
    vertexObjs.push({
      id: generateObjectId('pv'),
      name: vName,
      kind: 'polygon_vertex',
      parents: [polyId],
      polygonId: polyId,
      vertexIndex: i,
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_POINT_STYLE },
    });
  }

  return {
    ok: true,
    items: [...stagedPoints, polyObj, ...vertexObjs],
    selectId: polyId,
    description: `Regular ${n}-gon ${polyName}`,
  };
}

/**
 * Builds a Segment with Given Length:
 * - hidden dynamic circle_center_radius (center = startId, radiusExpr = resolved length)
 * - dependent endpoint point_on_object constrained to the circle (rotatable while preserving exact length!)
 * - segment_two_points connecting startId -> endpoint
 */
export function buildSegmentGivenLengthObjects(params: {
  startId: ObjectId;
  rawExpr: string;
  doc: GeometryDocument;
  locale: 'th' | 'en';
  assignedName?: string;
  stagedPoints?: GeoObjectDefinition[];
}): ParameterBuildResult {
  const { startId, rawExpr, doc, locale, assignedName, stagedPoints = [] } = params;
  const resolved = resolveRadiusExpression(rawExpr, doc, locale);
  if (!resolved.ok) return resolved;

  const existingNames = new Set([
    ...Object.values(doc.objects).map((o) => o.name),
    ...stagedPoints.map((p) => p.name),
    ...resolved.helperItems.map((h) => h.name),
  ]);

  const helperCircleId = generateObjectId('cir');
  const helperCircleName = generateNextNamedSeries('segLenC_', existingNames);
  existingNames.add(helperCircleName);
  const helperCircle: GeoObjectDefinition = {
    id: helperCircleId,
    name: helperCircleName,
    kind: 'circle_center_radius',
    parents: Array.from(new Set([startId, ...resolved.parentIds])),
    center: startId,
    radius: resolved.evaluatedValue,
    ...(resolved.isDynamic ? { radiusExpr: resolved.expr } : {}),
    visible: false,
    auxiliary: true,
    locked: true,
    style: { ...DEFAULT_CIRCLE_STYLE, labelVisible: false },
  };

  const endId = generateObjectId('pt');
  const endName = generateNextNamedSeries('B', existingNames);
  existingNames.add(endName);
  const endPt: GeoObjectDefinition = {
    id: endId,
    name: endName,
    kind: 'point_on_object',
    parents: [helperCircleId],
    targetId: helperCircleId,
    paramType: 'circle',
    parameter: 0,
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_POINT_STYLE },
  };

  const segName = assignedName ?? generateNextNamedSeries('s', existingNames);
  const segId = generateObjectId('seg');
  const segObj: GeoObjectDefinition = {
    id: segId,
    name: segName,
    kind: 'segment_two_points',
    parents: [startId, endId],
    p1: startId,
    p2: endId,
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_SEGMENT_STYLE },
  };

  return {
    ok: true,
    items: [...stagedPoints, ...resolved.helperItems, helperCircle, endPt, segObj],
    selectId: segId,
    description: `Segment ${segName} (length ${rawExpr.trim()})`,
  };
}

/**
 * Builds dynamic Interior Angles for any Polygon (including concave polygons with >180° reflex interior vertices).
 */
export function buildPolygonInteriorAngles(params: {
  polygonId: ObjectId;
  doc: GeometryDocument;
  locale: 'th' | 'en';
}): ParameterBuildResult {
  const { polygonId, doc, locale } = params;
  const polyObj = doc.objects[polygonId];
  if (!polyObj || !isEffectivePolygon(doc, polyObj)) {
    return {
      ok: false,
      error: locale === 'th' ? 'กรุณาเลือกรูปหลายเหลี่ยม' : 'Please select a polygon',
    };
  }

  const evals = evaluateDocument(doc);
  const evPoly = evals.get(polygonId);
  if (!evPoly || evPoly.status !== 'defined' || !('vertices' in evPoly) || !evPoly.vertices || evPoly.vertices.length < 3) {
    return {
      ok: false,
      error: locale === 'th' ? 'รูปหลายเหลี่ยมไม่นิยาม' : 'Polygon is undefined',
    };
  }

  const existingNames = new Set(Object.values(doc.objects).map((o) => o.name));
  const helperItems: GeoObjectDefinition[] = [];
  let vertIds: ObjectId[] = [];

  if (polyObj.kind === 'triangle' || polyObj.kind === 'polygon') {
    vertIds = [...polyObj.vertices];
  } else {
    // regular_polygon or transformed_object polygon -> resolve or create polygon_vertex helpers
    const n = evPoly.vertices.length;
    for (let k = 0; k < n; k++) {
      const existingVert = Object.values(doc.objects).find(
        (o) => o.kind === 'polygon_vertex' && o.polygonId === polygonId && o.vertexIndex === k
      );
      if (existingVert) {
        vertIds.push(existingVert.id);
      } else if (polyObj.kind === 'regular_polygon' && k === 0) {
        vertIds.push(polyObj.p1);
      } else if (polyObj.kind === 'regular_polygon' && k === 1) {
        vertIds.push(polyObj.p2);
      } else {
        const vId = generateObjectId('pv');
        const vName = generateNextNamedSeries('pv_', existingNames);
        existingNames.add(vName);
        helperItems.push({
          id: vId,
          name: vName,
          kind: 'polygon_vertex',
          parents: [polygonId],
          polygonId,
          vertexIndex: k,
          visible: false,
          auxiliary: true,
          locked: true,
          style: { ...DEFAULT_POINT_STYLE, labelVisible: false },
        });
        vertIds.push(vId);
      }
    }
  }

  // Signed shoelace area determines CCW vs CW winding so interior angles at concave vertices exceed 180° properly
  const verts = evPoly.vertices;
  let signedArea2 = 0;
  for (let i = 0; i < verts.length; i++) {
    const [x1, y1] = verts[i]!;
    const [x2, y2] = verts[(i + 1) % verts.length]!;
    signedArea2 += x1 * y2 - x2 * y1;
  }
  const isCcw = signedArea2 >= 0;

  const n = vertIds.length;
  const angleObjs: GeoObjectDefinition[] = [];
  for (let i = 0; i < n; i++) {
    const prev = vertIds[(i - 1 + n) % n]!;
    const curr = vertIds[i]!;
    const next = vertIds[(i + 1) % n]!;
    const angName = generateNextNamedSeries('ang', existingNames);
    existingNames.add(angName);
    angleObjs.push({
      id: generateObjectId('msr'),
      name: angName,
      kind: 'measurement',
      parents: isCcw ? [next, curr, prev] : [prev, curr, next],
      metric: 'angle_three_points_ccw',
      displayUnit: 'deg',
      emphasizeRightAngle: true,
      angleMarkerMode: 'auto',
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_POINT_STYLE, strokeColor: '#d97706', fillColor: '#d97706', fillOpacity: 0.16 },
    });
  }

  return {
    ok: true,
    items: [...helperItems, ...angleObjs],
    selectId: angleObjs[0]!.id,
    description: `Interior angles of ${polyObj.name}`,
  };
}
