import { create } from 'zustand';
import {
  BatchUpdateObjectsCommand,
  CascadeDeleteCommand,
  CreateObjectsCommand,
  MoveConstrainedPointCommand,
  MovePointCommand,
  UpdateObjectCommand,
  type GeometryCommand,
  type PointStylePatch,
} from '../commands/commandSystem';
import { renameSymbolInExpression } from '../mathematics/expressionEngine';
import {
  getDependencyGraph,
  validateDocumentGraph,
} from '../geometry/dependencies/dependencyGraph';
import {
  DEFAULT_BOUNDING_BOX,
  DEFAULT_POINT_STYLE,
  GeoObjectDefinitionSchema,
  createEmptyDocument,
  generateNextPointName,
  generateObjectId,
  type BoundingBox,
  type FreePointObject,
  type GeoObjectDefinition,
  type GeometryDocument,
  type ObjectId,
} from '../geometry/model/document';
import { EPS_ABS, distance2D, epsLen } from '../geometry/validation/tolerances';

export interface DocumentStoreState {
  document: GeometryDocument;
  undoStack: GeometryCommand[];
  redoStack: GeometryCommand[];

  createFreePoint: (x: number, y: number, name?: string) => FreePointObject;
  commitBatchCreate: (items: readonly GeoObjectDefinition[], description?: string) => boolean;
  commitMovePoint: (
    id: ObjectId,
    from: readonly [number, number],
    to: readonly [number, number]
  ) => boolean;
  commitMoveConstrainedPoint: (
    id: ObjectId,
    fromParam: number,
    toParam: number,
    fromEdge?: number,
    toEdge?: number
  ) => boolean;
  commitSliderValue: (id: ObjectId, fromValue: number, toValue: number) => boolean;
  setSliderAnimation: (id: ObjectId, animating: boolean) => void;
  updateObject: (
    id: ObjectId,
    updater: (current: GeoObjectDefinition) => GeoObjectDefinition
  ) => boolean;
  renameObject: (id: ObjectId, nextName: string) => boolean;
  setObjectVisibility: (id: ObjectId, visible: boolean) => void;
  setObjectLocked: (id: ObjectId, locked: boolean) => void;
  updatePointStyle: (id: ObjectId, patch: PointStylePatch) => void;
  getCascadeDeleteIds: (id: ObjectId) => ObjectId[];
  deleteObject: (id: ObjectId) => ObjectId[];
  setAxesVisible: (showAxes: boolean) => void;
  setGridVisible: (showGrid: boolean) => void;
  setSnapToGrid: (snapToGrid: boolean) => void;
  setViewportBoundingBox: (bbox: BoundingBox) => void;
  resetViewportState: () => void;
  resetDocument: (locale?: 'th' | 'en') => void;
  loadDocument: (doc: GeometryDocument) => void;
  undo: () => boolean;
  redo: () => boolean;
}

