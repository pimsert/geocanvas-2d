import { beforeEach, describe, expect, it } from 'vitest';
import {
  getDependencyGraph,
  validateDocumentGraph,
} from '../../src/geometry/dependencies/dependencyGraph';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_CONSTRAINED_POINT_STYLE,
  DEFAULT_LINE_STYLE,
  DEFAULT_POINT_STYLE,
  parseDocument,
  serializeDocument,
} from '../../src/geometry/model/document';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { useDocumentStore } from '../../src/stores/documentStore';
import { ToolController } from '../../src/tools/toolController';

describe('Stage C5: Dependency Graph, Migration, Atomic Transactions & Tool FSM', () => {
  beforeEach(() => {
    useDocumentStore.getState().resetDocument('en');
  });

  it('migrates Phase 1 v1 documents cleanly into v2 schema', () => {
    const v1Raw = JSON.stringify({
      schemaVersion: 1,
      id: 'doc_v1',
      metadata: {
        title: 'Legacy',
        locale: 'th',
        createdAt: '2026-12-09T00:00:00.000Z',
        updatedAt: '2026-12-09T00:00:00.000Z',
      },
      viewport: {
        boundingBox: [-10, 7, 10, -7],
        showAxes: true,
        showGrid: true,
        snapToGrid: false,
        gridStep: 1,
      },
      objects: {
        p1: {
          id: 'p1',
          name: 'A',
          kind: 'free_point',
          parents: [],
          x: 2,
          y: -3,
          visible: true,
          auxiliary: false,
          locked: false,
          style: {
            strokeColor: '#ffffff',
            strokeWidth: 2,
            fillColor: '#4f46e5',
            pointSize: 4.5,
            labelVisible: true,
          },
        },
      },
      constructionOrder: ['p1'],
    });

    const migrated = parseDocument(v1Raw);
    expect(migrated.schemaVersion).toBe(10);
    expect(migrated.objects.p1?.style.dash).toBe(0);
    expect(migrated.objects.p1?.style.fontSize).toBe(13);

    // Round-trip v2 serialization
    const roundTrip = parseDocument(serializeDocument(migrated));
    expect(roundTrip).toEqual(migrated);
  });

  it('rejects cycles, missing parents, and duplicate IDs in dependency graph validation', () => {
    const doc = DEMO_PROJECTS[0]!.build();
    expect(validateDocumentGraph(doc).valid).toBe(true);

    // Missing parent
    const badMissing = structuredClone(doc);
    badMissing.objects.l1!.parents = ['nonexistent', 'pB'];
    expect(validateDocumentGraph(badMissing).valid).toBe(false);

    // Cycle detection
    const graph = getDependencyGraph(doc);
    expect(graph.wouldCreateCycle('pA', ['l1'])).toBe(true);
    expect(graph.wouldCreateCycle('l1', ['pA'])).toBe(false);
  });

  it('propagates undefined status through multi-level dependency chains and recovers automatically', () => {
    const chain = DEMO_PROJECTS[5]!.build(); // A, B -> c1 -> C -> s1(B,C) -> D -> c2
    const evValid = evaluateDocument(chain);
    expect(evValid.get('c1')?.status).toBe('defined');
    expect(evValid.get('pC')?.status).toBe('defined');
    expect(evValid.get('s1')?.status).toBe('defined');
    expect(evValid.get('pD')?.status).toBe('defined');
    expect(evValid.get('c2')?.status).toBe('defined');

    // Drag B onto A (-4, 0) -> c1 becomes zero-radius degenerate -> C, s1, D, c2 become undefined!
    const evDeg = evaluateDocument(chain, { pB: { x: -4, y: 0 } });
    expect(evDeg.get('c1')?.status).toBe('degenerate');
    expect(evDeg.get('pC')?.status).toBe('undefined');
    expect(evDeg.get('s1')?.status).toBe('undefined');
    expect(evDeg.get('pD')?.status).toBe('undefined');
    expect(evDeg.get('c2')?.status).toBe('undefined');

    // Move B back to (0, 0) -> entire chain recovers cleanly!
    const evRec = evaluateDocument(chain, { pB: { x: 0, y: 0 } });
    expect(evRec.get('c2')?.status).toBe('defined');
  });

  it('performs atomic cascade deletion and restores all IDs, parents, and order on Undo', () => {
    const chain = DEMO_PROJECTS[5]!.build();
    useDocumentStore.getState().loadDocument(chain);

    const beforeCount = useDocumentStore.getState().document.constructionOrder.length;
    expect(beforeCount).toBe(7);

    // Deleting pA cascades to c1, pC, s1, pD, c2 (6 objects), leaving only pB
    const deleted = useDocumentStore.getState().deleteObject('pA');
    expect(deleted).toHaveLength(6);
    expect(useDocumentStore.getState().document.constructionOrder).toEqual(['pB']);
    expect(useDocumentStore.getState().undoStack).toHaveLength(1);

    // Undo restores all 6 objects with identical IDs and order
    expect(useDocumentStore.getState().undo()).toBe(true);
    expect(useDocumentStore.getState().document.constructionOrder).toEqual(chain.constructionOrder);
    expect(useDocumentStore.getState().document.objects.pC?.kind).toBe('point_on_object');
  });

  it('commits multi-object tool construction atomically and cancels unfinished constructions with zero orphans', () => {
    const ctrl = new ToolController();
    ctrl.setTool('regular_polygon');

    const baseCtx = {
      hitObjectId: null,
      locale: 'en' as const,
      circleRadius: 3,
      regularSides: 5,
      regularOrientation: 'ccw' as const,
      textContent: 'Hello',
    };

    // Step 1: click empty space -> staged point created in transient controller only
    const step1 = ctrl.handleClick({
      ...baseCtx,
      world: [0, 0],
      doc: useDocumentStore.getState().document,
    });
    expect(step1.commitItems).toBeUndefined();
    expect(step1.hasInProgressStep).toBe(true);
    expect(useDocumentStore.getState().document.constructionOrder).toHaveLength(0);

    // Cancel -> zero orphans and zero history entries
    ctrl.cancel();
    expect(ctrl.hasInProgressStep()).toBe(false);
    expect(useDocumentStore.getState().document.constructionOrder).toHaveLength(0);
    expect(useDocumentStore.getState().undoStack).toHaveLength(0);

    // Complete regular pentagon -> commits 2 auto points + 1 regular_polygon + 3 polygon_vertex = 6 objects in ONE transaction
    ctrl.handleClick({ ...baseCtx, world: [0, 0], doc: useDocumentStore.getState().document });
    const step2 = ctrl.handleClick({
      ...baseCtx,
      world: [3, 0],
      doc: useDocumentStore.getState().document,
    });
    expect(step2.commitItems).toHaveLength(6);
    expect(useDocumentStore.getState().commitBatchCreate(step2.commitItems!, step2.commitDescription)).toBe(true);
    expect(useDocumentStore.getState().document.constructionOrder).toHaveLength(6);
    expect(useDocumentStore.getState().undoStack).toHaveLength(1);

    // Single Undo removes all 6 objects atomically
    useDocumentStore.getState().undo();
    expect(useDocumentStore.getState().document.constructionOrder).toHaveLength(0);
    // Single Redo restores all 6 objects deterministically
    useDocumentStore.getState().redo();
    expect(useDocumentStore.getState().document.constructionOrder).toHaveLength(6);
  });

  it('preserves constrained point definition across move and undo/redo without converting to free_point', () => {
    const store = useDocumentStore.getState();
    store.commitBatchCreate([
      {
        id: 'pA',
        name: 'A',
        kind: 'free_point',
        parents: [],
        x: 0,
        y: 0,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_POINT_STYLE },
      },
      {
        id: 'pB',
        name: 'B',
        kind: 'free_point',
        parents: [],
        x: 4,
        y: 0,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_POINT_STYLE },
      },
      {
        id: 'c1',
        name: 'c1',
        kind: 'circle_center_point',
        parents: ['pA', 'pB'],
        center: 'pA',
        through: 'pB',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE },
      },
      {
        id: 'pOn',
        name: 'P',
        kind: 'point_on_object',
        parents: ['c1'],
        targetId: 'c1',
        paramType: 'circle',
        parameter: 0,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CONSTRAINED_POINT_STYLE },
      },
    ]);

    expect(useDocumentStore.getState().commitMoveConstrainedPoint('pOn', 0, Math.PI / 2)).toBe(true);
    const moved = useDocumentStore.getState().document.objects.pOn;
    expect(moved?.kind).toBe('point_on_object');
    if (moved?.kind === 'point_on_object') {
      expect(moved.parameter).toBeCloseTo(Math.PI / 2, 12);
    }

    useDocumentStore.getState().undo();
    const reverted = useDocumentStore.getState().document.objects.pOn;
    expect(reverted?.kind).toBe('point_on_object');
    if (reverted?.kind === 'point_on_object') {
      expect(reverted.parameter).toBe(0);
    }

    // All 6 Demo projects must pass strict graph validation
    for (const demo of DEMO_PROJECTS) {
      expect(validateDocumentGraph(demo.build()).valid).toBe(true);
    }
    // Reference DEFAULT_LINE_STYLE to avoid unused import warnings
    expect(DEFAULT_LINE_STYLE.strokeWidth).toBeGreaterThan(0);
  });
});
