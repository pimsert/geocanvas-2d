import { create } from 'zustand';
import type { Locale } from '../i18n/messages';
import type { ObjectId, RegularPolygonOrientation } from '../geometry/model/document';

export type ActiveTool =
  | 'select'
  | 'point'
  | 'point_on_object'
  | 'intersect'
  | 'midpoint'
  | 'projection'
  | 'line'
  | 'segment'
  | 'ray'
  | 'vector'
  | 'perpendicular'
  | 'parallel'
  | 'perpendicular_bisector'
  | 'angle_bisector_internal'
  | 'angle_bisector_external'
  | 'circle_center_point'
  | 'circle_center_radius'
  | 'circle_three_points'
  | 'tangent'
  | 'triangle'
  | 'polygon'
  | 'regular_polygon'
  | 'centroid'
  | 'circumcenter'
  | 'incenter'
  | 'orthocenter'
  | 'circumcircle'
  | 'incircle'
  | 'distance'
  | 'angle'
  | 'area'
  | 'slope'
  | 'translate'
  | 'reflect_line'
  | 'reflect_point'
  | 'rotate'
  | 'dilate'
  | 'slider'
  | 'parabola'
  | 'ellipse'
  | 'hyperbola'
  | 'text';

export type ThemeMode = 'light' | 'dark';

export interface UIStoreState {
  activeTool: ActiveTool;
  selectedId: ObjectId | null;
  selectedIds: ObjectId[];
  theme: ThemeMode;
  locale: Locale;
  explorerOpen: boolean;
  inspectorOpen: boolean;

  circleRadiusInput: number;
  regularSidesInput: number;
  regularOrientationInput: RegularPolygonOrientation;
  textInput: string;
  rotateAngleInput: string;
  dilateFactorInput: string;

  toolStepHintOverride: string | null;
  canFinishPolygon: boolean;
  hasInProgressStep: boolean;
  invalidFeedback: string | null;
  pendingDeleteId: ObjectId | null;

  setActiveTool: (tool: ActiveTool) => void;
  setSelectedId: (id: ObjectId | null) => void;
  toggleSelectedId: (id: ObjectId) => void;
  setSelectedIds: (ids: ObjectId[]) => void;
  clearSelection: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  setExplorerOpen: (open: boolean) => void;
  toggleExplorer: () => void;
  setInspectorOpen: (open: boolean) => void;
  toggleInspector: () => void;

  setCircleRadiusInput: (r: number) => void;
  setRegularSidesInput: (n: number) => void;
  setRegularOrientationInput: (o: RegularPolygonOrientation) => void;
  setTextInput: (text: string) => void;
  setRotateAngleInput: (expr: string) => void;
  setDilateFactorInput: (expr: string) => void;

  setToolStepState: (state: {
    hint: string | null;
    canFinishPolygon: boolean;
    hasInProgressStep: boolean;
  }) => void;
  setInvalidFeedback: (msg: string | null) => void;
  setPendingDeleteId: (id: ObjectId | null) => void;
}

const isNarrowInitial = () =>
  typeof window !== 'undefined' && window.innerWidth < 1024;

export const useUIStore = create<UIStoreState>((set) => ({
  activeTool: 'select',
  selectedId: null,
  selectedIds: [],
  theme: 'light',
  locale: 'th',
  explorerOpen: !isNarrowInitial(),
  inspectorOpen: !isNarrowInitial(),

  circleRadiusInput: 3,
  regularSidesInput: 5,
  regularOrientationInput: 'ccw',
  textInput: 'ข้อความ',
  rotateAngleInput: '45°',
  dilateFactorInput: '2',

  toolStepHintOverride: null,
  canFinishPolygon: false,
  hasInProgressStep: false,
  invalidFeedback: null,
  pendingDeleteId: null,

  setActiveTool: (activeTool) =>
    set({
      activeTool,
      toolStepHintOverride: null,
      canFinishPolygon: false,
      hasInProgressStep: false,
      invalidFeedback: null,
    }),
  setSelectedId: (selectedId) =>
    set({ selectedId, selectedIds: selectedId ? [selectedId] : [] }),
  toggleSelectedId: (id) =>
    set((s) => {
      const exists = s.selectedIds.includes(id);
      const next = exists ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id];
      return {
        selectedIds: next,
        selectedId: next.length > 0 ? next[next.length - 1]! : null,
      };
    }),
  setSelectedIds: (ids) => {
    const unique = Array.from(new Set(ids));
    set({
      selectedIds: unique,
      selectedId: unique.length > 0 ? unique[unique.length - 1]! : null,
    });
  },
  clearSelection: () => set({ selectedId: null, selectedIds: [] }),
  setTheme: (theme) => set({ theme }),
  toggleTheme: () => set((s) => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),
  setLocale: (locale) => set({ locale }),
  toggleLocale: () => set((s) => ({ locale: s.locale === 'th' ? 'en' : 'th' })),
  setExplorerOpen: (explorerOpen) => set({ explorerOpen }),
  toggleExplorer: () => set((s) => ({ explorerOpen: !s.explorerOpen })),
  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
  toggleInspector: () => set((s) => ({ inspectorOpen: !s.inspectorOpen })),

  setCircleRadiusInput: (circleRadiusInput) => set({ circleRadiusInput }),
  setRegularSidesInput: (regularSidesInput) => set({ regularSidesInput }),
  setRegularOrientationInput: (regularOrientationInput) => set({ regularOrientationInput }),
  setTextInput: (textInput) => set({ textInput }),
  setRotateAngleInput: (rotateAngleInput) => set({ rotateAngleInput }),
  setDilateFactorInput: (dilateFactorInput) => set({ dilateFactorInput }),

  setToolStepState: ({ hint, canFinishPolygon, hasInProgressStep }) =>
    set({ toolStepHintOverride: hint, canFinishPolygon, hasInProgressStep }),
  setInvalidFeedback: (invalidFeedback) => set({ invalidFeedback }),
  setPendingDeleteId: (pendingDeleteId) => set({ pendingDeleteId }),
}));
