import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { useDocumentStore } from '../../src/stores/documentStore';

describe('Subphase 8A: Phase 7 Hardening — Dynamic Annotation {{expr}} Rename, Undo/Redo & Recovery', () => {
  it('A4: atomically remaps dynamic {{expr}} text annotations when a referenced measurement is renamed, and restores on undo/redo', () => {
    const demo = DEMO_PROJECTS.find((d) => d.id === 'demo-p6-pythagorean')!;
    const store = useDocumentStore.getState();
    store.loadDocument(demo.build());

    // Initial state: measurement dBC is named "c", text annotation txtFormula references {{c}}
    const ev0 = evaluateDocument(useDocumentStore.getState().document);
    const lbl0 = ev0.get('txtFormula');
    expect(lbl0?.status === 'defined' && lbl0.kind === 'text_annotation' ? lbl0.text : '').toContain('7.50');

    // Rename measurement "c" -> "hyp"
    const ok = useDocumentStore.getState().renameObject('dBC', 'hyp');
    expect(ok).toBe(true);

    const docAfter = useDocumentStore.getState().document;
    const txtAfter = docAfter.objects['txtFormula'];
    expect(txtAfter?.kind === 'text_annotation' ? txtAfter.text : '').toContain('{{hyp}}');
    expect(txtAfter?.kind === 'text_annotation' ? txtAfter.text : '').not.toContain('{{c}}');

    // Evaluated label still resolves accurately to 7.50 (no '?' broken reference)
    const ev1 = evaluateDocument(docAfter);
    const lbl1 = ev1.get('txtFormula');
    expect(lbl1?.status === 'defined' && lbl1.kind === 'text_annotation' ? lbl1.text : '').toContain('7.50');
    expect(lbl1?.status === 'defined' && lbl1.kind === 'text_annotation' ? lbl1.text : '').not.toContain('?');

    // Undo restores both measurement name "c" and {{c}} atomically in one step
    useDocumentStore.getState().undo();
    const docUndo = useDocumentStore.getState().document;
    expect(docUndo.objects['dBC']?.name).toBe('c');
    expect(docUndo.objects['txtFormula']?.kind === 'text_annotation' ? docUndo.objects['txtFormula'].text : '').toContain('{{c}}');

    // Redo re-applies "hyp" and {{hyp}} atomically
    useDocumentStore.getState().redo();
    const docRedo = useDocumentStore.getState().document;
    expect(docRedo.objects['dBC']?.name).toBe('hyp');
    expect(docRedo.objects['txtFormula']?.kind === 'text_annotation' ? docRedo.objects['txtFormula'].text : '').toContain('{{hyp}}');
  });

  it('A4: propagates undefined state cleanly to dynamic labels and recovers when parent geometry recovers', () => {
    const demo = DEMO_PROJECTS.find((d) => d.id === 'demo-p6-pythagorean')!;
    const doc = demo.build();
    // Delete referenced measurement dBC -> dynamic label safely shows '?' instead of crashing
    const broken = structuredClone(doc);
    delete broken.objects['dBC'];
    broken.constructionOrder = broken.constructionOrder.filter((id) => id !== 'dBC');
    const evBroken = evaluateDocument(broken);
    const lblBroken = evBroken.get('txtFormula');
    expect(lblBroken?.status === 'defined' && lblBroken.kind === 'text_annotation' ? lblBroken.text : '').toContain('?');

    // Original document recovers cleanly
    const evOk = evaluateDocument(doc);
    const lblOk = evOk.get('txtFormula');
    expect(lblOk?.status === 'defined' && lblOk.kind === 'text_annotation' ? lblOk.text : '').toContain('7.50');
  });
});
