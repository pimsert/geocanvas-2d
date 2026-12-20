import type { BoundingBox, GeometryDocument, ObjectId } from '../model/document';
import type { EvaluatedObject, TransientOverride, Vec2 } from '../evaluation/evaluator';
import type { ToolPreview } from '../../stores/runtimeStore';
import type { ActiveTool, ThemeMode } from '../../stores/uiStore';

export interface BoardClickModifiers {
  ctrlOrMeta?: boolean;
  shift?: boolean;
}

export interface EngineCallbacks {
  onBoardClick: (world: Vec2, hitObjectId: ObjectId | null, modifiers?: BoardClickModifiers) => void;
  onSelectObject: (id: ObjectId | null) => void;
  onHoverObject: (id: ObjectId | null) => void;
  onDragMove: (id: ObjectId, coords: Vec2, override: TransientOverride) => void;
  onDragEndFree: (id: ObjectId, from: Vec2, to: Vec2) => void;
  onDragEndConstrained: (
    id: ObjectId,
    fromParam: number,
    toParam: number,
    fromEdge?: number,
    toEdge?: number
  ) => void;
  onDragCancel: (id: ObjectId) => void;
  onPointerMove: (coords: Vec2 | null) => void;
  onEvaluationsUpdated: (evals: Record<ObjectId, EvaluatedObject>) => void;
  onViewportChange: (bbox: BoundingBox, zoomPercent: number, axisScaleRatio: number) => void;
}

export interface GeometryEngine {
  mount(container: HTMLElement, initialDoc: GeometryDocument, theme: ThemeMode): void;
  dispose(): void;
  isMounted(): boolean;
  syncDocument(
    doc: GeometryDocument,
    selectedId: ObjectId | null,
    selectedIds?: readonly ObjectId[]
  ): void;
  syncTransientOverrides(overrides: Record<ObjectId, TransientOverride>): void;
  setDisplayOverrides(opts: { playbackVisibleIds: ReadonlySet<ObjectId> | null; hideAuxiliary: boolean }): void;
  setActiveTool(tool: ActiveTool): void;
  setPreview(preview: ToolPreview | null): void;
  setTheme(theme: ThemeMode): void;
  setAxesVisible(visible: boolean): void;
  setGridVisible(visible: boolean): void;
  zoomIn(): void;
  zoomOut(): void;
  resetViewport(): void;
  setViewportBoundingBox(bbox: BoundingBox): void;
  resize(): void;
  screenToWorld(clientX: number, clientY: number): Vec2 | null;
  worldToScreen(worldX: number, worldY: number): Vec2 | null;
  hitTestWorld(world: Vec2, isTouch?: boolean): ObjectId | null;
  hitTestBoxWorld(minX: number, minY: number, maxX: number, maxY: number): ObjectId[];
  getRuntimeId(docId: ObjectId): string | undefined;
  getDocumentId(runtimeId: string): ObjectId | undefined;
  getRegisteredCount(): number;
}
