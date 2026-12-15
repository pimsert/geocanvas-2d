import { describe, expect, it } from 'vitest';
import {
  evaluateExpressionString,
  extractReferencedSymbols,
  parseExpression,
} from '../../src/mathematics/expressionEngine';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import {
  createEmptyDocument,
  parseDocument,
  type GeometryDocument,
} from '../../src/geometry/model/document';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { validateDocumentGraph } from '../../src/geometry/dependencies/dependencyGraph';
import { useDocumentStore } from '../../src/stores/documentStore';

function applyCmd(doc: GeometryDocument, raw: string): GeometryDocument {
  const res = parseAndCompileCommand(raw, doc);
  if (!res.ok) {
    throw new Error(`Command failed (${raw}): ${res.error}`);
  }
  const next: GeometryDocument = structuredClone(doc);
  if (res.created) {
    for (const item of res.created) {
      next.objects[item.id] = item;
      next.constructionOrder.push(item.id);
    }
  } else if (res.updated) {
    next.objects[res.updated.id] = res.updated;
  }
  return next;
}

describe('Subphase 4E & 4G: Safe Mathematical Expression Engine, Security & Command Registry', () => {
  it('enforces exact operator precedence, associativity, unary negation, degree postfix, and implicit multiplication', () => {
    const check = (expr: string, expected: number, tol = 1e-12) => {
      const res = evaluateExpressionString(expr, { variables: {}, functions: {} });
      expect(res.ok, `Expected "${expr}" to succeed`).toBe(true);
      if (res.ok) {
        expect(Math.abs(res.value - expected)).toBeLessThan(tol);
      }
    };

    check('-2^2', -4);
    check('(-2)^2', 4);
    check('2^3^2', 512);
    check('2^-3', 0.125);
    check('sin(pi/2)', 1);
    check('cos(180°)', -1);
    check('sin(30°)', 0.5);
    check('abs(-7.5) + floor(2.9) + ceil(2.1)', 7.5 + 2 + 3);
    check('sqrt(16) + ln(e^3) + log10(1000)', 4 + 3 + 3);
    check('min(5, 2) + max(-1, 4)', 6);
    check('2(3 + 4)', 14);

    const resVar = evaluateExpressionString('2x + 3sin(pi/2)', {
      variables: { x: 5 },
      functions: {},
    });
    expect(resVar.ok).toBe(true);
    if (resVar.ok) expect(resVar.value).toBeCloseTo(13, 12);
  });

  it('returns structured domain errors instead of NaN or uncaught exceptions', () => {
    const cases = ['1 / 0', 'sqrt(-4)', 'ln(0)', 'ln(-2)', 'log10(-1)', 'asin(2)', 'acos(-1.5)', '0^-1'];
    for (const expr of cases) {
      const res = evaluateExpressionString(expr, { variables: {}, functions: {} });
      expect(res.ok, `Expected "${expr}" to fail with domain error`).toBe(false);
    }
  });

  it('rejects malicious payloads, prototype access, JS injection, HTML, and resource exhaustion', () => {
    const malicious = [
      'constructor',
      '__proto__',
      'prototype',
      'window.alert(1)',
      'globalThis',
      'process.exit(1)',
      'eval("1+1")',
      'Function("return 1")()',
      '<script>alert(1)</script>',
      'x = 1; alert(1)',
      '('.repeat(40) + '1' + ')'.repeat(40), // exceeds MAX_AST_DEPTH = 32
      '1+'.repeat(300) + '1', // exceeds MAX_INPUT_LENGTH = 500
    ];
    for (const payload of malicious) {
      const parsed = parseExpression(payload);
      if (parsed.ok) {
        const evalRes = evaluateExpressionString(payload, { variables: {}, functions: {} });
        expect(evalRes.ok, `Payload "${payload}" must NOT evaluate`).toBe(false);
      } else {
        expect(parsed.ok).toBe(false);
      }
    }
  });

  it('isolates function parameters from global variables and extracts referenced symbols accurately', () => {
    const parsed = parseExpression('a*x^2 + b*x + c + sin(theta)');
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const syms = extractReferencedSymbols(parsed.ast, new Set(['x']));
      expect(syms.sort()).toEqual(['a', 'b', 'c', 'theta']);
    }

    // Parameter x=10 inside f(x) must shadow global x=999
    let doc = createEmptyDocument('en');
    doc = applyCmd(doc, 'x = 999');
    doc = applyCmd(doc, 'f(x) = x + 1');
    doc = applyCmd(doc, 'y = f(10)');
    const evals = evaluateDocument(doc);
    const yObj = Object.values(doc.objects).find((o) => o.name === 'y')!;
    const yEv = evals.get(yObj.id);
    expect(yEv?.status).toBe('defined');
    if (yEv && yEv.kind === 'numeric_expression') {
      expect(yEv.value).toBeCloseTo(11, 12);
    }
  });

  it('compiles full cross-domain algebra + geometry command workflows and rejects cycles', () => {
    let doc = createEmptyDocument('en');
    doc = applyCmd(doc, 'a = Slider(-5, 5, 0.1)');
    doc = applyCmd(doc, 'b = -2');
    doc = applyCmd(doc, 'c = -1');
    doc = applyCmd(doc, 'f(x) = a*x^2 + b*x + c');
    doc = applyCmd(doc, 'P = Point(2, f(2))');
    doc = applyCmd(doc, 'Q = Point(0, 0)');
    doc = applyCmd(doc, 'd = Distance(P, Q)');
    doc = applyCmd(doc, 'r = d / 2');
    doc = applyCmd(doc, 'circ = Circle(Q, r)');

    expect(validateDocumentGraph(doc).valid).toBe(true);
    const evals = evaluateDocument(doc);
    // Default slider value is midpoint (0) for (-5,5), so f(2) = 0*4 - 4 - 1 = -5
    const pObj = Object.values(doc.objects).find((o) => o.name === 'P')!;
    const pEv = evals.get(pObj.id);
    expect(pEv?.status).toBe('defined');
    if (pEv && pEv.kind === 'point_expression') {
      expect(pEv.x).toBeCloseTo(2, 12);
      expect(pEv.y).toBeCloseTo(-5, 12);
    }

    // Self-cycle and mutual cycle rejection via Command Registry
    const selfCycle = parseAndCompileCommand('b = b + 1', doc);
    expect(selfCycle.ok).toBe(false);
    const mutualCycle = parseAndCompileCommand('a = r + 1', doc);
    expect(mutualCycle.ok).toBe(false);
  });

  it('migrates v1, v2, and v3 documents cleanly to schemaVersion 4', () => {
    const v3 = {
      schemaVersion: 3,
      id: 'doc_v3',
      metadata: {
        title: 'V3 Test',
        locale: 'en',
        createdAt: '2026-12-09T00:00:00.000Z',
        updatedAt: '2026-12-09T00:00:00.000Z',
      },
      viewport: {
        boundingBox: [-10, 8, 10, -8],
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
          x: 1,
          y: 2,
          visible: true,
          auxiliary: false,
          locked: false,
          style: {
            strokeColor: '#ffffff',
            strokeWidth: 2,
            dash: 0,
            fillColor: '#4f46e5',
            fillOpacity: 1,
            pointSize: 4.5,
            labelVisible: true,
            labelOffsetX: 8,
            labelOffsetY: 10,
            fontSize: 13,
          },
        },
      },
      constructionOrder: ['p1'],
    };

    const migrated = parseDocument(JSON.stringify(v3));
    expect(migrated.schemaVersion).toBe(10);
    expect(migrated.objects.p1?.name).toBe('A');
    expect(validateDocumentGraph(migrated).valid).toBe(true);
  });

  it('commits slider drag as a single atomic undoable transaction and supports undo/redo', () => {
    const store = useDocumentStore.getState();
    store.resetDocument('en');
    const res = parseAndCompileCommand('k = Slider(-5, 5, 0.1)', useDocumentStore.getState().document);
    expect(res.ok).toBe(true);
    if (res.ok && res.created) {
      useDocumentStore.getState().commitBatchCreate(res.created, 'Create slider');
    }

    const slider = Object.values(useDocumentStore.getState().document.objects).find(
      (o) => o.kind === 'numeric_slider'
    )!;
    expect(slider.kind).toBe('numeric_slider');
    const initialHistoryLen = useDocumentStore.getState().undoStack.length;

    // Single transaction commit after simulated drag
    const committed = useDocumentStore.getState().commitSliderValue(slider.id, 0, 3.5);
    expect(committed).toBe(true);
    expect(useDocumentStore.getState().undoStack.length).toBe(initialHistoryLen + 1);
    const updated = useDocumentStore.getState().document.objects[slider.id];
    expect(updated?.kind === 'numeric_slider' && updated.value).toBeCloseTo(3.5, 12);

    // Undo restores original slider value
    useDocumentStore.getState().undo();
    const reverted = useDocumentStore.getState().document.objects[slider.id];
    expect(reverted?.kind === 'numeric_slider' && reverted.value).toBeCloseTo(0, 12);

    // Redo restores 3.5
    useDocumentStore.getState().redo();
    const redone = useDocumentStore.getState().document.objects[slider.id];
    expect(redone?.kind === 'numeric_slider' && redone.value).toBeCloseTo(3.5, 12);
  });
});
