import { beforeEach, describe, expect, it } from 'vitest';
import {
  getDependencyGraph,
  invalidateDependencyGraph,
} from '../../src/geometry/dependencies/dependencyGraph';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { JSXGraphAdapter } from '../../src/geometry/adapters/jsxgraph/JSXGraphAdapter';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { useDocumentStore } from '../../src/stores/documentStore';

describe('Subphase 3A: Phase 2 Hardening — Graph Cache, Evaluator-Renderer Parity & Hit Safety', () => {
  beforeEach(() => {
    useDocumentStore.getState().resetDocument('en');
  });

  it('A2: WeakMap dependency graph cache never becomes stale across mutations, undo, redo, or explicit invalidation', () => {
    const store = useDocumentStore.getState();
    const doc0 = store.document;
    const g0 = getDependencyGraph(doc0);
    expect(g0.getTopologicalOrder()).toEqual([]);

    // Creating an object creates a new immutable document reference -> new graph instance
    const pA = store.createFreePoint(0, 0);
    const doc1 = useDocumentStore.getState().document;
    expect(doc1).not.toBe(doc0);
    const g1 = getDependencyGraph(doc1);
    expect(g1).not.toBe(g0);
    expect(g1.getTopologicalOrder()).toEqual([pA.id]);

    // Undo produces a fresh document reference with empty graph
    useDocumentStore.getState().undo();
    const doc2 = useDocumentStore.getState().document;
    const g2 = getDependencyGraph(doc2);
    expect(g2.getTopologicalOrder()).toEqual([]);

    // Redo restores the graph accurately
    useDocumentStore.getState().redo();
    const doc3 = useDocumentStore.getState().document;
    const g3 = getDependencyGraph(doc3);
    expect(g3.getTopologicalOrder()).toEqual([pA.id]);

    // Explicit invalidation forces recomputation even for the same reference
    invalidateDependencyGraph(doc3);
    const g3Fresh = getDependencyGraph(doc3);
    expect(g3Fresh).not.toBe(g3);
    expect(g3Fresh.getTopologicalOrder()).toEqual([pA.id]);
  });

  it('A3: JSXGraphAdapter hides undefined/degenerate objects and refuses hit-testing hidden or undefined geometry', () => {
    const container = document.createElement('div');
    container.style.width = '800px';
    container.style.height = '600px';
    document.body.appendChild(container);

    let lastEvals: Record<string, { status: string }> = {};
    const adapter = new JSXGraphAdapter({
      onBoardClick: () => {},
      onSelectObject: () => {},
      onHoverObject: () => {},
      onDragMove: () => {},
      onDragEndFree: () => {},
      onDragEndConstrained: () => {},
      onDragCancel: () => {},
      onPointerMove: () => {},
      onEvaluationsUpdated: (ev) => {
        lastEvals = ev;
      },
      onViewportChange: () => {},
    });

    const doc = DEMO_PROJECTS[2]!.build(); // Triangle + 3-point circumcircle
    adapter.mount(container, doc, 'light');

    // Valid state: circumcircle c3 is defined and hit-testable on its circumference
    expect(lastEvals.c3?.status).toBe('defined');
    const evValid = evaluateDocument(doc);
    const c3 = evValid.get('c3');
    expect(c3?.status).toBe('defined');
    if (c3 && c3.kind === 'circle_three_points' && c3.center && c3.radius) {
      const hitOnCircle = adapter.hitTestWorld([c3.center[0] + c3.radius, c3.center[1]], false);
      expect(hitOnCircle).toBe('c3');
    }

    // Move pA onto exact midpoint of pB(4,-2) and pC(1,3) -> collinear -> c3 becomes degenerate
    const degDoc = structuredClone(doc);
    const pA = degDoc.objects.pA;
    if (pA && pA.kind === 'free_point') {
      pA.x = 2.5;
      pA.y = 0.5;
    }
    adapter.syncDocument(degDoc, null);
    expect(lastEvals.c3?.status).toBe('degenerate');

    // Degenerate circle must NOT be selectable by hitTestWorld
    if (c3 && c3.kind === 'circle_three_points' && c3.center && c3.radius) {
      const hitDeg = adapter.hitTestWorld([c3.center[0] + c3.radius, c3.center[1]], false);
      expect(hitDeg).not.toBe('c3');
    }

    // Hidden point must NOT be selectable by hitTestWorld
    const hiddenDoc = structuredClone(doc);
    hiddenDoc.objects.pA!.visible = false;
    adapter.syncDocument(hiddenDoc, null);
    expect(adapter.hitTestWorld([-3, -1], false)).not.toBe('pA');

    adapter.dispose();
    document.body.removeChild(container);
  });
});
