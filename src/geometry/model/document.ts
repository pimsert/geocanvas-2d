import { z } from 'zod';

export type ObjectId = string;
export type BoundingBox = [number, number, number, number]; // [xmin, ymax, xmax, ymin]

export const DEFAULT_BOUNDING_BOX: BoundingBox = [-10, 7, 10, -7];
export const MAX_TEXT_LENGTH = 500;
export const MIN_REGULAR_SIDES = 3;
export const MAX_REGULAR_SIDES = 24;
export const MAX_NUMERIC_RADIUS = 1e6;

export const GeoStyleSchema = z.object({
  strokeColor: z.string().min(1),
  strokeWidth: z.number().finite().min(0).max(12),
  dash: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  fillColor: z.string().min(1),
  fillOpacity: z.number().finite().min(0).max(1),
  pointSize: z.number().finite().min(2).max(12),
  labelVisible: z.boolean(),
  labelOffsetX: z.number().finite().min(-100).max(100),
  labelOffsetY: z.number().finite().min(-100).max(100),
  fontSize: z.number().finite().min(10).max(28),
});

export type GeoStyle = z.infer<typeof GeoStyleSchema>;
export type PointStyle = GeoStyle;

const BaseObjectFields = {
  id: z.string().min(1),
  name: z.string().min(1).max(48),
  parents: z.array(z.string().min(1)),
  visible: z.boolean(),
  auxiliary: z.boolean(),
  locked: z.boolean(),
  style: GeoStyleSchema,
};

export const FreePointObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('free_point'),
  parents: z.array(z.string()).max(0),
  x: z.number().finite(),
  y: z.number().finite(),
});

export const ConstrainedParamTypeSchema = z.enum([
  'line',
  'segment',
  'ray',
  'circle',
  'polygon_boundary',
]);

export type ConstrainedParamType = z.infer<typeof ConstrainedParamTypeSchema>;

export const PointOnObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('point_on_object'),
  parents: z.tuple([z.string().min(1)]),
  targetId: z.string().min(1),
  paramType: ConstrainedParamTypeSchema,
  parameter: z.number().finite(),
  edgeIndex: z.number().int().min(0).optional(),
});

export const LineTwoPointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('line_two_points'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  p2: z.string().min(1),
});

export const SegmentTwoPointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('segment_two_points'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  p2: z.string().min(1),
});

export const RayTwoPointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('ray_two_points'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  origin: z.string().min(1),
  through: z.string().min(1),
});

export const VectorTwoPointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('vector_two_points'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  from: z.string().min(1),
  to: z.string().min(1),
});

export const CircleCenterPointSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('circle_center_point'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  center: z.string().min(1),
  through: z.string().min(1),
});

export const CircleCenterRadiusSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('circle_center_radius'),
  parents: z.tuple([z.string().min(1)]),
  center: z.string().min(1),
  radius: z.number().finite().positive().max(MAX_NUMERIC_RADIUS),
});

export const CircleThreePointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('circle_three_points'),
  parents: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  p2: z.string().min(1),
  p3: z.string().min(1),
});

export const TriangleObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('triangle'),
  parents: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  vertices: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
});

export const PolygonObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('polygon'),
  parents: z.array(z.string().min(1)).min(3),
  vertices: z.array(z.string().min(1)).min(3),
});

export const RegularPolygonOrientationSchema = z.enum(['ccw', 'cw']);
export type RegularPolygonOrientation = z.infer<typeof RegularPolygonOrientationSchema>;

export const RegularPolygonObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('regular_polygon'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  p2: z.string().min(1),
  sides: z.number().int().min(MIN_REGULAR_SIDES).max(MAX_REGULAR_SIDES),
  orientation: RegularPolygonOrientationSchema,
});

export const TextAnnotationSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('text_annotation'),
  parents: z.array(z.string().min(1)).max(1),
  text: z.string().min(1).max(MAX_TEXT_LENGTH),
  x: z.number().finite(),
  y: z.number().finite(),
  anchorId: z.string().min(1).optional(),
  offsetX: z.number().finite().min(-100).max(100),
  offsetY: z.number().finite().min(-100).max(100),
});

export const GeoObjectDefinitionSchema = z.discriminatedUnion('kind', [
  FreePointObjectSchema,
  PointOnObjectSchema,
  LineTwoPointsSchema,
  SegmentTwoPointsSchema,
  RayTwoPointsSchema,
  VectorTwoPointsSchema,
  CircleCenterPointSchema,
  CircleCenterRadiusSchema,
  CircleThreePointsSchema,
  TriangleObjectSchema,
  PolygonObjectSchema,
  RegularPolygonObjectSchema,
  TextAnnotationSchema,
]);

