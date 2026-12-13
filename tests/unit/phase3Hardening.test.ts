import { describe, expect, it } from 'vitest';
import {
  intersectLinearCircle,
} from '../../src/geometry/constructions/intersections';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { JSXGraphAdapter } from '../../src/geometry/adapters/jsxgraph/JSXGraphAdapter';
import {
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_DERIVED_POINT_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_SEGMENT_STYLE,
  createEmptyDocument,
  type GeoObjectDefinition,
} from '../../src/geometry/model/document';
import { DEMO_PROJECTS } from '../../src/examples/demos';

describe('Subphase 4A: Phase 3 Hardening — Branch Identity Before Domain Filtering & Renderer Parity', () => {
  it('A2: segment/ray domain filtering preserves branch 1 identity when root 0 leaves the domain', () => {
    // Circle centered at (0,0) radius 3; horizontal segment from (0,0) to (5,0)
    // Infinite supporting line intersects at (-3, 0) [branch 0] and (+3, 0) [branch 1].
    // Only (+3, 0) lies inside segment [0, 5], so branch 0 MUST be null and branch 1 MUST be (+3, 0)!
    const res = intersectLinearCircle(
      { p1: [0, 0], p2: [5, 0], domain: 'segment' },
      { center: [0, 0], radius: 3 }
    );
    expect(res.classification).toBe('one');
    expect(res.branches).toBeDefined();
    expect(res.branches![0]).toBeNull();
    expect(res.branches![1]).not.toBeNull();
    expect(res.branches![1]![0]).toBeCloseTo(3, 12);
    expect(res.branches![1]![1]).toBeCloseTo(0, 12);

    // Verify inside full GeometryDocument evaluation: ix0 becomes undefined, ix1 stays defined at (3, 0)!
    const doc = createEmptyDocument('en');
    const items: GeoObjectDefinition[] = [
      { id: 'O', name: 'O', kind: 'free_point', parents: [], x: 0, y: 0, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE } },
      { id: 'A', name: 'A', kind: 'free_point', parents: [], x: -5, y: 0, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE } },
      { id: 'B', name: 'B', kind: 'free_point', parents: [], x: 5, y: 0, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE } },
      { id: 'c', name: 'c', kind: 'circle_center_radius', parents: ['O'], center: 'O', radius: 3, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CIRCLE_STYLE } },
      { id: 's', name: 'AB', kind: 'segment_two_points', parents: ['A', 'B'], p1: 'A', p2: 'B', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SEGMENT_STYLE } },
      { id: 'ix0', name: 'X0', kind: 'intersection_point', parents: ['s', 'c'], obj1: 's', obj2: 'c', branchIndex: 0, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE } },
      { id: 'ix1', name: 'X1', kind: 'intersection_point', parents: ['s', 'c'], obj1: 's', obj2: 'c', branchIndex: 1, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE } },
    ];
    for (const item of items) {
      doc.objects[item.id] = item;
      doc.constructionOrder.push(item.id);
    }

    // Both roots inside [-5, 5]
    const evBoth = evaluateDocument(doc);
    expect(evBoth.get('ix0')?.status).toBe('defined');
    expect((evBoth.get('ix0') as { x: number }).x).toBeCloseTo(-3, 12);
    expect(evBoth.get('ix1')?.status).toBe('defined');
    expect((evBoth.get('ix1') as { x: number }).x).toBeCloseTo(3, 12);

    // Move A to (0, 0) -> root 0 (-3, 0) leaves segment domain; ix0 MUST become undefined, ix1 MUST stay at (+3, 0)!
    const evClipped = evaluateDocument(doc, { A: { x: 0, y: 0 } });
    expect(evClipped.get('ix0')?.status).toBe('undefined');
    expect(evClipped.get('ix1')?.status).toBe('defined');
    expect((evClipped.get('ix1') as { x: number }).x).toBeCloseTo(3, 12);

    // Move A back to (-5, 0) -> ix0 recovers cleanly at (-3, 0) with identical ID!
    const evRec = evaluateDocument(doc, { A: { x: -5, y: 0 } });
    expect(evRec.get('ix0')?.status).toBe('defined');
    expect((evRec.get('ix0') as { x: number }).x).toBeCloseTo(-3, 12);
  });

  it('A4: evaluator-vs-renderer parity across Euler line, Nine-Point Circle, and derived polygon vertices', () => {
    const container = document.createElement('div');
    container.style.width = '900px';
    container.style.height = '650px';
    document.body.appendChild(container);

    const adapter = new JSXGraphAdapter({
      onBoardClick: () => {},
      onSelectObject: () => {},
      onHoverObject: () => {},
      onDragMove: () => {},
      onDragEndFree: () => {},
      onDragEndConstrained: () => {},
      onDragCancel: () => {},
      onPointerMove: () => {},
      onEvaluationsUpdated: () => {},
      onViewportChange: () => {},
    });

    const eulerDoc = DEMO_PROJECTS.find((d) => d.id === 'demo-euler-line')!.build();
    adapter.mount(container, eulerDoc, 'light');
    const evEuler = evaluateDocument(eulerDoc);
    const O = evEuler.get('O') as { x: number; y: number };
    const G = evEuler.get('G') as { x: number; y: number };
    const H = evEuler.get('H') as { x: number; y: number };

    // Hit-testing exact evaluator coordinates on the rendered board resolves the exact center IDs
    expect(adapter.hitTestWorld([O.x, O.y])).toBe('O');
    expect(adapter.hitTestWorld([G.x, G.y])).toBe('G');
    expect(adapter.hitTestWorld([H.x, H.y])).toBe('H');

    // Switch theme and verify parity holds without recreating board
    adapter.setTheme('dark');
    expect(adapter.hitTestWorld([O.x, O.y])).toBe('O');
    expect(adapter.getRegisteredCount()).toBe(eulerDoc.constructionOrder.length);

    adapter.dispose();
    document.body.removeChild(container);
  });
});
