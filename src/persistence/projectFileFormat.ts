import { z } from 'zod';
import { validateDocumentGraph } from '../geometry/dependencies/dependencyGraph';
import {
  DEFAULT_BOUNDING_BOX,
  GeometryDocumentV4Schema,
  ViewportSettingsSchema,
  generateObjectId,
  parseDocument,
  type GeoObjectDefinition,
  type GeometryDocument,
} from '../geometry/model/document';
import { parseExpression } from '../mathematics/expressionEngine';
import { splitImplicitEquation } from '../mathematics/implicitExpression';
import { parseInequalityString } from '../mathematics/inequalityExpression';
import { validateAnnotationContent } from '../mathematics/latexSafety';
import { POLAR_LIMITS } from '../mathematics/polar';
import { splitConicEquation } from '../mathematics/quadraticPolynomial';
import { APP_VERSION } from '../version';

export const THAIGEO_FORMAT_ID = 'thaigeo.project' as const;
export const THAIGEO_FILE_FORMAT_VERSION = 1 as const;
export const THAIGEO_APP_VERSION = APP_VERSION;
export const MAX_PROJECT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_OBJECTS_PER_DOCUMENT = 2000;

export const ProjectEnvelopeSchema = z.object({
  format: z.literal(THAIGEO_FORMAT_ID),
  fileFormatVersion: z.literal(THAIGEO_FILE_FORMAT_VERSION),
  appVersion: z.string().min(1).max(32),
  projectId: z.string().min(1).max(128),
  title: z.string().min(1).max(200),
  description: z.string().max(2000),
  createdAt: z.string().min(1).max(64),
  updatedAt: z.string().min(1).max(64),
  revision: z.number().int().nonnegative().default(0),
  viewSettings: ViewportSettingsSchema,
  document: GeometryDocumentV4Schema,
});

export type ThaigeoProjectFile = z.infer<typeof ProjectEnvelopeSchema>;

export interface ProjectMeta {
  projectId: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
}

export type ProjectImportResult =
  | {
      ok: true;
      project: ThaigeoProjectFile;
      migratedFromSchema?: number;
      wasRawDocument?: boolean;
    }
  | {
      ok: false;
      code:
        | 'file_too_large'
        | 'invalid_json'
        | 'prototype_pollution'
        | 'unsupported_format'
        | 'future_version'
        | 'object_limit'
        | 'schema_invalid'
        | 'graph_invalid'
        | 'expression_invalid';
      message: string;
    };

const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively inspect a parsed JSON value for prototype-pollution keys
 * before passing it to Zod or application code.
 */
