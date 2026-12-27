import { create } from 'zustand';
import type { Locale } from '../i18n/messages';
import type { GeoObjectDefinition, ObjectId, RegularPolygonOrientation } from '../geometry/model/document';

export type ActiveTool =
  | 'select'
  | 'point'
  | 'point_on_object'
  | 'intersect'
  | 'midpoint'
  | 'projection'
  | 'line'
  | 'segment'
  | 'segment_given_length'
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
  | 'compass'
  | 'semicircle'
  | 'circular_arc'
  | 'circumcircular_arc'
  | 'circular_sector'
  | 'circumcircular_sector'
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
  | 'angle_given_size'
  | 'area'
  | 'perimeter'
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
  | 'general_conic'
  | 'conic_five_points'
  | 'parabola_four_points'
  | 'polar_curve'
  | 'implicit_curve'
  | 'inequality_region'
  | 'right_angle_marker'
  | 'equal_length_marker'
  | 'equal_angle_marker'
  | 'parallel_marker'
  | 'text';

export type ThemeMode = 'light' | 'dark';
export type WorkspaceMode = 'geometry' | 'deck';
export type UnifiedSaveTargetScope = 'active' | 'geometry_snapshot';
export type GuardTargetScope = 'active_geometry' | 'active_deck' | 'geometry_snapshot';

export interface PendingGuardAction {
  label: string;
  detail?: string;
  requestId?: number;
  targetScope?: GuardTargetScope;
  returnFocusSelector?: string;
  returnFocusFallbackSelector?: string;
  onDiscard: () => void;
  onCancel?: () => void;
  /** Optional transactional save handler (e.g. ExampleLauncher). Legacy callers omit this. */
  onSave?: () => Promise<void> | void;
}

export interface ObjectContextMenuState {
  objectId: ObjectId;
  x: number;
  y: number;
  source: 'canvas' | 'explorer';
}

export type PendingToolParamRequest =
  | {
      kind: 'circle_center_radius';
      centerId: ObjectId;
      centerName: string;
      stagedPoints: GeoObjectDefinition[];
      initialExpr: string;
    }
  | {
      kind: 'regular_polygon';
      p1Id: ObjectId;
      p2Id: ObjectId;
      p1Name: string;
      p2Name: string;
      stagedPoints: GeoObjectDefinition[];
      initialSides: number;
      initialOrientation: RegularPolygonOrientation;
    }
  | {
      kind: 'rotate';
      targetId: ObjectId;
      targetName: string;
      centerId: ObjectId;
      centerName: string;
      initialExpr: string;
    }
  | {
      kind: 'dilate';
      targetId: ObjectId;
      targetName: string;
      centerId: ObjectId;
      centerName: string;
      initialExpr: string;
    }
  | {
      kind: 'angle_given_size';
      armId: ObjectId;
      armName: string;
      vertexId: ObjectId;
      vertexName: string;
      stagedPoints: GeoObjectDefinition[];
      initialExpr: string;
    }
  | {
      kind: 'segment_given_length';
      startId: ObjectId;
      startName: string;
      stagedPoints: GeoObjectDefinition[];
      initialExpr: string;
    };

export interface WorkspaceLayoutPref {
  explorerOpen: boolean;
  inspectorOpen: boolean;
}

const LAYOUT_STORAGE_KEY = 'thaigeo-workspace-layout-v1';

function defaultWorkspaceLayouts(): Record<WorkspaceMode, WorkspaceLayoutPref> {
  const narrow = typeof window !== 'undefined' && window.innerWidth < 1024;
  return {
    geometry: {
      explorerOpen: !narrow,
      inspectorOpen: false,
    },
    deck: {
      explorerOpen: !narrow,
      inspectorOpen: false,
    },
  };
}

function loadWorkspaceLayouts(): Record<WorkspaceMode, WorkspaceLayoutPref> {
  const fallback = defaultWorkspaceLayouts();
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Record<WorkspaceMode, Partial<WorkspaceLayoutPref>>>;
    return {
      geometry: { ...fallback.geometry, ...(parsed.geometry ?? {}) },
      deck: { ...fallback.deck, ...(parsed.deck ?? {}) },
    };
  } catch {
    return fallback;
  }
}

