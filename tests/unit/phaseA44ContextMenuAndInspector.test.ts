import { afterEach, describe, expect, test } from 'vitest';
import {
  clampContextMenuPosition,
  supportsObjectLabel,
} from '../../src/components/ObjectContextMenu';
import { useDocumentStore } from '../../src/stores/documentStore';
import { useUIStore } from '../../src/stores/uiStore';

afterEach(() => {
  useUIStore.setState({
    presentationMode: false,
    contextMenu: null,
    selectedId: null,
    selectedIds: [],
    activeWorkspace: 'geometry',
    inspectorOpen: false,
    workspaceLayouts: {
      geometry: { explorerOpen: true, inspectorOpen: false },
      deck: { explorerOpen: true, inspectorOpen: false },
    },
  });
  useDocumentStore.getState().resetDocument('th');
});

describe('Phase A4.4 — Object Context Menu & On-Demand Properties Inspector', () => {
  test('supportsObjectLabel filters applicable object kinds accurately', () => {
    expect(supportsObjectLabel('free_point')).toBe(true);
    expect(supportsObjectLabel('segment_two_points')).toBe(true);
    expect(supportsObjectLabel('circle_center_point')).toBe(true);
    expect(supportsObjectLabel('polygon')).toBe(true);
    expect(supportsObjectLabel('circular_arc')).toBe(true);
    expect(supportsObjectLabel('circular_sector')).toBe(true);
    expect(supportsObjectLabel('function_plot')).toBe(true);
    expect(supportsObjectLabel('measurement')).toBe(true);

    expect(supportsObjectLabel('text_annotation')).toBe(false);
    expect(supportsObjectLabel('numeric_slider')).toBe(false);
    expect(supportsObjectLabel('numeric_expression')).toBe(false);
    expect(supportsObjectLabel('right_angle_marker')).toBe(false);
  });

  test('clampContextMenuPosition keeps menu inside viewport bounds', () => {
    const inside = clampContextMenuPosition(120, 200, 1280, 800);
    expect(inside).toEqual({ left: 120, top: 200 });

    const bottomRight = clampContextMenuPosition(1260, 790, 1280, 800, 232, 264);
    expect(bottomRight.left).toBeLessThanOrEqual(1280 - 232 - 10);
    expect(bottomRight.top).toBeLessThanOrEqual(800 - 264 - 10);

    const negative = clampContextMenuPosition(-50, -20, 1280, 800);
    expect(negative.left).toBe(10);
    expect(negative.top).toBe(10);
  });

  test('On-demand Inspector never auto-opens on selection and Presentation Mode blocks context menu & inspector', () => {
    const pt = useDocumentStore.getState().createFreePoint(1, 2, 'A');

    useUIStore.getState().setSelectedId(pt.id);
    expect(useUIStore.getState().inspectorOpen).toBe(false);

    // Open context menu normally in edit mode
    useUIStore.getState().openContextMenu({ objectId: pt.id, x: 100, y: 100, source: 'canvas' });
    expect(useUIStore.getState().contextMenu?.objectId).toBe(pt.id);

    // Entering Presentation Mode closes context menu and blocks reopening context menu or inspector
    useUIStore.getState().setPresentationMode(true);
    expect(useUIStore.getState().contextMenu).toBeNull();

    useUIStore.getState().openContextMenu({ objectId: pt.id, x: 100, y: 100, source: 'canvas' });
    expect(useUIStore.getState().contextMenu).toBeNull();

    useUIStore.getState().setInspectorOpen(true);
    expect(useUIStore.getState().inspectorOpen).toBe(false);
  });

  test('Context menu operations (visibility, label visibility, rename, delete) integrate cleanly with Undo/Redo', () => {
    const pt = useDocumentStore.getState().createFreePoint(2, 3, 'A');
    const docStore = useDocumentStore.getState;

    // Toggle object visibility + Undo
    docStore().setObjectVisibility(pt.id, false);
    expect(docStore().document.objects[pt.id]?.visible).toBe(false);
    docStore().undo();
    expect(docStore().document.objects[pt.id]?.visible).toBe(true);
    docStore().redo();
    expect(docStore().document.objects[pt.id]?.visible).toBe(false);

    // Restore visibility & toggle label visibility + Undo
    docStore().setObjectVisibility(pt.id, true);
    docStore().updatePointStyle(pt.id, { labelVisible: false });
    expect(docStore().document.objects[pt.id]?.style.labelVisible).toBe(false);
    docStore().undo();
    expect(docStore().document.objects[pt.id]?.style.labelVisible).toBe(true);

    // Rename + Undo
    docStore().renameObject(pt.id, 'P_0');
    expect(docStore().document.objects[pt.id]?.name).toBe('P_0');
    docStore().undo();
    expect(docStore().document.objects[pt.id]?.name).toBe('A');

    // Delete + Undo
    docStore().deleteObject(pt.id);
    expect(docStore().document.objects[pt.id]).toBeUndefined();
    docStore().undo();
    expect(docStore().document.objects[pt.id]?.name).toBe('A');
  });
});
