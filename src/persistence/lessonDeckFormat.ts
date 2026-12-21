import { z } from 'zod';
import { validateDocumentGraph } from '../geometry/dependencies/dependencyGraph';
import {
  generateObjectId,
  parseDocument,
  type GeometryDocument,
} from '../geometry/model/document';
import { buildExportScene, DEFAULT_EXPORT_OPTIONS } from '../export/exportScene';
import { exportSceneToSvg } from '../export/svgExporter';
import { validateDocumentExpressions } from './projectFileFormat';
import type {
  PresentationViewMode,
  SlidePresentationView,
} from '../geometry/evaluation/presentationViewport';
import { APP_VERSION } from '../version';

export const THAIGEO_DECK_FORMAT_ID = 'thaigeo.lesson_deck' as const;
export const THAIGEO_DECK_FILE_FORMAT_VERSION = 1 as const;
export const MAX_DECK_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_SLIDES_PER_DECK = 100;
export const MAX_OBJECTS_PER_SLIDE = 500;
export const MAX_THUMBNAIL_BYTES = 160 * 1024; // 160 KB

export interface LessonSlide {
  slideId: string;
  title: string;
  notes: string;
  document: GeometryDocument;
  thumbnailSvg?: string;
  presentationView?: SlidePresentationView;
  createdAt: string;
  updatedAt: string;
}

export interface LessonDeck {
  deckId: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  presentationViewMode?: PresentationViewMode;
  uniformWorldHeight?: number;
  slides: LessonSlide[];
}

export interface ThaigeoDeckFile {
  format: typeof THAIGEO_DECK_FORMAT_ID;
  fileFormatVersion: typeof THAIGEO_DECK_FILE_FORMAT_VERSION;
  appVersion: string;
  deck: LessonDeck;
}

export type DeckImportResult =
  | { ok: true; deck: LessonDeck; migratedSlideCount: number }
  | {
      ok: false;
      code:
        | 'file_too_large'
        | 'invalid_json'
        | 'prototype_pollution'
        | 'unsupported_format'
        | 'future_version'
        | 'slide_limit'
        | 'slide_invalid';
      message: string;
    };

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasPrototypePollution(value: unknown, depth = 0): boolean {
  if (depth > 64 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((v) => hasPrototypePollution(v, depth + 1));
  for (const k of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k)) return true;
    if (hasPrototypePollution((value as Record<string, unknown>)[k], depth + 1)) return true;
  }
  return false;
}

const SlidePresentationViewSchema = z.object({
  boundingBox: z.tuple([z.number().finite(), z.number().finite(), z.number().finite(), z.number().finite()]),
  center: z.tuple([z.number().finite(), z.number().finite()]),
  worldHeight: z.number().finite().positive(),
  updatedAt: z.string().min(1).max(64),
});

const RawSlideMetaSchema = z.object({
  slideId: z.string().min(1).max(128).optional(),
  title: z.string().min(1).max(160),
  notes: z.string().max(2000).optional().default(''),
  document: z.unknown(),
  thumbnailSvg: z.string().max(MAX_THUMBNAIL_BYTES).optional(),
  presentationView: SlidePresentationViewSchema.optional(),
  createdAt: z.string().min(1).max(64).optional(),
  updatedAt: z.string().min(1).max(64).optional(),
});

const RawDeckSchema = z.object({
  deckId: z.string().min(1).max(128).optional(),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional().default(''),
  createdAt: z.string().min(1).max(64).optional(),
  updatedAt: z.string().min(1).max(64).optional(),
  revision: z.number().int().nonnegative().optional().default(0),
  presentationViewMode: z.enum(['auto_fit', 'saved_view', 'uniform_scale']).optional(),
  uniformWorldHeight: z.number().finite().positive().optional(),
  slides: z.array(RawSlideMetaSchema).min(1).max(MAX_SLIDES_PER_DECK),
});

/**
 * Generate a lightweight, self-contained vector SVG thumbnail for a slide.
 * Bounded in size and never embeds scripts, event handlers, or external resources.
 */
