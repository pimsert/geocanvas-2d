import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyDocument } from '../../src/geometry/model/document';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';
import { ToolController } from '../../src/tools/toolController';
import { cancelConstructionAndSwitchToSelect } from '../../src/tools/toolSession';
import { useDocumentStore } from '../../src/stores/documentStore';
import { useRuntimeStore } from '../../src/stores/runtimeStore';
import { useUIStore } from '../../src/stores/uiStore';
import { parseAndValidateProjectFile, serializeProjectFile } from '../../src/persistence/projectFileFormat';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import type { GeometryDocument } from '../../src/geometry/model/document';

function runCmd(doc: GeometryDocument, cmd: string): GeometryDocument {
  const res = parseAndCompileCommand(cmd, doc);
  if (!res.ok) {
    throw new Error(`Command failed: "${cmd}" -> ${res.error}`);
  }
  const next: GeometryDocument = {
    ...doc,
    objects: { ...doc.objects },
    constructionOrder: [...doc.constructionOrder],
  };
  for (const obj of res.created ?? []) {
    next.objects[obj.id] = obj;
    next.constructionOrder.push(obj.id);
  }
  return next;
}

function getNumeric(doc: GeometryDocument, name: string): number {
  const evals = evaluateDocument(doc);
  const obj = Object.values(doc.objects).find((o) => o.name === name);
  if (!obj) throw new Error(`Object not found: ${name}`);
  const ev = evals.get(obj.id);
  if (!ev || ev.status !== 'defined') {
    throw new Error(`Object ${name} is not defined (status=${ev?.status}, reason=${ev?.reason})`);
  }
  if ('value' in ev && typeof ev.value === 'number') return ev.value;
  throw new Error(`Object ${name} has no numeric value`);
}