function hasPrototypePollutionKey(value: unknown, depth = 0): boolean {
  if (depth > 64 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasPrototypePollutionKey(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_JSON_KEYS.has(key)) return true;
    if (hasPrototypePollutionKey((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Validate every expression field on every object in the document through
 * the safe AST parser so imported files can never bypass resource limits or security rules.
 */
export function validateDocumentExpressions(
  doc: GeometryDocument
): { ok: true } | { ok: false; message: string } {
  for (const obj of Object.values(doc.objects)) {
    const exprs: Array<{ field: string; value: string }> = [];
    if (obj.kind === 'numeric_expression' || obj.kind === 'function_plot') {
      exprs.push({ field: 'expression', value: obj.expression });
    } else if (obj.kind === 'parametric_curve' || obj.kind === 'point_expression') {
      exprs.push({ field: 'xExpr', value: obj.xExpr });
      exprs.push({ field: 'yExpr', value: obj.yExpr });
    } else if (obj.kind === 'circle_center_radius' && obj.radiusExpr) {
      exprs.push({ field: 'radiusExpr', value: obj.radiusExpr });
    } else if (obj.kind === 'transformed_object') {
      if (obj.angleExpr) exprs.push({ field: 'angleExpr', value: obj.angleExpr });
      if (obj.factorExpr) exprs.push({ field: 'factorExpr', value: obj.factorExpr });
    } else if (
      (obj.kind === 'conic_ellipse' || obj.kind === 'conic_hyperbola') &&
      obj.semiMajorExpr
    ) {
      exprs.push({ field: 'semiMajorExpr', value: obj.semiMajorExpr });
    } else if (obj.kind === 'general_conic') {
      if (obj.inputMode === 'coefficients' && obj.coeffExprs) {
        for (const key of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
          exprs.push({ field: `coeffExprs.${key}`, value: obj.coeffExprs[key] });
        }
      } else if (obj.inputMode === 'equation' && obj.equation) {
        const split = splitConicEquation(obj.equation);
        if (!split.ok) {
          return { ok: false, message: `Invalid conic equation in "${obj.name}": ${split.message}` };
        }
        exprs.push({ field: 'equation.lhs', value: split.lhs });
        if (split.rhs) exprs.push({ field: 'equation.rhs', value: split.rhs });
      } else {
        return {
          ok: false,
          message: `General conic "${obj.name}" is missing its authoritative ${obj.inputMode} definition.`,
        };
      }
    } else if (obj.kind === 'polar_curve') {
      if (!Number.isFinite(obj.thetaMin) || !Number.isFinite(obj.thetaMax) || obj.thetaMax <= obj.thetaMin) {
        return {
          ok: false,
          message: `Polar curve "${obj.name}" has an invalid angular domain [${obj.thetaMin}, ${obj.thetaMax}].`,
        };
      }
      if (obj.thetaMax - obj.thetaMin > POLAR_LIMITS.MAX_DOMAIN_SPAN_RAD + 1e-6) {
        return {
          ok: false,
          message: `Polar curve "${obj.name}" exceeds maximum angular domain span.`,
        };
      }
      exprs.push({ field: 'expression', value: obj.expression });
    } else if (obj.kind === 'polar_point') {
      exprs.push({ field: 'thetaExpr', value: obj.thetaExpr });
    } else if (obj.kind === 'implicit_curve') {
      const split = splitImplicitEquation(obj.equation);
      if (!split.ok) {
        return {
          ok: false,
          message: `Invalid implicit equation in "${obj.name}": ${split.message}`,
        };
      }
      exprs.push({ field: 'equation.lhs', value: split.lhs });
      if (split.rhs) exprs.push({ field: 'equation.rhs', value: split.rhs });
    } else if (obj.kind === 'inequality_region') {
      for (let i = 0; i < obj.constraints.length; i++) {
        const parsedIneq = parseInequalityString(obj.constraints[i]!);
        if (!parsedIneq.ok) {
          return {
            ok: false,
            message: `Invalid inequality constraint #${i + 1} in "${obj.name}": ${parsedIneq.message}`,
          };
        }
      }
    } else if (obj.kind === 'numerical_analysis') {
      if (obj.intervalMinExpr) exprs.push({ field: 'intervalMinExpr', value: obj.intervalMinExpr });
      if (obj.intervalMaxExpr) exprs.push({ field: 'intervalMaxExpr', value: obj.intervalMaxExpr });
      if (obj.evalPointExpr) exprs.push({ field: 'evalPointExpr', value: obj.evalPointExpr });
    } else if (obj.kind === 'numerical_tangent') {
      if (obj.atExpr) exprs.push({ field: 'atExpr', value: obj.atExpr });
    } else if (obj.kind === 'text_annotation') {
      // Subphase 7A hardening: validate LaTeX allowlist & dynamic {{expr}} placeholders on untrusted import
      const latexCheck = validateAnnotationContent(obj.text, obj.contentType ?? 'plain');
      if (!latexCheck.ok) {
        return {
          ok: false,
          message: `Unsafe annotation in "${obj.name}": ${latexCheck.message}`,
        };
      }
      const placeholderRe = /\{\{([^}]{1,120})\}\}/g;
      let m: RegExpExecArray | null;
      while ((m = placeholderRe.exec(obj.text)) !== null) {
        exprs.push({ field: 'text{{expr}}', value: m[1]!.trim() });
      }
    }

    // Phase A4: validate custom LaTeX / Mixed object captions on untrusted import
    if (obj.style.labelCaption && (obj.style.labelMode === 'caption_latex' || obj.style.labelMode === 'caption_mixed')) {
      const capMode = obj.style.labelMode === 'caption_latex' ? 'latex' : 'mixed';
      const rawCap =
        capMode === 'latex'
          ? obj.style.labelCaption.trim().replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim()
          : obj.style.labelCaption;
      const capCheck = validateAnnotationContent(rawCap, capMode);
      if (!capCheck.ok) {
        return {
          ok: false,
          message: `Unsafe label caption in "${obj.name}": ${capCheck.message}`,
        };
      }
    }

    for (const { field, value } of exprs) {
      const parsed = parseExpression(value);
      if (!parsed.ok) {
        return {
          ok: false,
          message: `Invalid expression in "${obj.name}.${field}": ${parsed.message}`,
        };
      }
    }
  }
  return { ok: true };
}

/**
 * Deterministic canonicalization of a GeometryDocument for serialization and equality comparison.
 */
export function canonicalizeDocument(doc: GeometryDocument): GeometryDocument {
  const sortedObjects: Record<string, GeoObjectDefinition> = {};
  const orderedIds = [...doc.constructionOrder].filter((id) => Boolean(doc.objects[id]));
  for (const id of Object.keys(doc.objects).sort()) {
    if (!orderedIds.includes(id)) orderedIds.push(id);
  }
  for (const id of orderedIds) {
    const obj = doc.objects[id];
    if (obj) {
      sortedObjects[id] = structuredClone(obj);
    }
  }
  return {
    ...structuredClone(doc),
    objects: sortedObjects,
    constructionOrder: orderedIds,
  };
}

export function buildProjectEnvelope(
  doc: GeometryDocument,
  meta: ProjectMeta
): ThaigeoProjectFile {
  const canonical = canonicalizeDocument(doc);
  return {
    format: THAIGEO_FORMAT_ID,
    fileFormatVersion: THAIGEO_FILE_FORMAT_VERSION,
    appVersion: THAIGEO_APP_VERSION,
    projectId: meta.projectId,
    title: meta.title.trim() || 'Untitled Project',
    description: meta.description ?? '',
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    revision: Math.max(0, Math.floor(meta.revision)),
    viewSettings: structuredClone(canonical.viewport),
    document: canonical,
  };
}

export function serializeProjectFile(doc: GeometryDocument, meta: ProjectMeta): string {
  const envelope = buildProjectEnvelope(doc, meta);
  return JSON.stringify(envelope, null, 2);
}

/**
 * Strictly parse, migrate, and validate an untrusted .thaigeo (or legacy GeometryDocument) JSON string.
 */
export function parseAndValidateProjectFile(rawJson: string): ProjectImportResult {
  const byteSize = new TextEncoder().encode(rawJson).byteLength;
  if (byteSize > MAX_PROJECT_FILE_BYTES) {
    return {
      ok: false,
      code: 'file_too_large',
      message: `Project file exceeds maximum allowed size (${MAX_PROJECT_FILE_BYTES / (1024 * 1024)} MB).`,
    };
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      code: 'invalid_json',
      message: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'parse failed'}`,
    };
  }

  if (parsedRaw === null || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    return {
      ok: false,
      code: 'unsupported_format',
      message: 'Project file root must be a JSON object.',
    };
  }

  if (hasPrototypePollutionKey(parsedRaw)) {
    return {
      ok: false,
      code: 'prototype_pollution',
      message: 'Rejected unsafe property name (__proto__, constructor, or prototype) in imported file.',
    };
  }

  const rec = parsedRaw as Record<string, unknown>;

  // Case 1: Versioned .thaigeo project envelope
  if ('format' in rec) {
    if (rec.format !== THAIGEO_FORMAT_ID) {
      return {
        ok: false,
        code: 'unsupported_format',
        message: `Unsupported file format "${String(rec.format)}". Expected "${THAIGEO_FORMAT_ID}".`,
      };
    }
    if (typeof rec.fileFormatVersion !== 'number' || !Number.isInteger(rec.fileFormatVersion)) {
      return {
        ok: false,
        code: 'schema_invalid',
        message: 'Missing or invalid fileFormatVersion.',
      };
    }
    if (rec.fileFormatVersion > THAIGEO_FILE_FORMAT_VERSION) {
      return {
        ok: false,
        code: 'future_version',
        message: `Project file format v${rec.fileFormatVersion} is newer than supported v${THAIGEO_FILE_FORMAT_VERSION}. Please upgrade ThaiGeo Studio.`,
      };
    }

    const rawDoc = rec.document as Record<string, unknown> | undefined;
    if (!rawDoc || typeof rawDoc !== 'object' || Array.isArray(rawDoc)) {
      return {
        ok: false,
        code: 'schema_invalid',
        message: 'Project envelope is missing a valid "document" object.',
      };
    }
    const rawSchemaVer = typeof rawDoc.schemaVersion === 'number' ? rawDoc.schemaVersion : 0;
    if (rawSchemaVer > 10) {
      return {
        ok: false,
        code: 'future_version',
        message: `GeometryDocument schemaVersion ${rawSchemaVer} is newer than supported v10.`,
      };
    }

    let migratedDoc: GeometryDocument;
    try {
      migratedDoc = parseDocument(JSON.stringify(rawDoc));
    } catch (err) {
      return {
        ok: false,
        code: 'schema_invalid',
        message: `Document validation/migration failed: ${err instanceof Error ? err.message : 'unknown error'}`,
      };
    }

    if (Object.keys(migratedDoc.objects).length > MAX_OBJECTS_PER_DOCUMENT) {
      return {
        ok: false,
        code: 'object_limit',
        message: `Document exceeds maximum object limit (${MAX_OBJECTS_PER_DOCUMENT}).`,
      };
    }

    const graphCheck = validateDocumentGraph(migratedDoc);
    if (!graphCheck.valid) {
      return {
        ok: false,
        code: 'graph_invalid',
        message: `Dependency graph invalid: ${graphCheck.errors[0]?.detail ?? 'cycle or missing parent'}`,
      };
    }

    const exprCheck = validateDocumentExpressions(migratedDoc);
    if (!exprCheck.ok) {
      return { ok: false, code: 'expression_invalid', message: exprCheck.message };
    }

    const candidateEnvelope = {
      format: THAIGEO_FORMAT_ID,
      fileFormatVersion: THAIGEO_FILE_FORMAT_VERSION,
      appVersion: typeof rec.appVersion === 'string' ? rec.appVersion : THAIGEO_APP_VERSION,
      projectId: typeof rec.projectId === 'string' && rec.projectId.trim() ? rec.projectId : generateObjectId('proj'),
      title: typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : migratedDoc.metadata.title || 'Imported Project',
      description: typeof rec.description === 'string' ? rec.description : '',
      createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : migratedDoc.metadata.createdAt,
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : migratedDoc.metadata.updatedAt,
      revision: typeof rec.revision === 'number' && Number.isInteger(rec.revision) && rec.revision >= 0 ? rec.revision : 0,
      viewSettings: rec.viewSettings ?? migratedDoc.viewport,
      document: canonicalizeDocument(migratedDoc),
    };

    const validated = ProjectEnvelopeSchema.safeParse(candidateEnvelope);
    if (!validated.success) {
      return {
        ok: false,
        code: 'schema_invalid',
        message: validated.error.issues[0]?.message ?? 'Project envelope schema validation failed.',
      };
    }

    return {
      ok: true,
      project: validated.data,
      migratedFromSchema: rawSchemaVer !== 8 ? rawSchemaVer : undefined,
      wasRawDocument: false,
    };
  }

  // Case 2: Historical raw GeometryDocument fixture (v1–v8)
  if ('schemaVersion' in rec && typeof rec.schemaVersion === 'number') {
    if (rec.schemaVersion > 10) {
      return {
        ok: false,
        code: 'future_version',
        message: `GeometryDocument schemaVersion ${rec.schemaVersion} is newer than supported v10.`,
      };
    }
    let migratedDoc: GeometryDocument;
    try {
      migratedDoc = parseDocument(rawJson);
    } catch (err) {
      return {
        ok: false,
        code: 'schema_invalid',
        message: `Legacy document migration failed: ${err instanceof Error ? err.message : 'invalid schema'}`,
      };
    }

    if (Object.keys(migratedDoc.objects).length > MAX_OBJECTS_PER_DOCUMENT) {
      return {
        ok: false,
        code: 'object_limit',
        message: `Document exceeds maximum object limit (${MAX_OBJECTS_PER_DOCUMENT}).`,
      };
    }

    const graphCheck = validateDocumentGraph(migratedDoc);
    if (!graphCheck.valid) {
      return {
        ok: false,
        code: 'graph_invalid',
        message: `Dependency graph invalid: ${graphCheck.errors[0]?.detail ?? 'cycle or missing parent'}`,
      };
    }

    const exprCheck = validateDocumentExpressions(migratedDoc);
    if (!exprCheck.ok) {
      return { ok: false, code: 'expression_invalid', message: exprCheck.message };
    }

    const now = new Date().toISOString();
    const project = buildProjectEnvelope(migratedDoc, {
      projectId: migratedDoc.id || generateObjectId('proj'),
      title: migratedDoc.metadata.title || 'Imported Project',
      description: '',
      createdAt: migratedDoc.metadata.createdAt || now,
      updatedAt: migratedDoc.metadata.updatedAt || now,
      revision: 0,
    });
    project.viewSettings = migratedDoc.viewport ?? {
      boundingBox: [...DEFAULT_BOUNDING_BOX],
      showAxes: true,
      showGrid: true,
      snapToGrid: false,
      gridStep: 1,
    };

    return {
      ok: true,
      project,
      migratedFromSchema: rec.schemaVersion !== 5 ? rec.schemaVersion : undefined,
      wasRawDocument: true,
    };
  }

  return {
    ok: false,
    code: 'unsupported_format',
    message: 'Unrecognized file structure. Expected a .thaigeo project file or GeometryDocument.',
  };
}

/**
 * Sanitize a project title into a safe cross-platform filename ending in `.thaigeo`.
 */
export function sanitizeProjectFilename(title: string): string {
  const noControls = Array.from(title.normalize('NFC'))
    .filter((ch) => ch.charCodeAt(0) >= 32)
    .join('');
  const cleaned = noControls
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/\s+/g, '_')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 80);
  const base = cleaned || 'thaigeo_project';
  return base.toLowerCase().endsWith('.thaigeo') ? base : `${base}.thaigeo`;
}
