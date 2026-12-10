import { z } from 'zod';

export type ObjectId = string;
export type BoundingBox = [number, number, number, number]; // [xmin, ymax, xmax, ymin]

export const DEFAULT_BOUNDING_BOX: BoundingBox = [-10, 7, 10, -7];

export const PointStyleSchema = z.object({
  strokeColor: z.string(),
  strokeWidth: z.number().min(0).max(12),
  fillColor: z.string(),
  pointSize: z.number().min(2).max(12),
  labelVisible: z.boolean(),
});

export type PointStyle = z.infer<typeof PointStyleSchema>;

export const FreePointObjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(32),
  kind: z.literal('free_point'),
  parents: z.array(z.string()).max(0),
  x: z.number().finite(),
  y: z.number().finite(),
  visible: z.boolean(),
  auxiliary: z.boolean(),
  locked: z.boolean(),
  style: PointStyleSchema,
});

export type FreePointObject = z.infer<typeof FreePointObjectSchema>;
export type GeoObjectDefinition = FreePointObject;

export const ViewportSettingsSchema = z.object({
  boundingBox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  showAxes: z.boolean(),
  showGrid: z.boolean(),
  snapToGrid: z.boolean(),
  gridStep: z.number().positive(),
});

export type ViewportSettings = z.infer<typeof ViewportSettingsSchema>;

export const GeometryDocumentSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  metadata: z.object({
    title: z.string(),
    locale: z.enum(['th', 'en']),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  viewport: ViewportSettingsSchema,
  objects: z.record(z.string(), FreePointObjectSchema),
  constructionOrder: z.array(z.string()),
});

export type GeometryDocument = z.infer<typeof GeometryDocumentSchema>;

export const DEFAULT_POINT_STYLE: PointStyle = {
  strokeColor: '#ffffff',
  strokeWidth: 2,
  fillColor: '#4f46e5',
  pointSize: 4.5,
  labelVisible: true,
};

export const POINT_COLOR_PALETTE = [
  '#4f46e5', // Indigo
  '#0284c7', // Sky
  '#059669', // Emerald
  '#d97706', // Amber
  '#e11d48', // Rose
  '#7c3aed', // Violet
  '#334155', // Slate
] as const;

let idSequence = 0;

export function generateObjectId(prefix = 'pt'): ObjectId {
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

export function createEmptyDocument(locale: 'th' | 'en' = 'th'): GeometryDocument {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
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

export function serializeDocument(doc: GeometryDocument): string {
  return JSON.stringify(doc, null, 2);
}

export function parseDocument(raw: string): GeometryDocument {
  const parsed: unknown = JSON.parse(raw);
  return GeometryDocumentSchema.parse(parsed);
}
