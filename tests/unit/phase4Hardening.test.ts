import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { parseDocument } from '../../src/geometry/model/document';
import { renameSymbolInExpression } from '../../src/mathematics/expressionEngine';
import { useDocumentStore } from '../../src/stores/documentStore';

describe('Subphase 5A: Phase 4 Hardening — Safe Rename Remapping & Persistence Readiness', () => {
  it('A2: token-aware symbol renaming preserves dependent expressions and respects parameter shadowing', () => {
    // Never corrupts substrings inside built-in functions (e.g. 'a' inside 'tan' or 'max')
    expect(renameSymbolInExpression('a*x^2 + tan(a) + max(a, 1)', 'a', 'alpha')).toBe(
      'alpha*x^2 + tan(alpha) + max(alpha, 1)'
    );
    // Respects shadowed function parameter x
    expect(renameSymbolInExpression('x^2 + a*x', 'x', 'x_new', new Set(['x']))).toBe('x^2 + a*x');

    // End-to-end store rename on Dynamic Quadratic Demo (a -> alpha)
    const quadDemo = DEMO_PROJECTS.find((d) => d.id === 'demo-p4-quadratic')!;
    useDocumentStore.getState().loadDocument(quadDemo.build());

    const beforeEval = evaluateDocument(useDocumentStore.getState().document);
    const beforeDelta = (beforeEval.get('disc') as { value?: number }).value;
    expect(beforeDelta).toBeCloseTo(8, 12);

    const renamed = useDocumentStore.getState().renameObject('sa', 'alpha');
    expect(renamed).toBe(true);

    const afterDoc = useDocumentStore.getState().document;
    expect(afterDoc.objects.sa?.name).toBe('alpha');
    expect(afterDoc.objects.fn?.kind === 'function_plot' && afterDoc.objects.fn.expression).toBe(
      'alpha*x^2 + b*x + c'
    );
    expect(
      afterDoc.objects.disc?.kind === 'numeric_expression' && afterDoc.objects.disc.expression
    ).toBe('b^2 - 4*alpha*c');

    const afterEval = evaluateDocument(afterDoc);
    expect((afterEval.get('disc') as { value?: number }).value).toBeCloseTo(8, 12);
    expect((afterEval.get('ptV') as { x?: number; y?: number }).x).toBeCloseTo(1, 12);
    expect((afterEval.get('ptV') as { x?: number; y?: number }).y).toBeCloseTo(-2, 12);

    // Single Undo atomically restores 'a' and all dependent expressions
    useDocumentStore.getState().undo();
    const reverted = useDocumentStore.getState().document;
    expect(reverted.objects.sa?.name).toBe('a');
    expect(reverted.objects.fn?.kind === 'function_plot' && reverted.objects.fn.expression).toBe(
      'a*x^2 + b*x + c'
    );
  });

  it('A3: all 20 demonstration documents round-trip through JSON serialization with identical evaluated values', () => {
    for (const demo of DEMO_PROJECTS) {
      const original = demo.build();
      const origEvals = evaluateDocument(original);

      const serialized = JSON.stringify(original);
      const restored = parseDocument(serialized);
      const restoredEvals = evaluateDocument(restored);

      expect(restored.schemaVersion).toBe(10);
      expect(restored.constructionOrder).toEqual(original.constructionOrder);

      for (const id of original.constructionOrder) {
        const e1 = origEvals.get(id);
        const e2 = restoredEvals.get(id);
        expect(e2?.status, `${demo.id}:${id}`).toBe(e1?.status);
        if (e1 && e2 && 'x' in e1 && 'x' in e2 && e1.x !== undefined && e2.x !== undefined) {
          expect(Math.abs(e1.x - e2.x)).toBeLessThan(1e-12);
          expect(Math.abs((e1.y ?? 0) - (e2.y ?? 0))).toBeLessThan(1e-12);
        }
        if (
          e1 &&
          e2 &&
          'value' in e1 &&
          'value' in e2 &&
          e1.value !== undefined &&
          e2.value !== undefined
        ) {
          expect(Math.abs(e1.value - e2.value)).toBeLessThan(1e-12);
        }
      }
    }
  });
});
