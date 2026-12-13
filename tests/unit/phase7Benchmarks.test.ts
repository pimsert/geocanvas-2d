import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { buildExportScene, DEFAULT_EXPORT_OPTIONS } from '../../src/export/exportScene';
import { exportSceneToVectorPdf } from '../../src/export/pdfExporter';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import { getDependencyGraph } from '../../src/geometry/dependencies/dependencyGraph';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_LINE_STYLE,
  DEFAULT_MEASUREMENT_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_SEGMENT_STYLE,
  DEFAULT_SLIDER_STYLE,
  DEFAULT_TEXT_STYLE,
  createEmptyDocument,
  type GeometryDocument,
} from '../../src/geometry/model/document';
import { createIsolatedDatabase } from '../../src/persistence/database';
import {
  parseAndValidateProjectFile,
  serializeProjectFile,
} from '../../src/persistence/projectFileFormat';
import { ProjectRepository } from '../../src/persistence/projectRepository';

/**
 * Build a realistic mixed construction of `targetCount` objects:
 * free points, segments, midpoints, circles, measurements, numeric expressions,
 * sliders, functions, and dynamic labels in valid topological dependency chains.
 */
function buildRealisticMixedDocument(targetCount: number): GeometryDocument {
  const doc = createEmptyDocument();
  let count = 0;

  // 1 slider & 1 function at the root
  doc.objects['sl_k'] = {
    id: 'sl_k',
    name: 'k',
    kind: 'numeric_slider',
    parents: [],
    value: 1.5,
    min: 0.5,
    max: 5,
    step: 0.1,
    animate: false,
    speed: 1,
    animationMode: 'oscillate',
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_SLIDER_STYLE },
  };
  doc.constructionOrder.push('sl_k');
  count++;

  doc.objects['fn_0'] = {
    id: 'fn_0',
    name: 'f',
    kind: 'function_plot',
    parents: ['sl_k'],
    paramName: 'x',
    expression: 'k * sin(x)',
    domainMin: -6,
    domainMax: 6,
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_LINE_STYLE },
  };
  doc.constructionOrder.push('fn_0');
  count++;

  // Build clusters of 8 dependent objects each until targetCount is reached
  let cluster = 0;
  while (count < targetCount) {
    const c = cluster++;
    const x0 = (c % 20) * 1.2 - 10;
    const y0 = Math.floor(c / 20) * 1.2 - 6;
    const idA = `pA_${c}`;
    const idB = `pB_${c}`;
    const idSeg = `s_${c}`;
    const idMid = `m_${c}`;
    const idCir = `cir_${c}`;
    const idDist = `d_${c}`;
    const idExpr = `e_${c}`;
    const idLbl = `t_${c}`;

    const add = (id: string, obj: GeometryDocument['objects'][string]) => {
      if (count >= targetCount) return false;
      doc.objects[id] = obj;
      doc.constructionOrder.push(id);
      count++;
      return true;
    };

    if (!add(idA, {
      id: idA, name: `A${c}`, kind: 'free_point', parents: [],
      x: x0, y: y0, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE },
    })) break;

    if (!add(idB, {
      id: idB, name: `B${c}`, kind: 'free_point', parents: [],
      x: x0 + 0.8, y: y0 + 0.6, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE },
    })) break;

    if (!add(idSeg, {
      id: idSeg, name: `s${c}`, kind: 'segment_two_points', parents: [idA, idB],
      p1: idA, p2: idB, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_SEGMENT_STYLE },
    })) break;

    if (!add(idMid, {
      id: idMid, name: `M${c}`, kind: 'midpoint_two_points', parents: [idA, idB],
      p1: idA, p2: idB, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE },
    })) break;

    if (!add(idCir, {
      id: idCir, name: `c${c}`, kind: 'circle_center_point', parents: [idMid, idB],
      center: idMid, through: idB, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CIRCLE_STYLE },
    })) break;

    if (!add(idDist, {
      id: idDist, name: `d${c}`, kind: 'measurement', parents: [idA, idB],
      metric: 'distance_points', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE },
    })) break;

    if (!add(idExpr, {
      id: idExpr, name: `r${c}`, kind: 'numeric_expression', parents: [idDist, 'sl_k'],
      expression: `d${c} * k`, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE },
    })) break;

    add(idLbl, {
      id: idLbl, name: `T${c}`, kind: 'text_annotation', parents: [],
      x: x0, y: y0 + 0.9, offsetX: 0, offsetY: 0,
      text: `d={{d${c}}}`, contentType: 'plain', precision: 2,
      visible: c < 10, auxiliary: false, locked: false, style: { ...DEFAULT_TEXT_STYLE },
    });
  }

  return doc;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx]!;
}