export function generateSlideThumbnailSvg(doc: GeometryDocument): string | undefined {
  try {
    const hasVisibleObjects = doc.constructionOrder.some((id) => doc.objects[id]?.visible);
    const buildThumb = (includeAuxiliary: boolean, precision: number) => {
      const scene = buildExportScene(
        doc,
        {
          ...DEFAULT_EXPORT_OPTIONS,
          widthMm: 64,
          heightMm: 44,
          boundsMode: hasVisibleObjects ? 'content' : 'viewport',
          padding: 0.8,
          showAxes: doc.viewport.showAxes,
          showGrid: false,
          includeLabels: false,
          includeAuxiliary,
          precision,
        },
        doc.viewport.boundingBox
      );
      return exportSceneToSvg(scene);
    };

    let svg = buildThumb(true, 2);
    if (svg.length > MAX_THUMBNAIL_BYTES) {
      svg = buildThumb(false, 1);
    }
    if (svg.length > MAX_THUMBNAIL_BYTES) return undefined;
    return svg;
  } catch {
    return undefined;
  }
}

export function createLessonSlide(params: {
  title: string;
  document: GeometryDocument;
  notes?: string;
  slideId?: string;
}): LessonSlide {
  const now = new Date().toISOString();
  const clonedDoc = structuredClone(params.document);
  return {
    slideId: params.slideId ?? generateObjectId('slide'),
    title: params.title.trim() || 'Slide',
    notes: params.notes ?? '',
    document: clonedDoc,
    thumbnailSvg: generateSlideThumbnailSvg(clonedDoc),
    createdAt: now,
    updatedAt: now,
  };
}