export type FreePointObject = z.infer<typeof FreePointObjectSchema>;
export type PointOnObject = z.infer<typeof PointOnObjectSchema>;
export type LineTwoPointsObject = z.infer<typeof LineTwoPointsSchema>;
export type SegmentTwoPointsObject = z.infer<typeof SegmentTwoPointsSchema>;
export type RayTwoPointsObject = z.infer<typeof RayTwoPointsSchema>;
export type VectorTwoPointsObject = z.infer<typeof VectorTwoPointsSchema>;
export type CircleCenterPointObject = z.infer<typeof CircleCenterPointSchema>;
export type CircleCenterRadiusObject = z.infer<typeof CircleCenterRadiusSchema>;
export type CircleThreePointsObject = z.infer<typeof CircleThreePointsSchema>;
export type TriangleObject = z.infer<typeof TriangleObjectSchema>;
export type PolygonObject = z.infer<typeof PolygonObjectSchema>;
export type RegularPolygonObject = z.infer<typeof RegularPolygonObjectSchema>;
export type TextAnnotationObject = z.infer<typeof TextAnnotationSchema>;

export type GeoObjectDefinition = z.infer<typeof GeoObjectDefinitionSchema>;
export type GeoObjectKind = GeoObjectDefinition['kind'];

export const ViewportSettingsSchema = z.object({
  boundingBox: z.tuple([z.number().finite(), z.number().finite(), z.number().finite(), z.number().finite()]),
  showAxes: z.boolean(),
  showGrid: z.boolean(),
  snapToGrid: z.boolean(),
  gridStep: z.number().finite().positive(),
});

export type ViewportSettings = z.infer<typeof ViewportSettingsSchema>;

export const GeometryDocumentV2Schema = z.object({
  schemaVersion: z.literal(2),
  id: z.string().min(1),
  metadata: z.object({
    title: z.string(),
    locale: z.enum(['th', 'en']),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  viewport: ViewportSettingsSchema,
  objects: z.record(z.string(), GeoObjectDefinitionSchema),
  constructionOrder: z.array(z.string()),
});

export type GeometryDocument = z.infer<typeof GeometryDocumentV2Schema>;

// Phase 1 v1 schema for deterministic migration
const LegacyPointStyleV1Schema = z.object({
  strokeColor: z.string(),
  strokeWidth: z.number(),
  fillColor: z.string(),
  pointSize: z.number(),
  labelVisible: z.boolean(),
});

const LegacyFreePointV1Schema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(48),
  kind: z.literal('free_point'),
  parents: z.array(z.string()).max(0),
  x: z.number().finite(),
  y: z.number().finite(),
  visible: z.boolean(),
  auxiliary: z.boolean(),
  locked: z.boolean(),
  style: LegacyPointStyleV1Schema,
});

const GeometryDocumentV1Schema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  metadata: z.object({
    title: z.string(),
    locale: z.enum(['th', 'en']),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  viewport: ViewportSettingsSchema,
  objects: z.record(z.string(), LegacyFreePointV1Schema),
  constructionOrder: z.array(z.string()),
});

export const DEFAULT_POINT_STYLE: GeoStyle = {
  strokeColor: '#ffffff',
  strokeWidth: 2,
  dash: 0,
  fillColor: '#4f46e5',
  fillOpacity: 1,
  pointSize: 4.5,
  labelVisible: true,
  labelOffsetX: 8,
  labelOffsetY: 10,
  fontSize: 13,
};

export const DEFAULT_CONSTRAINED_POINT_STYLE: GeoStyle = {
  ...DEFAULT_POINT_STYLE,
  fillColor: '#0284c7',
};

export const DEFAULT_LINE_STYLE: GeoStyle = {
  strokeColor: '#2563eb',
  strokeWidth: 2.2,
  dash: 0,
  fillColor: '#2563eb',
  fillOpacity: 0,
  pointSize: 4,
  labelVisible: true,
  labelOffsetX: 8,
  labelOffsetY: 10,
  fontSize: 12,
};

export const DEFAULT_SEGMENT_STYLE: GeoStyle = {
  ...DEFAULT_LINE_STYLE,
  strokeColor: '#0284c7',
  strokeWidth: 2.4,
};

export const DEFAULT_RAY_STYLE: GeoStyle = {
  ...DEFAULT_LINE_STYLE,
  strokeColor: '#0891b2',
};

export const DEFAULT_VECTOR_STYLE: GeoStyle = {
  ...DEFAULT_LINE_STYLE,
  strokeColor: '#d97706',
  strokeWidth: 2.5,
};

export const DEFAULT_CIRCLE_STYLE: GeoStyle = {
  strokeColor: '#059669',
  strokeWidth: 2.2,
  dash: 0,
  fillColor: '#059669',
  fillOpacity: 0.06,
  pointSize: 4,
  labelVisible: true,
  labelOffsetX: 8,
  labelOffsetY: 10,
  fontSize: 12,
};