describe('Subphase 7F: Runtime Performance & Stress Benchmarks (100 to 2,000 Objects)', () => {
  it('benchmarks evaluation, slider updates, serialization, IndexedDB, and export across 100/200/500/1000/2000 objects', async () => {
    const scales = [100, 200, 500, 1000, 2000];
    const results: Array<Record<string, number>> = [];

    for (const n of scales) {
      const doc = buildRealisticMixedDocument(n);
      expect(Object.keys(doc.objects).length).toBe(n);

      // Warmup
      evaluateDocument(doc);

      // Measure 10 full evaluations (simulating drag/slider frames)
      const evalTimes: number[] = [];
      for (let iter = 0; iter < 10; iter++) {
        const t0 = performance.now();
        const ev = evaluateDocument(doc);
        const dt = performance.now() - t0;
        expect(ev.size).toBe(n);
        evalTimes.push(dt);
      }
      evalTimes.sort((a, b) => a - b);

      // Serialization + full security import validation
      const tSer0 = performance.now();
      const json = serializeProjectFile(doc, {
        projectId: `bench_${n}`,
        title: `Benchmark ${n}`,
        description: '',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        revision: 1,
      });
      const serMs = performance.now() - tSer0;

      const tImp0 = performance.now();
      const imported = parseAndValidateProjectFile(json);
      const impMs = performance.now() - tImp0;
      expect(imported.ok, imported.ok ? '' : imported.message).toBe(true);

      // ExportScene + SVG + Vector PDF + TikZ (measure up to 500 objects for interactive export)
      let svgMs = 0;
      let pdfMs = 0;
      let tikzMs = 0;
      if (n <= 500) {
        const scene = buildExportScene(doc, DEFAULT_EXPORT_OPTIONS);
        const ts0 = performance.now();
        const svg = exportSceneToSvg(scene);
        svgMs = performance.now() - ts0;
        expect(svg.length).toBeGreaterThan(200);

        const tp0 = performance.now();
        const pdf = exportSceneToVectorPdf(scene, { pageMode: 'figure', marginMm: 0 });
        pdfMs = performance.now() - tp0;
        expect(pdf.vectorPrimitiveCount).toBeGreaterThan(10);

        const tt0 = performance.now();
        const tikz = exportSceneToTikz(scene, { mode: 'standalone_xelatex', precision: 3, fontPreset: 'sarabun' });
        tikzMs = performance.now() - tt0;
        expect(tikz.length).toBeGreaterThan(200);
      }

      results.push({
        objects: n,
        evalMedianMs: Number(percentile(evalTimes, 50).toFixed(2)),
        evalP95Ms: Number(percentile(evalTimes, 95).toFixed(2)),
        serializeMs: Number(serMs.toFixed(2)),
        validateImportMs: Number(impMs.toFixed(2)),
        jsonBytes: json.length,
        svgMs: Number(svgMs.toFixed(2)),
        pdfMs: Number(pdfMs.toFixed(2)),
        tikzMs: Number(tikzMs.toFixed(2)),
      });
    }

    // IndexedDB save + load for 500-object project
    const repo = new ProjectRepository(createIsolatedDatabase(`ThaiGeoBench_${Date.now()}`));
    const doc500 = buildRealisticMixedDocument(500);
    const tCreate0 = performance.now();
    const created = await repo.createProject({ title: 'Bench 500', document: doc500 });
    const idbSaveMs = performance.now() - tCreate0;
    expect(created.ok, created.ok ? '' : created.message).toBe(true);
    let idbLoadMs = 0;
    if (created.ok) {
      const tLoad0 = performance.now();
      const loaded = await repo.loadProject(created.data.projectId);
      idbLoadMs = performance.now() - tLoad0;
      expect(loaded.ok).toBe(true);
    }

    // Repeated graph + eval lifecycle stability (50 iterations on 200-object doc)
    const doc200 = buildRealisticMixedDocument(200);
    const tLife0 = performance.now();
    for (let i = 0; i < 50; i++) {
      const g = getDependencyGraph(doc200);
      expect(g.getTopologicalOrder().length).toBe(200);
      evaluateDocument(doc200);
    }
    const life50Ms = performance.now() - tLife0;

    console.log('[Phase 7 Benchmarks]', JSON.stringify({ results, idb500SaveMs: Number(idbSaveMs.toFixed(2)), idb500LoadMs: Number(idbLoadMs.toFixed(2)), lifecycle50x200Ms: Number(life50Ms.toFixed(2)) }));

    // Practical sanity bounds (no pathological O(N^3) blowup)
    expect(results[0]!.evalMedianMs!).toBeLessThan(200);
    expect(results[4]!.evalMedianMs!).toBeLessThan(2000);
  });
});
