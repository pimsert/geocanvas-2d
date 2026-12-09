import { create } from 'zustand';
import {
  CreatePointCommand,
  DeletePointCommand,
  MovePointCommand,
  UpdatePointPropsCommand,
  type GeometryCommand,
  type PointStylePatch,
} from '../commands/commandSystem';
import {
  DEFAULT_BOUNDING_BOX,
  DEFAULT_POINT_STYLE,
  createEmptyDocument,
  generateNextPointName,
  generateObjectId,
  type BoundingBox,
  type FreePointObject,
  type GeometryDocument,
  type ObjectId,
} from '../geometry/model/document';
import { distance2D, epsLen } from '../geometry/validation/tolerances';

export interface DocumentStoreState {
  document: GeometryDocument;
  undoStack: GeometryCommand[];
  redoStack: GeometryCommand[];

  createFreePoint: (x: number, y: number, name?: string) => FreePointObject;
  commitMovePoint: (
    id: ObjectId,
    from: readonly [number, number],
    to: readonly [number, number]
  ) => boolean;
  renameObject: (id: ObjectId, nextName: string) => boolean;
  setObjectVisibility: (id: ObjectId, visible: boolean) => void;
  updatePointStyle: (id: ObjectId, patch: PointStylePatch) => void;
  deleteObject: (id: ObjectId) => void;
  setAxesVisible: (showAxes: boolean) => void;
  setGridVisible: (showGrid: boolean) => void;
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

    const cmd = new CreatePointCommand(point);
    set({
      document: cmd.apply(document),
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
    return point;
  },

  commitMovePoint: (id, from, to) => {
    const { document, undoStack } = get();
    const existing = document.objects[id];
    if (!existing) return false;

    const scale = Math.max(
      Math.abs(from[0]),
      Math.abs(from[1]),
      Math.abs(to[0]),
      Math.abs(to[1]),
      1
    );
    // No-op drag guard: do not push an undo entry if displacement is within length tolerance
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

  renameObject: (id, nextName) => {
    const trimmed = nextName.trim();
    if (!trimmed) return false;
    const { document, undoStack } = get();
    const existing = document.objects[id];
    if (!existing || existing.name === trimmed) return false;

    const cmd = new UpdatePointPropsCommand(
      id,
      { name: existing.name, visible: existing.visible, style: existing.style },
      { name: trimmed, visible: existing.visible, style: existing.style }
    );
    set({
      document: cmd.apply(document),
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
    return true;
  },

  setObjectVisibility: (id, visible) => {
    const { document, undoStack } = get();
    const existing = document.objects[id];
    if (!existing || existing.visible === visible) return;

    const cmd = new UpdatePointPropsCommand(
      id,
      { name: existing.name, visible: existing.visible, style: existing.style },
      { name: existing.name, visible, style: existing.style }
    );
    set({
      document: cmd.apply(document),
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
  },

  updatePointStyle: (id, patch) => {
    const { document, undoStack } = get();
    const existing = document.objects[id];
    if (!existing) return;
    const nextStyle = { ...existing.style, ...patch };
    const cmd = new UpdatePointPropsCommand(
      id,
      { name: existing.name, visible: existing.visible, style: existing.style },
      { name: existing.name, visible: existing.visible, style: nextStyle }
    );
    set({
      document: cmd.apply(document),
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
  },

  deleteObject: (id) => {
    const { document, undoStack } = get();
    const existing = document.objects[id];
    if (!existing) return;
    const idx = document.constructionOrder.indexOf(id);
    const cmd = new DeletePointCommand(existing, idx === -1 ? 0 : idx);
    set({
      document: cmd.apply(document),
      undoStack: [...undoStack, cmd],
      redoStack: [],
    });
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