describe('Phase A5.4 — Arc Length, Sector Area/Perimeter & Right-Click Tool Session', () => {
  beforeEach(() => {
    useDocumentStore.getState().loadDocument(createEmptyDocument('en'));
    useUIStore.getState().setActiveTool('select');
    useUIStore.getState().clearSelection();
    useUIStore.getState().closeContextMenu();
    useUIStore.getState().setPendingToolParam(null);
    useUIStore.getState().setPickingCircleRadiusForCenter(null);
    useRuntimeStore.getState().setPreview(null);
  });

  const referenceCases = [
    {
      label: 'r=2, 90°',
      r: 2,
      end: [0, 2] as [number, number],
      expectedArcLength: Math.PI,
      expectedArea: Math.PI,
      expectedPerimeter: 4 + Math.PI,
    },
    {
      label: 'r=2, 180°',
      r: 2,
      end: [-2, 0] as [number, number],
      expectedArcLength: 2 * Math.PI,
      expectedArea: 2 * Math.PI,
      expectedPerimeter: 4 + 2 * Math.PI,
    },
    {
      label: 'r=2, 270° (reflex > 180°)',
      r: 2,
      end: [0, -2] as [number, number],
      expectedArcLength: 3 * Math.PI,
      expectedArea: 3 * Math.PI,
      expectedPerimeter: 4 + 3 * Math.PI,
    },
    {
      label: 'r=1, 90°',
      r: 1,
      end: [0, 1] as [number, number],
      expectedArcLength: Math.PI / 2,
      expectedArea: Math.PI / 4,
      expectedPerimeter: 2 + Math.PI / 2,
    },
  ];

  for (const tc of referenceCases) {
    it(`computes exact Arc Length, Sector Area & Sector Perimeter for ${tc.label}`, () => {
      let doc = createEmptyDocument('en');
      doc = runCmd(doc, 'O = Point(0, 0)');
      doc = runCmd(doc, `A = Point(${tc.r}, 0)`);
      doc = runCmd(doc, `B = Point(${tc.end[0]}, ${tc.end[1]})`);
      doc = runCmd(doc, 'arc1 = CircularArc(O, A, B)');
      doc = runCmd(doc, 'sec1 = CircularSector(O, A, B)');
      doc = runCmd(doc, 'L_perim = Perimeter(arc1)');
      doc = runCmd(doc, 'L_cmd = ArcLength(arc1)');
      doc = runCmd(doc, 'A_sec = Area(sec1)');
      doc = runCmd(doc, 'P_sec = Perimeter(sec1)');

      expect(getNumeric(doc, 'L_perim')).toBeCloseTo(tc.expectedArcLength, 9);
      expect(getNumeric(doc, 'L_cmd')).toBeCloseTo(tc.expectedArcLength, 9);
      expect(getNumeric(doc, 'A_sec')).toBeCloseTo(tc.expectedArea, 9);
      expect(getNumeric(doc, 'P_sec')).toBeCloseTo(tc.expectedPerimeter, 9);
    });
  }

  it('supports Semicircle and Circumcircular Arc (> 180° major arc) length measurements', () => {
    let doc = createEmptyDocument('en');
    doc = runCmd(doc, 'P = Point(-2, 0)');
    doc = runCmd(doc, 'Q = Point(2, 0)');
    doc = runCmd(doc, 'semi = Semicircle(P, Q)');
    doc = runCmd(doc, 'L_semi = ArcLength(semi)');
    expect(getNumeric(doc, 'L_semi')).toBeCloseTo(2 * Math.PI, 9);

    // Major circumcircular arc of radius 2 centered at (0,0):
    // Start (2,0), passes through (-2,0) (180°), ends at (0,-2) (270° CCW sweep!)
    doc = runCmd(doc, 'C1 = Point(2, 0)');
    doc = runCmd(doc, 'C2 = Point(-2, 0)');
    doc = runCmd(doc, 'C3 = Point(0, -2)');
    doc = runCmd(doc, 'maj = CircumcircularArc(C1, C2, C3)');
    doc = runCmd(doc, 'L_maj = Perimeter(maj)');
    expect(getNumeric(doc, 'L_maj')).toBeCloseTo(3 * Math.PI, 9);
  });

  it('updates Arc Length & Sector Area/Perimeter dynamically on drag, supports expressions, Save/Load, and Export', () => {
    let doc = createEmptyDocument('en');
    doc = runCmd(doc, 'O = Point(0, 0)');
    doc = runCmd(doc, 'A = Point(2, 0)');
    doc = runCmd(doc, 'B = Point(0, 2)');
    doc = runCmd(doc, 'arc1 = CircularArc(O, A, B)');
    doc = runCmd(doc, 'sec1 = CircularSector(O, A, B)');

    // Also test native Canvas ToolController perimeter & area tools directly
    const tc = new ToolController();
    const arcId = Object.values(doc.objects).find((o) => o.name === 'arc1')!.id;
    const secId = Object.values(doc.objects).find((o) => o.name === 'sec1')!.id;

    tc.setTool('perimeter');
    const arcRes = tc.handleClick({
      world: [1.4, 1.4],
      hitObjectId: arcId,
      doc,
      locale: 'en',
      circleRadius: 2,
      regularSides: 4,
      regularOrientation: 'ccw',
      textContent: '',
    });
    expect(arcRes.commitItems).toHaveLength(1);
    const arcMeas = arcRes.commitItems![0]!;
    doc = {
      ...doc,
      objects: { ...doc.objects, [arcMeas.id]: arcMeas },
      constructionOrder: [...doc.constructionOrder, arcMeas.id],
    };

    tc.setTool('area');
    const secRes = tc.handleClick({
      world: [1, 1],
      hitObjectId: secId,
      doc,
      locale: 'en',
      circleRadius: 2,
      regularSides: 4,
      regularOrientation: 'ccw',
      textContent: '',
    });
    expect(secRes.commitItems).toHaveLength(1);
    const secMeas = secRes.commitItems![0]!;
    doc = {
      ...doc,
      objects: { ...doc.objects, [secMeas.id]: secMeas },
      constructionOrder: [...doc.constructionOrder, secMeas.id],
    };

    // Expression referencing measurement
    doc = runCmd(doc, `doubleL = 2 * ${arcMeas.name}`);
    expect(getNumeric(doc, arcMeas.name)).toBeCloseTo(Math.PI, 9);
    expect(getNumeric(doc, secMeas.name)).toBeCloseTo(Math.PI, 9);
    expect(getNumeric(doc, 'doubleL')).toBeCloseTo(2 * Math.PI, 9);

    // Drag radius point A from (2,0) to (4,0) and end point B from (0,2) to (0,-4) (270°)
    const aObj = Object.values(doc.objects).find((o) => o.name === 'A')!;
    const bObj = Object.values(doc.objects).find((o) => o.name === 'B')!;
    if (aObj.kind !== 'free_point' || bObj.kind !== 'free_point') throw new Error('Expected free points');
    doc = {
      ...doc,
      objects: {
        ...doc.objects,
        [aObj.id]: { ...aObj, x: 4, y: 0 },
        [bObj.id]: { ...bObj, x: 0, y: -4 },
      },
    };
    // r=4, θ=3π/2 -> L = 6π, A = 0.5 * 16 * 3π/2 = 12π, doubleL = 12π
    expect(getNumeric(doc, arcMeas.name)).toBeCloseTo(6 * Math.PI, 9);
    expect(getNumeric(doc, secMeas.name)).toBeCloseTo(12 * Math.PI, 9);
    expect(getNumeric(doc, 'doubleL')).toBeCloseTo(12 * Math.PI, 9);

    // Save/Load .thaigeo round-trip preserves exact values and dependencies
    const serialized = serializeProjectFile(doc, {
      projectId: 'proj_a54',
      title: 'A5.4 Arc & Sector',
      description: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      revision: 1,
    });
    const parsed = parseAndValidateProjectFile(serialized);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw new Error(parsed.message);
    const loadedDoc = parsed.project.document;
    expect(getNumeric(loadedDoc, arcMeas.name)).toBeCloseTo(6 * Math.PI, 9);
    expect(getNumeric(loadedDoc, secMeas.name)).toBeCloseTo(12 * Math.PI, 9);

    // Export SVG & TikZ without mutating document geometry
    const scene = buildExportScene(loadedDoc, {
      widthMm: 160,
      heightMm: 110,
      showAxes: true,
      showGrid: false,
    });
    const svg = exportSceneToSvg(scene);
    const tikz = exportSceneToTikz(scene);
    expect(svg).toContain('<svg');
    expect(tikz).toContain('\\begin{tikzpicture}');
    expect(getNumeric(loadedDoc, arcMeas.name)).toBeCloseTo(6 * Math.PI, 9);
  });

  it('cancelConstructionAndSwitchToSelect clears staged state, switches to select, and leaves Undo/document intact', () => {
    const tc = new ToolController();
    const docBefore = useDocumentStore.getState().document;
    const undoBefore = useDocumentStore.getState().undoStack.length;

    // Start an unfinished segment construction (stages point A)
    useUIStore.getState().setActiveTool('segment');
    tc.setTool('segment');
    const step1 = tc.handleClick({
      world: [1, 1],
      hitObjectId: null,
      doc: docBefore,
      locale: 'en',
      circleRadius: 2,
      regularSides: 4,
      regularOrientation: 'ccw',
      textContent: '',
    });
    expect(step1.hasInProgressStep).toBe(true);
    expect(tc.hasInProgressStep()).toBe(true);
    useRuntimeStore.getState().setPreview(step1.preview);
    useUIStore.getState().setToolStepState({
      hint: step1.hint,
      canFinishPolygon: false,
      hasInProgressStep: true,
    });

    const mockEngine = { setActiveTool: vi.fn() } as unknown as Parameters<
      typeof cancelConstructionAndSwitchToSelect
    >[1];

    cancelConstructionAndSwitchToSelect(tc, mockEngine);

    expect(tc.getActiveTool()).toBe('select');
    expect(tc.hasInProgressStep()).toBe(false);
    expect(useUIStore.getState().activeTool).toBe('select');
    expect(useUIStore.getState().hasInProgressStep).toBe(false);
    expect(useUIStore.getState().toolStepHintOverride).toBeNull();
    expect(useUIStore.getState().contextMenu).toBeNull();
    expect(useRuntimeStore.getState().preview).toBeNull();
    expect((mockEngine as unknown as { setActiveTool: ReturnType<typeof vi.fn> }).setActiveTool).toHaveBeenCalledWith(
      'select'
    );
    // Document and Undo history must be untouched
    expect(useDocumentStore.getState().document.constructionOrder.length).toBe(
      docBefore.constructionOrder.length
    );
    expect(useDocumentStore.getState().undoStack.length).toBe(undoBefore);
  });
});