function persistWorkspaceLayouts(layouts: Record<WorkspaceMode, WorkspaceLayoutPref>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layouts));
  } catch {
    // Ignore storage quota errors
  }
}

export interface UIStoreState {
  activeTool: ActiveTool;
  selectedId: ObjectId | null;
  selectedIds: ObjectId[];
  theme: ThemeMode;
  locale: Locale;
  explorerOpen: boolean;
  inspectorOpen: boolean;
  workspaceLayouts: Record<WorkspaceMode, WorkspaceLayoutPref>;
  contextMenu: ObjectContextMenuState | null;

  circleRadiusInput: number;
  regularSidesInput: number;
  regularOrientationInput: RegularPolygonOrientation;
  textInput: string;
  textContentTypeInput: 'plain' | 'latex' | 'mixed';
  markerCountInput: 1 | 2 | 3;
  rotateAngleInput: string;
  dilateFactorInput: string;

  activeWorkspace: WorkspaceMode;
  unifiedSaveOpen: boolean;
  unifiedSaveMode: 'save' | 'save_as';
  unifiedSaveTargetScope: UnifiedSaveTargetScope;
  unifiedSaveRequestId: number | null;
  unifiedSaveReturnFocusSelector: string | null;
  unifiedSaveReturnFocusFallbackSelector: string | null;
  autosaveSuspended: boolean;
  pendingGuardAction: PendingGuardAction | null;
  batchImportOpen: boolean;
  protocolOpen: boolean;
  exportDialogOpen: boolean;
  helpOpen: boolean;
  presentationMode: boolean;
  hideAuxiliaryInPresentation: boolean;
  playbackVisibleIds: ReadonlySet<ObjectId> | null;

  toolStepHintOverride: string | null;
  canFinishPolygon: boolean;
  hasInProgressStep: boolean;
  invalidFeedback: string | null;
  pendingDeleteId: ObjectId | null;
  pendingDeleteIds: ObjectId[] | null;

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
  openContextMenu: (menu: ObjectContextMenuState) => void;
  closeContextMenu: () => void;

  setCircleRadiusInput: (r: number) => void;
  setRegularSidesInput: (n: number) => void;
  setRegularOrientationInput: (o: RegularPolygonOrientation) => void;
  setTextInput: (text: string) => void;
  setTextContentTypeInput: (ct: 'plain' | 'latex' | 'mixed') => void;
  setMarkerCountInput: (count: 1 | 2 | 3) => void;
  setRotateAngleInput: (expr: string) => void;
  setDilateFactorInput: (expr: string) => void;
  setActiveWorkspace: (ws: WorkspaceMode) => void;
  setUnifiedSaveOpen: (open: boolean) => void;
  openUnifiedSave: (
    mode?: 'save' | 'save_as',
    opts?: {
      targetScope?: UnifiedSaveTargetScope;
      requestId?: number | null;
      returnFocusSelector?: string | null;
      returnFocusFallbackSelector?: string | null;
    }
  ) => void;
  setAutosaveSuspended: (suspended: boolean) => void;
  setPendingGuardAction: (action: PendingGuardAction | null) => void;
  setBatchImportOpen: (open: boolean) => void;
  setProtocolOpen: (open: boolean) => void;
  setExportDialogOpen: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  setPresentationMode: (on: boolean) => void;
  setHideAuxiliaryInPresentation: (hide: boolean) => void;
  setPlaybackVisibleIds: (ids: ReadonlySet<ObjectId> | null) => void;

  setToolStepState: (state: {
    hint: string | null;
    canFinishPolygon: boolean;
    hasInProgressStep: boolean;
  }) => void;
  setInvalidFeedback: (msg: string | null) => void;
  setPendingDeleteId: (id: ObjectId | null) => void;
  setPendingDeleteIds: (ids: ObjectId[] | null) => void;
  pendingToolParam: PendingToolParamRequest | null;
  setPendingToolParam: (req: PendingToolParamRequest | null) => void;
  pickingCircleRadiusForCenter: {
    centerId: ObjectId;
    centerName: string;
    stagedPoints: GeoObjectDefinition[];
  } | null;
  setPickingCircleRadiusForCenter: (
    val: {
      centerId: ObjectId;
      centerName: string;
      stagedPoints: GeoObjectDefinition[];
    } | null
  ) => void;
}

