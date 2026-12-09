import { beforeEach, describe, expect, it } from 'vitest';
import {
  generateNextPointName,
  parseDocument,
  serializeDocument,
} from '../../src/geometry/model/document';
import { useDocumentStore } from '../../src/stores/documentStore';
import { useRuntimeStore } from '../../src/stores/runtimeStore';
import { useUIStore } from '../../src/stores/uiStore';

describe('GeometryDocument, Stores & Transactional Drag Commands', () => {
  beforeEach(() => {
    useDocumentStore.getState().resetDocument('th');
    useRuntimeStore.getState().resetRuntime();
    useUIStore.setState({
      activeTool: 'select',
      selectedId: null,
      theme: 'light',
      locale: 'th',
    });
  });

  it('creates free points with stable IDs and automatic sequential names', () => {
    const pA = useDocumentStore.getState().createFreePoint(1, 2);
    const pB = useDocumentStore.getState().createFreePoint(-3, 4);

    expect(pA.name).toBe('A');
    expect(pB.name).toBe('B');
    expect(pA.id).not.toBe(pB.id);

    const doc = useDocumentStore.getState().document;
    expect(doc.constructionOrder).toEqual([pA.id, pB.id]);
    const storedA = doc.objects[pA.id];
    expect(storedA?.kind).toBe('free_point');
    if (storedA?.kind === 'free_point') {
      expect(storedA.x).toBe(1);
      expect(storedA.y).toBe(2);
    }
  });

  it('preserves stable ID across renames and generates next name without collisions', () => {
    const pA = useDocumentStore.getState().createFreePoint(0, 0);
    const renamed = useDocumentStore.getState().renameObject(pA.id, 'P_0');
    expect(renamed).toBe(true);

    const updated = useDocumentStore.getState().document.objects[pA.id];
    expect(updated?.id).toBe(pA.id);
    expect(updated?.name).toBe('P_0');

    expect(generateNextPointName(['A', 'B', 'C'])).toBe('D');
    const all26 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    expect(generateNextPointName(all26)).toBe('A_1');
  });

  it('serializes and parses GeometryDocument cleanly with Zod validation', () => {
    useDocumentStore.getState().createFreePoint(2.5, -1.25);
    const doc = useDocumentStore.getState().document;

    const json = serializeDocument(doc);
    const restored = parseDocument(json);
    expect(restored).toEqual(doc);

    expect(() => parseDocument('{"schemaVersion": 999}')).toThrow();
  });

  it('commits a single MovePointCommand transaction and ignores no-op drags', () => {
    const p = useDocumentStore.getState().createFreePoint(1, 1);
    expect(useDocumentStore.getState().undoStack).toHaveLength(1);

    // Simulate transient drag frames in runtimeStore (must NOT touch documentStore or undoStack)
    useRuntimeStore.getState().setDragging(p.id, [1.5, 1.5]);
    useRuntimeStore.getState().setDragging(p.id, [2.0, 2.5]);
    useRuntimeStore.getState().setDragging(p.id, [3.0, 4.0]);

    const pBefore = useDocumentStore.getState().document.objects[p.id];
    expect(pBefore?.kind === 'free_point' ? pBefore.x : null).toBe(1);
    expect(useDocumentStore.getState().undoStack).toHaveLength(1);

    // No-op drag must produce 0 history transactions
    const noopCommitted = useDocumentStore.getState().commitMovePoint(p.id, [1, 1], [1 + 1e-13, 1]);
    expect(noopCommitted).toBe(false);
    expect(useDocumentStore.getState().undoStack).toHaveLength(1);

    // Real drag completion produces exactly 1 history transaction
    const committed = useDocumentStore.getState().commitMovePoint(p.id, [1, 1], [3.0, 4.0]);
    expect(committed).toBe(true);
    expect(useDocumentStore.getState().undoStack).toHaveLength(2);
    const pAfter = useDocumentStore.getState().document.objects[p.id];
    expect(pAfter?.kind === 'free_point' ? [pAfter.x, pAfter.y] : null).toEqual([3.0, 4.0]);

    // Undo restores original coordinates; Redo reapplies moved coordinates
    expect(useDocumentStore.getState().undo()).toBe(true);
    const pUndo = useDocumentStore.getState().document.objects[p.id];
    expect(pUndo?.kind === 'free_point' ? [pUndo.x, pUndo.y] : null).toEqual([1, 1]);

    expect(useDocumentStore.getState().redo()).toBe(true);
    const pRedo = useDocumentStore.getState().document.objects[p.id];
    expect(pRedo?.kind === 'free_point' ? [pRedo.x, pRedo.y] : null).toEqual([3.0, 4.0]);
  });

  it('supports visibility, style updates, and undoable deletion', () => {
    const p = useDocumentStore.getState().createFreePoint(2, 3);
    useDocumentStore.getState().setObjectVisibility(p.id, false);
    expect(useDocumentStore.getState().document.objects[p.id]?.visible).toBe(false);

    useDocumentStore.getState().updatePointStyle(p.id, { fillColor: '#e11d48', pointSize: 7 });
    expect(useDocumentStore.getState().document.objects[p.id]?.style.fillColor).toBe('#e11d48');
    expect(useDocumentStore.getState().document.objects[p.id]?.style.pointSize).toBe(7);

    useDocumentStore.getState().deleteObject(p.id);
    expect(useDocumentStore.getState().document.objects[p.id]).toBeUndefined();

    useDocumentStore.getState().undo();
    expect(useDocumentStore.getState().document.objects[p.id]?.name).toBe('A');
  });
});