export function serializeLessonDeckFile(deck: LessonDeck): {
  filename: string;
  content: string;
} {
  const payload: ThaigeoDeckFile = {
    format: THAIGEO_DECK_FORMAT_ID,
    fileFormatVersion: THAIGEO_DECK_FILE_FORMAT_VERSION,
    appVersion: APP_VERSION,
    deck: structuredClone(deck),
  };
  const safeBase =
    deck.title
      .trim()
      .replace(/[^A-Za-z0-9_\u0E00-\u0E7F-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'lesson_deck';
  return {
    filename: `${safeBase}.thaigeodeck`,
    content: JSON.stringify(payload, null, 2),
  };
}

export function parseLessonDeckFile(rawText: string): DeckImportResult {
  const byteLen = new TextEncoder().encode(rawText).byteLength;
  if (byteLen > MAX_DECK_FILE_BYTES) {
    return {
      ok: false,
      code: 'file_too_large',
      message: `Deck file exceeds maximum limit of ${Math.round(MAX_DECK_FILE_BYTES / (1024 * 1024))} MB.`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, code: 'invalid_json', message: 'Invalid JSON syntax in .thaigeodeck file.' };
  }

  if (hasPrototypePollution(parsed)) {
    return {
      ok: false,
      code: 'prototype_pollution',
      message: 'Rejected unsafe prototype-pollution key in .thaigeodeck file.',
    };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, code: 'unsupported_format', message: 'Deck file root must be a JSON object.' };
  }

  const env = parsed as Record<string, unknown>;
  if (env.format !== THAIGEO_DECK_FORMAT_ID) {
    return {
      ok: false,
      code: 'unsupported_format',
      message: `Unsupported deck format "${String(env.format)}". Expected "${THAIGEO_DECK_FORMAT_ID}".`,
    };
  }
  if (
    typeof env.fileFormatVersion !== 'number' ||
    env.fileFormatVersion > THAIGEO_DECK_FILE_FORMAT_VERSION
  ) {
    return {
      ok: false,
      code: 'future_version',
      message: `Deck file format version ${String(env.fileFormatVersion)} requires a newer version of ThaiGeo Studio.`,
    };
  }

  const rawDeckCheck = RawDeckSchema.safeParse(env.deck);
  if (!rawDeckCheck.success) {
    const rawSlides = (env.deck as { slides?: unknown } | undefined)?.slides;
    if (Array.isArray(rawSlides) && rawSlides.length > MAX_SLIDES_PER_DECK) {
      return {
        ok: false,
        code: 'slide_limit',
        message: `Deck exceeds maximum limit of ${MAX_SLIDES_PER_DECK} slides.`,
      };
    }
    return {
      ok: false,
      code: 'slide_invalid',
      message: rawDeckCheck.error.issues[0]?.message ?? 'Invalid lesson deck structure.',
    };
  }

  const rawDeck = rawDeckCheck.data;
  const now = new Date().toISOString();
  const validatedSlides: LessonSlide[] = [];
  const usedSlideIds = new Set<string>();
  let migratedSlideCount = 0;

  for (let i = 0; i < rawDeck.slides.length; i++) {
    const rs = rawDeck.slides[i]!;
    let doc: GeometryDocument;
    try {
      const rawSchemaVer =
        typeof rs.document === 'object' && rs.document !== null && 'schemaVersion' in rs.document
          ? (rs.document as { schemaVersion?: unknown }).schemaVersion
          : undefined;
      doc = parseDocument(JSON.stringify(rs.document));
      if (typeof rawSchemaVer === 'number' && rawSchemaVer < doc.schemaVersion) {
        migratedSlideCount++;
      }
    } catch (err) {
      return {
        ok: false,
        code: 'slide_invalid',
        message: `Slide ${i + 1} ("${rs.title}") has an invalid GeometryDocument: ${
          err instanceof Error ? err.message : 'parse error'
        }`,
      };
    }

    const objCount = Object.keys(doc.objects).length;
    if (objCount > MAX_OBJECTS_PER_SLIDE) {
      return {
        ok: false,
        code: 'slide_invalid',
        message: `Slide ${i + 1} ("${rs.title}") exceeds maximum limit of ${MAX_OBJECTS_PER_SLIDE} objects.`,
      };
    }

    const graphRes = validateDocumentGraph(doc);
    if (!graphRes.valid) {
      return {
        ok: false,
        code: 'slide_invalid',
        message: `Slide ${i + 1} ("${rs.title}") dependency graph error: ${JSON.stringify(graphRes.errors[0] ?? 'invalid graph')}`,
      };
    }

    const exprRes = validateDocumentExpressions(doc);
    if (!exprRes.ok) {
      return {
        ok: false,
        code: 'slide_invalid',
        message: `Slide ${i + 1} ("${rs.title}") expression validation failed: ${exprRes.message}`,
      };
    }

    let slideId = rs.slideId ?? generateObjectId('slide');
    if (usedSlideIds.has(slideId)) {
      slideId = generateObjectId('slide');
    }
    usedSlideIds.add(slideId);

    // Always regenerate safe vector thumbnail locally rather than trusting arbitrary SVG strings
    validatedSlides.push({
      slideId,
      title: rs.title.trim() || `Slide ${i + 1}`,
      notes: rs.notes ?? '',
      document: doc,
      thumbnailSvg: generateSlideThumbnailSvg(doc),
      ...(rs.presentationView ? { presentationView: rs.presentationView } : {}),
      createdAt: rs.createdAt ?? now,
      updatedAt: rs.updatedAt ?? now,
    });
  }

  return {
    ok: true,
    migratedSlideCount,
    deck: {
      deckId: rawDeck.deckId ?? generateObjectId('deck'),
      title: rawDeck.title.trim() || 'Lesson Deck',
      description: rawDeck.description ?? '',
      createdAt: rawDeck.createdAt ?? now,
      updatedAt: rawDeck.updatedAt ?? now,
      revision: rawDeck.revision ?? 0,
      ...(rawDeck.presentationViewMode ? { presentationViewMode: rawDeck.presentationViewMode } : {}),
      ...(rawDeck.uniformWorldHeight ? { uniformWorldHeight: rawDeck.uniformWorldHeight } : {}),
      slides: validatedSlides,
    },
  };
}
