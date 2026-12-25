import type { GeometryEngine } from '../geometry/engine/GeometryEngine';
import { useRuntimeStore } from '../stores/runtimeStore';
import { useUIStore } from '../stores/uiStore';
import type { ToolController } from './toolController';

/**
 * Clears any in-progress construction state (staged points, previews, hints,
 * pending parameter dialog, segment-radius picking) without altering the
 * committed GeometryDocument or Undo history.
 */
export function clearConstructionSession(toolController: ToolController): void {
  toolController.cancel();
  useRuntimeStore.getState().setPreview(null);
  const ui = useUIStore.getState();
  ui.setPendingToolParam(null);
  ui.setPickingCircleRadiusForCenter(null);
  ui.setToolStepState({
    hint: null,
    canFinishPolygon: false,
    hasInProgressStep: false,
  });
  ui.setInvalidFeedback(null);
}

/**
 * Single authoritative cancellation + switch-to-Select/Move lifecycle used by
 * canvas right-click (when a construction tool is active) and Escape.
 * Synchronously updates ToolController, GeometryEngine, RuntimeStore, and UIStore
 * so the user can immediately drag objects on the very next pointer event
 * without creating stray objects or Undo transactions.
 */
export function cancelConstructionAndSwitchToSelect(
  toolController: ToolController,
  engine?: GeometryEngine | null
): void {
  clearConstructionSession(toolController);
  toolController.setTool('select');
  engine?.setActiveTool('select');
  const ui = useUIStore.getState();
  if (ui.contextMenu) {
    ui.closeContextMenu();
  }
  if (ui.activeTool !== 'select') {
    ui.setActiveTool('select');
  }
}