const initialLayouts = loadWorkspaceLayouts();

export const useUIStore = create<UIStoreState>((set) => ({
  activeTool: 'select',
  selectedId: null,
  selectedIds: [],
  theme: 'light',
  locale: 'th',
  explorerOpen: initialLayouts.geometry.explorerOpen,
  inspectorOpen: initialLayouts.geometry.inspectorOpen,
  workspaceLayouts: initialLayouts,
  contextMenu: null,
  pendingToolParam: null,
  pickingCircleRadiusForCenter: null,

  circleRadiusInput: 3,
  regularSidesInput: 5,
  regularOrientationInput: 'ccw',
  textInput: 'ข้อความ',
  textContentTypeInput: 'mixed',
  markerCountInput: 1,
  rotateAngleInput: '45°',
  dilateFactorInput: '2',
  activeWorkspace: 'geometry',
  unifiedSaveOpen: false,
  unifiedSaveMode: 'save',
  unifiedSaveTargetScope: 'active',
  unifiedSaveRequestId: null,
  unifiedSaveReturnFocusSelector: null,
  unifiedSaveReturnFocusFallbackSelector: null,
  autosaveSuspended: false,
  pendingGuardAction: null,
  batchImportOpen: false,
  protocolOpen: false,
  exportDialogOpen: false,
  helpOpen: false,
  presentationMode: false,
  hideAuxiliaryInPresentation: false,
  playbackVisibleIds: null,

  toolStepHintOverride: null,
  canFinishPolygon: false,
  hasInProgressStep: false,
  invalidFeedback: null,
  pendingDeleteId: null,
  pendingDeleteIds: null,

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
  setExplorerOpen: (explorerOpen) =>
    set((s) => {
      const ws = s.activeWorkspace;
      const nextLayouts: Record<WorkspaceMode, WorkspaceLayoutPref> = {
        ...s.workspaceLayouts,
        [ws]: { ...s.workspaceLayouts[ws], explorerOpen },
      };
      persistWorkspaceLayouts(nextLayouts);
      return { explorerOpen, workspaceLayouts: nextLayouts };
    }),
  toggleExplorer: () =>
    set((s) => {
      const ws = s.activeWorkspace;
      const nextOpen = !s.explorerOpen;
      const nextLayouts: Record<WorkspaceMode, WorkspaceLayoutPref> = {
        ...s.workspaceLayouts,
        [ws]: { ...s.workspaceLayouts[ws], explorerOpen: nextOpen },
      };
      persistWorkspaceLayouts(nextLayouts);
      return { explorerOpen: nextOpen, workspaceLayouts: nextLayouts };
    }),
  setInspectorOpen: (inspectorOpen) =>
    set((s) => {
      if (inspectorOpen && s.presentationMode) {
        return {};
      }
      const ws = s.activeWorkspace;
      const nextLayouts: Record<WorkspaceMode, WorkspaceLayoutPref> = {
        ...s.workspaceLayouts,
        [ws]: {
          ...s.workspaceLayouts[ws],
          inspectorOpen,
        },
      };
      persistWorkspaceLayouts(nextLayouts);
      return { inspectorOpen, workspaceLayouts: nextLayouts };
    }),
  toggleInspector: () =>
    set((s) => {
      const nextOpen = !s.inspectorOpen;
      if (nextOpen && s.presentationMode) {
        return {};
      }
      const ws = s.activeWorkspace;
      const nextLayouts: Record<WorkspaceMode, WorkspaceLayoutPref> = {
        ...s.workspaceLayouts,
        [ws]: {
          ...s.workspaceLayouts[ws],
          inspectorOpen: nextOpen,
        },
      };
      persistWorkspaceLayouts(nextLayouts);
      return { inspectorOpen: nextOpen, workspaceLayouts: nextLayouts };
    }),
  openContextMenu: (contextMenu) =>
    set((s) => {
      if (s.presentationMode) return {};
      return { contextMenu };
    }),
  closeContextMenu: () => set({ contextMenu: null }),

  setCircleRadiusInput: (circleRadiusInput) => set({ circleRadiusInput }),
  setRegularSidesInput: (regularSidesInput) => set({ regularSidesInput }),
  setRegularOrientationInput: (regularOrientationInput) => set({ regularOrientationInput }),
  setTextInput: (textInput) => set({ textInput }),
  setTextContentTypeInput: (textContentTypeInput) => set({ textContentTypeInput }),
  setMarkerCountInput: (markerCountInput) => set({ markerCountInput }),
  setRotateAngleInput: (rotateAngleInput) => set({ rotateAngleInput }),
  setDilateFactorInput: (dilateFactorInput) => set({ dilateFactorInput }),
  setActiveWorkspace: (activeWorkspace) =>
    set((s) => {
      const targetLayout = s.workspaceLayouts[activeWorkspace];
      return {
        activeWorkspace,
        explorerOpen: targetLayout.explorerOpen,
        inspectorOpen: targetLayout.inspectorOpen,
        contextMenu: null,
  pendingToolParam: null,
  pickingCircleRadiusForCenter: null,
      };
    }),
  setUnifiedSaveOpen: (unifiedSaveOpen) =>
    set((s) => ({
      unifiedSaveOpen,
      ...(unifiedSaveOpen
        ? {}
        : {
            unifiedSaveTargetScope: 'active' as UnifiedSaveTargetScope,
            unifiedSaveRequestId: null,
            unifiedSaveReturnFocusSelector: null,
            unifiedSaveReturnFocusFallbackSelector: null,
          }),
      // Keep mode intact until next open
      unifiedSaveMode: s.unifiedSaveMode,
    })),
  openUnifiedSave: (mode = 'save', opts) =>
    set({
      unifiedSaveOpen: true,
      unifiedSaveMode: mode,
      unifiedSaveTargetScope: opts?.targetScope ?? 'active',
      unifiedSaveRequestId: opts?.requestId ?? null,
      unifiedSaveReturnFocusSelector: opts?.returnFocusSelector ?? null,
      unifiedSaveReturnFocusFallbackSelector: opts?.returnFocusFallbackSelector ?? null,
    }),
  setAutosaveSuspended: (autosaveSuspended) => set({ autosaveSuspended }),
  setPendingGuardAction: (pendingGuardAction) => set({ pendingGuardAction }),
  setBatchImportOpen: (batchImportOpen) => set({ batchImportOpen }),
  setProtocolOpen: (protocolOpen) => set({ protocolOpen }),
  setExportDialogOpen: (exportDialogOpen) => set({ exportDialogOpen }),
  setHelpOpen: (helpOpen) =>
    set((s) => ({ helpOpen: s.presentationMode ? false : helpOpen })),
  setPresentationMode: (presentationMode) =>
    set((s) => ({
      presentationMode,
      contextMenu: presentationMode ? null : s.contextMenu,
      helpOpen: presentationMode ? false : s.helpOpen,
    })),
  setHideAuxiliaryInPresentation: (hideAuxiliaryInPresentation) => set({ hideAuxiliaryInPresentation }),
  setPlaybackVisibleIds: (playbackVisibleIds) => set({ playbackVisibleIds }),

  setToolStepState: ({ hint, canFinishPolygon, hasInProgressStep }) =>
    set({ toolStepHintOverride: hint, canFinishPolygon, hasInProgressStep }),
  setInvalidFeedback: (invalidFeedback) => set({ invalidFeedback }),
  setPendingDeleteId: (pendingDeleteId) => set({ pendingDeleteId }),
  setPendingDeleteIds: (pendingDeleteIds) => set({ pendingDeleteIds }),
  setPendingToolParam: (pendingToolParam) => set({ pendingToolParam }),
  setPickingCircleRadiusForCenter: (pickingCircleRadiusForCenter) => set({ pickingCircleRadiusForCenter }),
}));
