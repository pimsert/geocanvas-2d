import { afterEach, describe, expect, test } from 'vitest';
import { isUserLockedForBulkDelete } from '../../src/components/ObjectContextMenu';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import {
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_LINE_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_POLYGON_STYLE,
  type FreePointObject,
} from '../../src/geometry/model/document';
import {
  resolveObjectLabelColor,
} from '../../src/geometry/labels/labelEngine';
import { useDocumentStore } from '../../src/stores/documentStore';

afterEach(() => {
  useDocumentStore.getState().resetDocument('th');
});

describe('Phase A4.5 — Mathematical Label Editing, Default Match-Object Label Color & Bulk Selection', () => {
  test('new geometric objects default to labelColorMode: inherit_object and update label color dynamically with object color', () => {
    expect(DEFAULT_POINT_STYLE.labelColorMode).toBe('inherit_object');
    expect(DEFAULT_LINE_STYLE.labelColorMode).toBe('inherit_object');
    expect(DEFAULT_CIRCLE_STYLE.labelColorMode).toBe('inherit_object');
    expect(DEFAULT_POLYGON_STYLE.labelColorMode).toBe('inherit_object');

    const pt = useDocumentStore.getState().createFreePoint(0, 0, 'A');
    expect(pt.style.labelColorMode).toBe('inherit_object');
    expect(resolveObjectLabelColor(pt, { theme: 'light' })).toBe(pt.style.fillColor);

    // Changing point fillColor dynamically updates resolved label color
    useDocumentStore.getState().updatePointStyle(pt.id, { fillColor: '#e11d48' });
    const updated = useDocumentStore.getState().document.objects[pt.id]!;
    expect(resolveObjectLabelColor(updated, { theme: 'light' })).toBe('#e11d48');

    // Legacy object without labelColorMode keeps explicit labelColor or fallback contrast
    const legacyPt: FreePointObject = {
      ...pt,
      style: { ...pt.style, labelColorMode: undefined, labelColor: '#123456' },
    };
    expect(resolveObjectLabelColor(legacyPt, { theme: 'light' })).toBe('#123456');

    const legacyContrast: FreePointObject = {
      ...pt,
      style: { ...pt.style, labelColorMode: undefined, labelColor: undefined },
    };
    expect(resolveObjectLabelColor(legacyContrast, { theme: 'light' })).toBe('#0f172a');
  });

  test('editing Display Label keeps Reference Name, Object ID, and dependent commands like Midpoint(A, B) intact', () => {
    const docStore = useDocumentStore.getState;
    const ptA = docStore().createFreePoint(0, 0, 'A');
    const ptB = docStore().createFreePoint(4, 2, 'B');

    // Edit display label to LaTeX $A_1$ without touching Reference Name
    docStore().updatePointStyle(ptA.id, {
      labelMode: 'caption_latex',
      labelCaption: '$A_1$',
      labelVisible: true,
    });
    const objA = docStore().document.objects[ptA.id]!;
    expect(objA.name).toBe('A');
    expect(objA.style.labelCaption).toBe('$A_1$');

    // Command referencing A still resolves cleanly!
    const compiled = parseAndCompileCommand('M = Midpoint(A, B)', docStore().document);
    expect(compiled.ok).toBe(true);
    if (compiled.ok && compiled.created) {
      expect(compiled.created[0]?.parents).toEqual([ptA.id, ptB.id]);
    }

    // Undo reverts display label cleanly
    docStore().undo();
    expect(docStore().document.objects[ptA.id]?.style.labelCaption).toBeUndefined();
  });

  test('batchUpdateColor updates point fillColor & non-point strokeColor in a single Undo transaction and respects locked objects for bulk delete', () => {
    const docStore = useDocumentStore.getState;
    const ptA = docStore().createFreePoint(0, 0, 'A');
    const ptB = docStore().createFreePoint(3, 0, 'B');
    const segRes = parseAndCompileCommand('s = Segment(A, B)', docStore().document);
    expect(segRes.ok).toBe(true);
    if (segRes.ok && segRes.created) {
      docStore().commitBatchCreate(segRes.created, 'Create segment');
    }
    const segId = docStore().document.constructionOrder[2]!;
    const undoBefore = docStore().undoStack.length;

    // Single-transaction bulk color update
    const ok = docStore().batchUpdateColor([ptA.id, segId], '#059669');
    expect(ok).toBe(true);
    expect(docStore().undoStack.length).toBe(undoBefore + 1);

    const nextA = docStore().document.objects[ptA.id]!;
    const nextSeg = docStore().document.objects[segId]!;
    expect(nextA.style.fillColor).toBe('#059669');
    expect(nextA.style.strokeColor).toBe('#ffffff'); // point crisp border preserved!
    expect(nextSeg.style.strokeColor).toBe('#059669');
    expect(resolveObjectLabelColor(nextA, { theme: 'light' })).toBe('#059669');
    expect(resolveObjectLabelColor(nextSeg, { theme: 'light' })).toBe('#059669');

    // 1 Undo reverts BOTH objects at once
    docStore().undo();
    expect(docStore().document.objects[ptA.id]?.style.fillColor).toBe(DEFAULT_POINT_STYLE.fillColor);
    expect(docStore().document.objects[segId]?.style.strokeColor).not.toBe('#059669');

    // User-locked free_point is protected from bulk delete, while derived segment (locked: true) is still deletable
    docStore().setObjectLocked(ptA.id, true);
    expect(isUserLockedForBulkDelete(docStore().document.objects[ptA.id]!)).toBe(true);
    expect(isUserLockedForBulkDelete(docStore().document.objects[ptB.id]!)).toBe(false);
    expect(isUserLockedForBulkDelete(docStore().document.objects[segId]!)).toBe(false);
  });
});
