import { create } from 'zustand';
import {
  DEFAULT_BOUNDING_BOX,
  type BoundingBox,
  type ObjectId,
} from '../geometry/model/document';
import type {
  EvaluatedObject,
  TransientOverride,
  Vec2,
} from '../geometry/evaluation/evaluator';

export type ToolPreview =
  | { kind: 'line' | 'segment' | 'ray' | 'vector'; from: Vec2; to: Vec2; stagedPoints: Vec2[] }
  | { kind: 'circle'; center: Vec2; radius: number; stagedPoints: Vec2[] }
  | { kind: 'polygon'; vertices: Vec2[]; closed: boolean; stagedPoints: Vec2[] }
  | { kind: 'points'; stagedPoints: Vec2[] };

/**
 * Transient runtime store ONLY.
 * Never persisted to .thaigeo files or Undo/Redo history.
 */
export interface RuntimeStoreState {
  boardReady: boolean;
  draggingId: ObjectId | null;
  hoveredId: ObjectId | null;
  transientCoords: Record<ObjectId, readonly [number, number]>;
  transientOverrides: Record<ObjectId, TransientOverride>;
  evaluations: Record<ObjectId, EvaluatedObject>;
  preview: ToolPreview | null;
  pointerCoords: readonly [number, number] | null;
  boundingBox: BoundingBox;
  zoomPercent: number;
  axisScaleRatio: number;

  setBoardReady: (ready: boolean) => void;
  setDragging: (
    id: ObjectId | null,
    coords?: readonly [number, number],
    override?: TransientOverride
  ) => void;
  setHoveredId: (id: ObjectId | null) => void;
  setEvaluations: (evals: Record<ObjectId, EvaluatedObject>) => void;
  setTransientSliderValue: (id: ObjectId, value: number) => void;
  clearTransientSliderValue: (id: ObjectId) => void;
  setPreview: (preview: ToolPreview | null) => void;
  clearTransientCoord: (id: ObjectId) => void;
  setPointerCoords: (coords: readonly [number, number] | null) => void;
  setViewportMetrics: (bbox: BoundingBox, zoomPercent: number, axisScaleRatio: number) => void;
  resetRuntime: () => void;
}

export const useRuntimeStore = create<RuntimeStoreState>((set) => ({
  boardReady: false,
  draggingId: null,
  hoveredId: null,
  transientCoords: {},
  transientOverrides: {},
  evaluations: {},
  preview: null,
  pointerCoords: null,
  boundingBox: [...DEFAULT_BOUNDING_BOX],
  zoomPercent: 100,
  axisScaleRatio: 1,

  setBoardReady: (boardReady) => set({ boardReady }),

  setDragging: (id, coords, override) =>
    set((state) => {
      if (id === null) {
        return { draggingId: null, transientCoords: {}, transientOverrides: {} };
      }
      const nextTransient = { ...state.transientCoords };
      const nextOverrides = { ...state.transientOverrides };
      if (coords) {
        nextTransient[id] = [coords[0], coords[1]];
      }
      if (override) {
        nextOverrides[id] = override;
      } else if (coords) {
        nextOverrides[id] = { x: coords[0], y: coords[1] };
      }
      return {
        draggingId: id,
        transientCoords: nextTransient,
        transientOverrides: nextOverrides,
      };
    }),

  setHoveredId: (hoveredId) => set({ hoveredId }),

  setEvaluations: (evaluations) => set({ evaluations }),

  setTransientSliderValue: (id, value) =>
    set((state) => ({
      transientOverrides: {
        ...state.transientOverrides,
        [id]: { value },
      },
    })),

  clearTransientSliderValue: (id) =>
    set((state) => {
      if (!(id in state.transientOverrides)) return state;
      const next = { ...state.transientOverrides };
      delete next[id];
      return { transientOverrides: next };
    }),

  setPreview: (preview) => set({ preview }),

  clearTransientCoord: (id) =>
    set((state) => {
      if (!(id in state.transientCoords) && !(id in state.transientOverrides)) return state;
      const nextCoords = { ...state.transientCoords };
      const nextOverrides = { ...state.transientOverrides };
      delete nextCoords[id];
      delete nextOverrides[id];
      return { transientCoords: nextCoords, transientOverrides: nextOverrides };
    }),

  setPointerCoords: (pointerCoords) => set({ pointerCoords }),

  setViewportMetrics: (boundingBox, zoomPercent, axisScaleRatio) =>
    set({ boundingBox: [...boundingBox], zoomPercent, axisScaleRatio }),

  resetRuntime: () =>
    set({
      draggingId: null,
      hoveredId: null,
      transientCoords: {},
      transientOverrides: {},
      evaluations: {},
      preview: null,
      pointerCoords: null,
      boundingBox: [...DEFAULT_BOUNDING_BOX],
      zoomPercent: 100,
      axisScaleRatio: 1,
    }),
}));