export const DEFAULT_POLYGON_STYLE: GeoStyle = {
  strokeColor: '#7c3aed',
  strokeWidth: 2.2,
  dash: 0,
  fillColor: '#7c3aed',
  fillOpacity: 0.14,
  pointSize: 4,
  labelVisible: true,
  labelOffsetX: 8,
  labelOffsetY: 10,
  fontSize: 12,
};

export const DEFAULT_TEXT_STYLE: GeoStyle = {
  strokeColor: '#0f172a',
  strokeWidth: 1,
  dash: 0,
  fillColor: '#0f172a',
  fillOpacity: 1,
  pointSize: 4,
  labelVisible: true,
  labelOffsetX: 0,
  labelOffsetY: 0,
  fontSize: 14,
};

export const COLOR_PALETTE = [
  '#4f46e5', // Indigo
  '#0284c7', // Sky
  '#059669', // Emerald
  '#d97706', // Amber
  '#e11d48', // Rose
  '#7c3aed', // Violet
  '#334155', // Slate
] as const;

export const POINT_COLOR_PALETTE = COLOR_PALETTE;

let idSequence = 0;

export function generateObjectId(prefix = 'obj'): ObjectId {
  idSequence += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${idSequence.toString(36)}_${rand}`;
}

export function generateNextPointName(existingNames: Iterable<string>): string {
  const taken = new Set(existingNames);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let suffix = 0; suffix < 100; suffix++) {
    for (let i = 0; i < alphabet.length; i++) {
      const letter = alphabet[i]!;
      const candidate = suffix === 0 ? letter : `${letter}_${suffix}`;
      if (!taken.has(candidate)) return candidate;
    }
  }
  return `P_${taken.size + 1}`;
}

export function generateNextNamedSeries(
  prefix: string,
  existingNames: Iterable<string>
): string {
  const taken = new Set(existingNames);
  for (let i = 1; i < 10000; i++) {
    const candidate = `${prefix}${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${prefix}_${Date.now()}`;
}

export function isPointKind(kind: GeoObjectKind): boolean {
  return kind === 'free_point' || kind === 'point_on_object';
}

export function isLinearKind(kind: GeoObjectKind): boolean {
  return (
    kind === 'line_two_points' ||
    kind === 'segment_two_points' ||
    kind === 'ray_two_points' ||
    kind === 'vector_two_points'
  );
}

export function isCircleKind(kind: GeoObjectKind): boolean {
  return (
    kind === 'circle_center_point' ||
    kind === 'circle_center_radius' ||
    kind === 'circle_three_points'
  );
}

export function isPolygonKind(kind: GeoObjectKind): boolean {
  return kind === 'triangle' || kind === 'polygon' || kind === 'regular_polygon';
}

export function createEmptyDocument(locale: 'th' | 'en' = 'th'): GeometryDocument {
  const now = new Date().toISOString();
  return {
    schemaVersion: 2,
    id: generateObjectId('doc'),
    metadata: {
      title: locale === 'th' ? 'งานเรขาคณิตใหม่' : 'Untitled Geometry',
      locale,
      createdAt: now,
      updatedAt: now,
    },
    viewport: {
      boundingBox: [...DEFAULT_BOUNDING_BOX],
      showAxes: true,
      showGrid: true,
      snapToGrid: false,
      gridStep: 1,
    },
    objects: {},
    constructionOrder: [],
  };
}

export function migrateV1ToV2(v1: z.infer<typeof GeometryDocumentV1Schema>): GeometryDocument {
  const objects: Record<ObjectId, GeoObjectDefinition> = {};
  for (const [id, pt] of Object.entries(v1.objects)) {
    objects[id] = {
      ...pt,
      style: {
        ...DEFAULT_POINT_STYLE,
        strokeColor: pt.style.strokeColor,
        strokeWidth: pt.style.strokeWidth,
        fillColor: pt.style.fillColor,
        pointSize: pt.style.pointSize,
        labelVisible: pt.style.labelVisible,
      },
    };
  }
  return {
    schemaVersion: 2,
    id: v1.id,
    metadata: { ...v1.metadata },
    viewport: { ...v1.viewport, boundingBox: [...v1.viewport.boundingBox] },
    objects,
    constructionOrder: [...v1.constructionOrder],
  };
}

export function serializeDocument(doc: GeometryDocument): string {
  return JSON.stringify(doc, null, 2);
}

export function parseDocument(raw: string): GeometryDocument {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null || !('schemaVersion' in parsed)) {
    throw new Error('Invalid GeometryDocument: missing schemaVersion');
  }
  const version = (parsed as { schemaVersion: unknown }).schemaVersion;
  if (version === 1) {
    const v1 = GeometryDocumentV1Schema.parse(parsed);
    return migrateV1ToV2(v1);
  }
  if (version === 2) {
    return GeometryDocumentV2Schema.parse(parsed);
  }
  throw new Error(`Unsupported GeometryDocument schemaVersion: ${String(version)}`);
}
