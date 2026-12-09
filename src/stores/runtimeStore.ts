import { create } from 'zustand';
import { DEFAULT_BOUNDING_BOX, type BoundingBox, type ObjectId } from '../geometry/model/document';

/**
 * Transient runtime store ONLY.
 * Never persisted to .thaigeo files or Undo/Redo history.
 */
export interface RuntimeStoreState {
  boardReady: boolean;
  draggingId: ObjectId | null;
  transientCoords: Record<ObjectId, readonly [number, number]>;
  pointerCoords: readonly [number, number] | null;
  boundingBox: BoundingBox;
  zoomPercent: number;
  axisScaleRatio: number; // unitX / unitY — should remain 1.0 under equal scaling

  setBoardReady: (ready: boolean) => void;
  setDragging: (id: ObjectId | null, coords?: readonly [number, number]) => void;
  clearTransientCoord: (id: ObjectId) => void;
  setPointerCoords: (coords: readonly [number, number] | null) => void;
  setViewportMetrics: (bbox: BoundingBox, zoomPercent: number, axisScaleRatio: number) => void;
  resetRuntime: () => void;
}

export const useRuntimeStore = create<RuntimeStoreState>((set) => ({
  boardReady: false,
  draggingId: null,
  transientCoords: {},
  pointerCoords: null,
  boundingBox: [...DEFAULT_BOUNDING_BOX],
  zoomPercent: 100,
  axisScaleRatio: 1,

  setBoardReady: (boardReady) => set({ boardReady }),

  setDragging: (id, coords) =>
    set((state) => {
      if (id === null) {
        return { draggingId: null, transientCoords: {} };
      }
      const nextTransient = { ...state.transientCoords };
      if (coords) {
        nextTransient[id] = [coords[0], coords[1]];
      }
      return { draggingId: id, transientCoords: nextTransient };
    }),

  clearTransientCoord: (id) =>
    set((state) => {
      if (!(id in state.transientCoords)) return state;
      const next = { ...state.transientCoords };
      delete next[id];
      return { transientCoords: next };
    }),

  setPointerCoords: (pointerCoords) => set({ pointerCoords }),

  setViewportMetrics: (boundingBox, zoomPercent, axisScaleRatio) =>
    set({ boundingBox: [...boundingBox], zoomPercent, axisScaleRatio }),

  resetRuntime: () =>
    set({
      draggingId: null,
      transientCoords: {},
      pointerCoords: null,
      boundingBox: [...DEFAULT_BOUNDING_BOX],
      zoomPercent: 100,
      axisScaleRatio: 1,
    }),
}));