export const useDocumentStore = create<DocumentStoreState>((set, get) => ({
  document: createEmptyDocument('th'),
  undoStack: [],
  redoStack: [],

  createFreePoint: (x, y, explicitName) => {
    const { document, undoStack } = get();
    const existingNames = Object.values(document.objects).map((o) => o.name);
    const name = explicitName?.trim() || generateNextPointName(existingNames);

    const point: FreePointObject = {
      id: generateObjectId('pt'),
      name,
      kind: 'free_point',
      parents: [],
      x,
      y,
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_POINT_STYLE },
    };

    const cmd = new CreateObjectsCommand([point], `Create point ${name}`);
    set({
      document: cmd.apply(document),
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
    return point;
  },

  commitBatchCreate: (items, description) => {
    if (items.length === 0) return false;
    const { document, undoStack } = get();

    // Validate every item against Zod schema
    for (const item of items) {
      const parsed = GeoObjectDefinitionSchema.safeParse(item);
      if (!parsed.success) return false;
    }

    const cmd = new CreateObjectsCommand(items, description);
    const candidate = cmd.apply(document);
    const validation = validateDocumentGraph(candidate);
    if (!validation.valid) {
      return false;
    }

    set({
      document: candidate,
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
    return true;
  },

  commitMovePoint: (id, from, to) => {
    const { document, undoStack } = get();
    const existing = document.objects[id];
    if (!existing || (existing.kind !== 'free_point' && existing.kind !== 'text_annotation')) {
      return false;
    }
    if (existing.locked) return false;

    const scale = Math.max(
      Math.abs(from[0]),
      Math.abs(from[1]),
      Math.abs(to[0]),
      Math.abs(to[1]),
      1
    );
    if (distance2D(from[0], from[1], to[0], to[1]) <= epsLen(scale)) {
      return false;
    }

    const cmd = new MovePointCommand(id, from, to);
    set({
      document: cmd.apply(document),
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
    return true;
  },

  commitMoveConstrainedPoint: (id, fromParam, toParam, fromEdge, toEdge) => {
    const { document, undoStack } = get();
    const existing = document.objects[id];
    if (!existing || existing.kind !== 'point_on_object' || existing.locked) {
      return false;
    }
    if (Math.abs(toParam - fromParam) <= EPS_ABS && fromEdge === toEdge) {
      return false;
    }

    const cmd = new MoveConstrainedPointCommand(id, fromParam, toParam, fromEdge, toEdge);
    set({
      document: cmd.apply(document),
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
    return true;
  },

  commitSliderValue: (id, fromValue, toValue) => {
    const { document, undoStack } = get();
    const existing = document.objects[id];
    if (!existing || existing.kind !== 'numeric_slider' || existing.locked) return false;
    const clamped = Math.max(existing.min, Math.min(existing.max, toValue));
    if (!Number.isFinite(clamped) || Math.abs(clamped - fromValue) <= EPS_ABS) return false;
    const before = { ...existing, value: fromValue };
    const after = { ...existing, value: clamped };
    const cmd = new UpdateObjectCommand(before, after);
    set({
      document: cmd.apply(document),
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
    return true;
  },

  setSliderAnimation: (id, animate) => {
    const { document } = get();
    const existing = document.objects[id];
    if (!existing || existing.kind !== 'numeric_slider' || existing.animate === animate) return;
    set({
      document: {
        ...document,
        objects: {
          ...document.objects,
          [id]: { ...existing, animate },
        },
      },
    });
  },

  updateObject: (id, updater) => {
    const { document, undoStack } = get();
    const existing = document.objects[id];
    if (!existing) return false;

    const next = updater(structuredClone(existing));
    const parsed = GeoObjectDefinitionSchema.safeParse(next);
    if (!parsed.success) return false;

    const cmd = new UpdateObjectCommand(existing, parsed.data);
    const candidate = cmd.apply(document);
    if (!validateDocumentGraph(candidate).valid) return false;

    set({
      document: candidate,
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
    return true;
  },

  renameObject: (id, nextName) => {
    const trimmed = nextName.trim();
    if (!trimmed) return false;
    const { document, undoStack } = get();
    const existing = document.objects[id];
    if (!existing || existing.name === trimmed) return false;

    const oldName = existing.name;
    const entries: Array<{ before: GeoObjectDefinition; after: GeoObjectDefinition }> = [
      { before: existing, after: { ...existing, name: trimmed } },
    ];

    // Atomically remap dependent expressions referencing oldName (respecting parameter shadowing)
    for (const candidate of Object.values(document.objects)) {
      if (candidate.id === id) continue;
      if (!candidate.parents.includes(id)) continue;

      let updated: GeoObjectDefinition | null = null;
      if (candidate.kind === 'numeric_expression') {
        const nextExpr = renameSymbolInExpression(candidate.expression, oldName, trimmed);
        if (nextExpr !== candidate.expression) {
          updated = { ...candidate, expression: nextExpr };
        }
      } else if (candidate.kind === 'function_plot') {
        const nextExpr = renameSymbolInExpression(
          candidate.expression,
          oldName,
          trimmed,
          new Set([candidate.paramName])
        );
        if (nextExpr !== candidate.expression) {
          updated = { ...candidate, expression: nextExpr };
        }
      } else if (candidate.kind === 'parametric_curve') {
        const bound = new Set([candidate.paramName]);
        const nx = renameSymbolInExpression(candidate.xExpr, oldName, trimmed, bound);
        const ny = renameSymbolInExpression(candidate.yExpr, oldName, trimmed, bound);
        if (nx !== candidate.xExpr || ny !== candidate.yExpr) {
          updated = { ...candidate, xExpr: nx, yExpr: ny };
        }
      } else if (candidate.kind === 'point_expression') {
        const nx = renameSymbolInExpression(candidate.xExpr, oldName, trimmed);
        const ny = renameSymbolInExpression(candidate.yExpr, oldName, trimmed);
        if (nx !== candidate.xExpr || ny !== candidate.yExpr) {
          updated = { ...candidate, xExpr: nx, yExpr: ny };
        }
      } else if (candidate.kind === 'circle_center_radius' && candidate.radiusExpr) {
        const nr = renameSymbolInExpression(candidate.radiusExpr, oldName, trimmed);
        if (nr !== candidate.radiusExpr) {
          updated = { ...candidate, radiusExpr: nr };
        }
      } else if (candidate.kind === 'transformed_object') {
        const na = candidate.angleExpr
          ? renameSymbolInExpression(candidate.angleExpr, oldName, trimmed)
          : undefined;
        const nf = candidate.factorExpr
          ? renameSymbolInExpression(candidate.factorExpr, oldName, trimmed)
          : undefined;
        if (na !== candidate.angleExpr || nf !== candidate.factorExpr) {
          updated = {
            ...candidate,
            ...(na !== undefined ? { angleExpr: na } : {}),
            ...(nf !== undefined ? { factorExpr: nf } : {}),
          };
        }
      }

      if (updated) {
        const parsed = GeoObjectDefinitionSchema.safeParse(updated);
        if (parsed.success) {
          entries.push({ before: candidate, after: parsed.data });
        }
      }
    }

    const cmd = new BatchUpdateObjectsCommand(entries, `Rename ${oldName} to ${trimmed}`);
    const nextDoc = cmd.apply(document);
    if (!validateDocumentGraph(nextDoc).valid) return false;

    set({
      document: nextDoc,
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
    return true;
  },

  setObjectVisibility: (id, visible) => {
    const existing = get().document.objects[id];
    if (!existing || existing.visible === visible) return;
    get().updateObject(id, (obj) => ({ ...obj, visible }));
  },

  setObjectLocked: (id, locked) => {
    const existing = get().document.objects[id];
    if (!existing || existing.locked === locked) return;
    get().updateObject(id, (obj) => ({ ...obj, locked }));
  },

  updatePointStyle: (id, patch) => {
    const existing = get().document.objects[id];
    if (!existing) return;
    get().updateObject(id, (obj) => ({
      ...obj,
      style: { ...obj.style, ...patch },
    }));
  },

  getCascadeDeleteIds: (id) => {
    const doc = get().document;
    if (!doc.objects[id]) return [];
    return getDependencyGraph(doc).getCascadeDeleteSet([id]);
  },

  deleteObject: (id) => {
    const { document, undoStack } = get();
    if (!document.objects[id]) return [];
    const cascadeIds = getDependencyGraph(document).getCascadeDeleteSet([id]);
    const snapshots = cascadeIds
      .map((cid) => {
        const def = document.objects[cid];
        if (!def) return null;
        const orderIndex = document.constructionOrder.indexOf(cid);
        return { def, orderIndex: orderIndex === -1 ? 0 : orderIndex };
      })
      .filter((s): s is { def: GeoObjectDefinition; orderIndex: number } => s !== null);

    if (snapshots.length === 0) return [];
    const cmd = new CascadeDeleteCommand(snapshots);
    set({
      document: cmd.apply(document),
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
    return cascadeIds;
  },

  setAxesVisible: (showAxes) => {
    set((state) => ({
      document: {
        ...state.document,
        viewport: { ...state.document.viewport, showAxes },
      },
    }));
  },

  setGridVisible: (showGrid) => {
    set((state) => ({
      document: {
        ...state.document,
        viewport: { ...state.document.viewport, showGrid },
      },
    }));
  },

  setSnapToGrid: (snapToGrid) => {
    set((state) => ({
      document: {
        ...state.document,
        viewport: { ...state.document.viewport, snapToGrid },
      },
    }));
  },

  setViewportBoundingBox: (boundingBox) => {
    set((state) => ({
      document: {
        ...state.document,
        viewport: { ...state.document.viewport, boundingBox: [...boundingBox] },
      },
    }));
  },

  resetViewportState: () => {
    set((state) => ({
      document: {
        ...state.document,
        viewport: { ...state.document.viewport, boundingBox: [...DEFAULT_BOUNDING_BOX] },
      },
    }));
  },

  resetDocument: (locale = 'th') => {
    set({
      document: createEmptyDocument(locale),
      undoStack: [],
      redoStack: [],
    });
  },

  loadDocument: (doc) => {
    const validation = validateDocumentGraph(doc);
    if (!validation.valid) {
      throw new Error(`Invalid GeometryDocument graph: ${validation.errors[0]?.detail ?? 'unknown'}`);
    }
    set({
      document: structuredClone(doc),
      undoStack: [],
      redoStack: [],
    });
  },

  undo: () => {
    const { document, undoStack, redoStack } = get();
    const cmd = undoStack[undoStack.length - 1];
    if (!cmd) return false;
    set({
      document: cmd.revert(document),
      undoStack: undoStack.slice(0, -1),
      redoStack: [...redoStack, cmd],
    });
    return true;
  },

  redo: () => {
    const { document, undoStack, redoStack } = get();
    const cmd = redoStack[redoStack.length - 1];
    if (!cmd) return false;
    set({
      document: cmd.apply(document),
      undoStack: [...undoStack, cmd],
      redoStack: redoStack.slice(0, -1),
    });
    return true;
  },
}));
