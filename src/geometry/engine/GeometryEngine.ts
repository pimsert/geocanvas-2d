import type { BoundingBox, GeometryDocument, ObjectId } from '../model/document';
import type { ActiveTool, ThemeMode } from '../../stores/uiStore';

export interface EngineCallbacks {
  onCreateFreePoint: (x: number, y: number) => void;
  onSelectObject: (id: ObjectId | null) => void;
  onDragMove: (id: ObjectId, coords: readonly [number, number]) => void;
  onDragEnd: (id: ObjectId, from: readonly [number, number], to: readonly [number, number]) => void;
  onDragCancel: (id: ObjectId) => void;
  onPointerMove: (coords: readonly [number, number] | null) => void;
  onViewportChange: (bbox: BoundingBox, zoomPercent: number, axisScaleRatio: number) => void;
}

export interface GeometryEngine {
  mount(container: HTMLElement, initialDoc: GeometryDocument, theme: ThemeMode): void;
  dispose(): void;
  isMounted(): boolean;
  syncDocument(doc: GeometryDocument, selectedId: ObjectId | null): void;
  setActiveTool(tool: ActiveTool): void;
  setTheme(theme: ThemeMode): void;
  setAxesVisible(visible: boolean): void;
  setGridVisible(visible: boolean): void;
  zoomIn(): void;
  zoomOut(): void;
  resetViewport(): void;
  resize(): void;
  screenToWorld(clientX: number, clientY: number): readonly [number, number] | null;
  worldToScreen(worldX: number, worldY: number): readonly [number, number] | null;
  getRuntimeId(docId: ObjectId): string | undefined;
  getDocumentId(runtimeId: string): ObjectId | undefined;
  getRegisteredCount(): number;
}
