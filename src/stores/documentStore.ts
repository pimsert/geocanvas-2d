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
import { buildClonedSubgraph } from '../geometry/operations/cloneSubgraph';
import { EPS_ABS, distance2D, epsLen } from '../geometry/validation/tolerances';
import { useProjectStore } from './projectStore';

export const MAX_HISTORY_ENTRIES = 100;

function pushHistory(stack: GeometryCommand[], cmd: GeometryCommand): GeometryCommand[] {
  const next = [...stack, cmd];
  return next.length > MAX_HISTORY_ENTRIES ? next.slice(next.length - MAX_HISTORY_ENTRIES) : next;
}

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
  getMultiCascadeDeleteIds: (ids: readonly ObjectId[]) => ObjectId[];
  deleteObject: (id: ObjectId) => ObjectId[];
  deleteMultipleObjects: (ids: readonly ObjectId[]) => ObjectId[];
  batchUpdateStyle: (ids: readonly ObjectId[], patch: PointStylePatch) => boolean;
  batchUpdateColor: (ids: readonly ObjectId[], hex: string) => boolean;
  batchSetVisibility: (ids: readonly ObjectId[], visible: boolean) => boolean;
  cloneSubgraph: (ids: readonly ObjectId[], offset?: readonly [number, number]) => ObjectId[];
  createGroup: (name: string, objectIds: readonly ObjectId[]) => string | null;
  ungroup: (groupId: string) => void;
  toggleGroupCollapsed: (groupId: string) => void;
  setGroupVisibility: (groupId: string, visible: boolean) => void;
  navigateHistoryTo: (targetUndoCount: number) => void;
  setAxesVisible: (showAxes: boolean) => void;
  setGridVisible: (showGrid: boolean) => void;
  setSnapToGrid: (snapToGrid: boolean) => void;
  setGridMode: (gridMode: 'cartesian' | 'polar' | 'both') => void;
  setPolarAngleStepDeg: (step: 15 | 30 | 45) => void;
  setPolarAngleUnit: (unit: 'rad' | 'deg') => void;
  setPolarShowLabels: (show: boolean) => void;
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
      undoStack: pushHistory(undoStack, cmd),
      redoStack: [],
    });
    useProjectStore.getState().markDirty();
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
      undoStack: pushHistory(undoStack, cmd),
      redoStack: [],
    });
    useProjectStore.getState().markDirty();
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
      undoStack: pushHistory(undoStack, cmd),
      redoStack: [],
    });
    useProjectStore.getState().markDirty();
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
      undoStack: pushHistory(undoStack, cmd),
      redoStack: [],
    });
    useProjectStore.getState().markDirty();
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
    const cmd = new UpdateObjectCommand(before, after, `Update slider ${existing.name}`);
    set({
      document: cmd.apply(document),
      undoStack: pushHistory(undoStack, cmd),
      redoStack: [],
    });
    useProjectStore.getState().markDirty();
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
      undoStack: pushHistory(undoStack, cmd),
      redoStack: [],
    });
    useProjectStore.getState().markDirty();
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

    // Atomically remap dependent expressions & dynamic {{expr}} text annotations referencing oldName
    for (const candidate of Object.values(document.objects)) {
      if (candidate.id === id) continue;

      if (candidate.kind === 'text_annotation' && candidate.text.includes('{{')) {
        const nextText = candidate.text.replace(/\{\{([^}]{1,120})\}\}/g, (_m, expr: string) => {
          const remapped = renameSymbolInExpression(expr.trim(), oldName, trimmed);
          return `{{${remapped}}}`;
        });
        if (nextText !== candidate.text) {
          const parsed = GeoObjectDefinitionSchema.safeParse({ ...candidate, text: nextText });
          if (parsed.success) {
            entries.push({ before: candidate, after: parsed.data });
          }
        }
        continue;
      }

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
      } else if (candidate.kind === 'polar_curve') {
        const nextExpr = renameSymbolInExpression(
          candidate.expression,
          oldName,
          trimmed,
          new Set(['theta'])
        );
        if (nextExpr !== candidate.expression) {
          updated = { ...candidate, expression: nextExpr };
        }
      } else if (candidate.kind === 'polar_point') {
        const nextTheta = renameSymbolInExpression(candidate.thetaExpr, oldName, trimmed);
        if (nextTheta !== candidate.thetaExpr) {
          updated = { ...candidate, thetaExpr: nextTheta };
        }
      } else if (candidate.kind === 'implicit_curve') {
        const bound = new Set(['x', 'y']);
        const parts = candidate.equation.split('=');
        const nextEq =
          parts.length === 2
            ? `${renameSymbolInExpression(parts[0]!.trim(), oldName, trimmed, bound)} = ${renameSymbolInExpression(parts[1]!.trim(), oldName, trimmed, bound)}`
            : renameSymbolInExpression(candidate.equation, oldName, trimmed, bound);
        if (nextEq !== candidate.equation) {
          updated = { ...candidate, equation: nextEq };
        }
      } else if (candidate.kind === 'inequality_region') {
        const bound = new Set(['x', 'y']);
        let changed = false;
        const nextConstraints = candidate.constraints.map((c) => {
          const parts = c.split(/(<=|>=|≤|≥|<|>)/);
          const rebuilt = parts
            .map((part, idx) =>
              idx % 2 === 0
                ? renameSymbolInExpression(part.trim(), oldName, trimmed, bound)
                : ` ${part} `
            )
            .join('');
          if (rebuilt !== c) changed = true;
          return rebuilt;
        });
        if (changed) {
          updated = { ...candidate, constraints: nextConstraints };
        }
      } else if (candidate.kind === 'numerical_analysis') {
        const nMin = candidate.intervalMinExpr
          ? renameSymbolInExpression(candidate.intervalMinExpr, oldName, trimmed)
          : undefined;
        const nMax = candidate.intervalMaxExpr
          ? renameSymbolInExpression(candidate.intervalMaxExpr, oldName, trimmed)
          : undefined;
        const nEval = candidate.evalPointExpr
          ? renameSymbolInExpression(candidate.evalPointExpr, oldName, trimmed)
          : undefined;
        if (
          nMin !== candidate.intervalMinExpr ||
          nMax !== candidate.intervalMaxExpr ||
          nEval !== candidate.evalPointExpr
        ) {
          updated = {
            ...candidate,
            ...(nMin !== undefined ? { intervalMinExpr: nMin } : {}),
            ...(nMax !== undefined ? { intervalMaxExpr: nMax } : {}),
            ...(nEval !== undefined ? { evalPointExpr: nEval } : {}),
          };
        }
      } else if (candidate.kind === 'numerical_tangent' && candidate.atExpr) {
        const nAt = renameSymbolInExpression(candidate.atExpr, oldName, trimmed);
        if (nAt !== candidate.atExpr) {
          updated = { ...candidate, atExpr: nAt };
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
      } else if (candidate.kind === 'general_conic') {
        if (candidate.inputMode === 'coefficients' && candidate.coeffExprs) {
          const nextCoeffs = { ...candidate.coeffExprs };
          let changed = false;
          for (const k of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
            const remapped = renameSymbolInExpression(candidate.coeffExprs[k], oldName, trimmed);
            if (remapped !== candidate.coeffExprs[k]) {
              nextCoeffs[k] = remapped;
              changed = true;
            }
          }
          if (changed) updated = { ...candidate, coeffExprs: nextCoeffs };
        } else if (candidate.inputMode === 'equation' && candidate.equation) {
          const parts = candidate.equation.split('=');
          const remapped = parts
            .map((p) => renameSymbolInExpression(p.trim(), oldName, trimmed, new Set(['x', 'y'])))
            .join(' = ');
          if (remapped !== candidate.equation) {
            updated = { ...candidate, equation: remapped };
          }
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
      undoStack: pushHistory(undoStack, cmd),
      redoStack: [],
    });
    useProjectStore.getState().markDirty();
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

  getMultiCascadeDeleteIds: (ids) => {
    const doc = get().document;
    const validIds = ids.filter((id) => Boolean(doc.objects[id]));
    if (validIds.length === 0) return [];
    return getDependencyGraph(doc).getCascadeDeleteSet(validIds);
  },

  deleteObject: (id) => {
    return get().deleteMultipleObjects([id]);
  },

  deleteMultipleObjects: (ids) => {
    const { document, undoStack } = get();
    const validIds = ids.filter((id) => Boolean(document.objects[id]));
    if (validIds.length === 0) return [];
    const cascadeIds = getDependencyGraph(document).getCascadeDeleteSet(validIds);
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
      undoStack: pushHistory(undoStack, cmd),
      redoStack: [],
    });
    useProjectStore.getState().markDirty();
    return cascadeIds;
  },

  batchUpdateStyle: (ids, patch) => {
    const { document, undoStack } = get();
    const entries: Array<{ before: GeoObjectDefinition; after: GeoObjectDefinition }> = [];
    for (const id of ids) {
      const existing = document.objects[id];
      if (!existing) continue;
      const after = { ...existing, style: { ...existing.style, ...patch } };
      const parsed = GeoObjectDefinitionSchema.safeParse(after);
      if (parsed.success) {
        entries.push({ before: existing, after: parsed.data });
      }
    }
    if (entries.length === 0) return false;
    const cmd = new BatchUpdateObjectsCommand(entries, `Style ${entries.length} object(s)`);
    set({
      document: cmd.apply(document),
      undoStack: pushHistory(undoStack, cmd),
      redoStack: [],
    });
    useProjectStore.getState().markDirty();
    return true;
  },

  batchUpdateColor: (ids, hex) => {
    const { document, undoStack } = get();
    const entries: Array<{ before: GeoObjectDefinition; after: GeoObjectDefinition }> = [];
    for (const id of ids) {
      const existing = document.objects[id];
      if (!existing) continue;
      const isPointLike =
        existing.kind === 'free_point' ||
        existing.kind === 'point_on_object' ||
        existing.kind === 'intersection_point' ||
        existing.kind === 'midpoint_two_points' ||
        existing.kind === 'midpoint_segment' ||
        existing.kind === 'orthogonal_projection' ||
        existing.kind === 'tangent_point' ||
        existing.kind === 'polygon_vertex' ||
        existing.kind === 'triangle_center' ||
        existing.kind === 'point_expression' ||
        existing.kind === 'polar_point' ||
        existing.kind === 'numerical_intersection' ||
        existing.style.strokeColor?.toLowerCase() === '#ffffff';
      const stylePatch: PointStylePatch = isPointLike
        ? { fillColor: hex }
        : { strokeColor: hex, fillColor: hex };
      const after = { ...existing, style: { ...existing.style, ...stylePatch } };
      const parsed = GeoObjectDefinitionSchema.safeParse(after);
      if (parsed.success) {
        entries.push({ before: existing, after: parsed.data });
      }
    }
    if (entries.length === 0) return false;
    const cmd = new BatchUpdateObjectsCommand(entries, `Color ${entries.length} object(s)`);
    set({
      document: cmd.apply(document),
      undoStack: pushHistory(undoStack, cmd),
      redoStack: [],
    });
    useProjectStore.getState().markDirty();
    return true;
  },

  batchSetVisibility: (ids, visible) => {
    const { document, undoStack } = get();
    const entries: Array<{ before: GeoObjectDefinition; after: GeoObjectDefinition }> = [];
    for (const id of ids) {
      const existing = document.objects[id];
      if (!existing || existing.visible === visible) continue;
      entries.push({ before: existing, after: { ...existing, visible } });
    }
    if (entries.length === 0) return false;
    const cmd = new BatchUpdateObjectsCommand(
      entries,
      `${visible ? 'Show' : 'Hide'} ${entries.length} object(s)`
    );
    set({
      document: cmd.apply(document),
      undoStack: pushHistory(undoStack, cmd),
      redoStack: [],
    });
    useProjectStore.getState().markDirty();
    return true;
  },

  cloneSubgraph: (ids, offset = [1, 1]) => {
    const { document } = get();
    const { cloned } = buildClonedSubgraph(document, ids, offset);
    if (cloned.length === 0) return [];
    const ok = get().commitBatchCreate(cloned, `Clone ${cloned.length} object(s)`);
    return ok ? cloned.map((c) => c.id) : [];
  },

  createGroup: (name, objectIds) => {
    const trimmed = name.trim();
    const { document } = get();
    const validIds = Array.from(new Set(objectIds)).filter((id) => Boolean(document.objects[id]));
    if (!trimmed || validIds.length === 0) return null;
    const groupId = generateObjectId('grp');
    const nextGroups = {
      ...(document.groups ?? {}),
      [groupId]: { id: groupId, name: trimmed, objectIds: validIds, collapsed: false },
    };
    set({
      document: { ...document, groups: nextGroups },
    });
    useProjectStore.getState().markDirty();
    return groupId;
  },

  ungroup: (groupId) => {
    const { document } = get();
    if (!document.groups?.[groupId]) return;
    const nextGroups = { ...document.groups };
    delete nextGroups[groupId];
    set({ document: { ...document, groups: nextGroups } });
    useProjectStore.getState().markDirty();
  },

  toggleGroupCollapsed: (groupId) => {
    const { document } = get();
    const g = document.groups?.[groupId];
    if (!g) return;
    set({
      document: {
        ...document,
        groups: {
          ...document.groups,
          [groupId]: { ...g, collapsed: !g.collapsed },
        },
      },
    });
  },

  setGroupVisibility: (groupId, visible) => {
    const g = get().document.groups?.[groupId];
    if (!g) return;
    get().batchSetVisibility(g.objectIds, visible);
  },

  navigateHistoryTo: (targetUndoCount) => {
    const clamped = Math.max(0, targetUndoCount);
    while (get().undoStack.length > clamped) {
      if (!get().undo()) break;
    }
    while (get().undoStack.length < clamped && get().redoStack.length > 0) {
      if (!get().redo()) break;
    }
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

  setGridMode: (gridMode) => {
    set((state) => ({
      document: {
        ...state.document,
        viewport: { ...state.document.viewport, gridMode },
      },
    }));
  },

  setPolarAngleStepDeg: (polarAngleStepDeg) => {
    set((state) => ({
      document: {
        ...state.document,
        viewport: { ...state.document.viewport, polarAngleStepDeg },
      },
    }));
  },

  setPolarAngleUnit: (polarAngleUnit) => {
    set((state) => ({
      document: {
        ...state.document,
        viewport: { ...state.document.viewport, polarAngleUnit },
      },
    }));
  },

  setPolarShowLabels: (polarShowLabels) => {
    set((state) => ({
      document: {
        ...state.document,
        viewport: { ...state.document.viewport, polarShowLabels },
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
    useProjectStore.getState().markDirty();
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
    useProjectStore.getState().markDirty();
    return true;
  },
}));
