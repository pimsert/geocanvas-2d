import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  DEFAULT_POINT_STYLE,
  createEmptyDocument,
  type GeometryDocument,
} from '../../src/geometry/model/document';
import { createIsolatedDatabase } from '../../src/persistence/database';
import {
  MAX_PROJECT_FILE_BYTES,
  THAIGEO_FILE_FORMAT_VERSION,
  THAIGEO_FORMAT_ID,
  parseAndValidateProjectFile,
  sanitizeProjectFilename,
  serializeProjectFile,
} from '../../src/persistence/projectFileFormat';
import { ProjectRepository } from '../../src/persistence/projectRepository';
import { useDocumentStore } from '../../src/stores/documentStore';

function makeTestRepo(suffix: string): ProjectRepository {
  return new ProjectRepository(createIsolatedDatabase(`ThaiGeoTest_${suffix}_${Date.now()}`));
}

describe('Subphase 5B, 5C, 5D, 5F, 5G & 5H: Persistence, Security, Migrations, Clone & History', () => {
  it('H1: round-trips all 20 demos (Euler Line, Nine-Point Circle, Dynamic Quadratic, Conics, Regular Polygons, Intersections, Tangents) through .thaigeo and preserves dynamic invariants after moving parents', () => {
    for (const demo of DEMO_PROJECTS) {
      const id = demo.id;
      const origDoc = demo.build();
      const origEvals = evaluateDocument(origDoc);

      const json = serializeProjectFile(origDoc, {
        projectId: `proj_${id}`,
        title: demo.titleTh,
        description: 'ทดสอบภาษาไทย UTF-8 — Dynamic Geometry',
        createdAt: '2026-12-11T00:00:00.000Z',
        updatedAt: '2026-12-11T00:00:00.000Z',
        revision: 3,
      });

      const imported = parseAndValidateProjectFile(json);
      expect(imported.ok, `Import failed for ${id}`).toBe(true);
      if (!imported.ok) continue;

      expect(imported.project.format).toBe(THAIGEO_FORMAT_ID);
      expect(imported.project.fileFormatVersion).toBe(THAIGEO_FILE_FORMAT_VERSION);
      expect(imported.project.title).toBe(demo.titleTh);
      expect(imported.project.description).toContain('ทดสอบภาษาไทย');

      const restoredDoc = imported.project.document;
      const restoredEvals = evaluateDocument(restoredDoc);
      expect(restoredDoc.constructionOrder).toEqual(origDoc.constructionOrder);

      for (const objId of origDoc.constructionOrder) {
        const e1 = origEvals.get(objId);
        const e2 = restoredEvals.get(objId);
        expect(e2?.status).toBe(e1?.status);
        if (e1 && e2 && 'x' in e1 && 'x' in e2 && e1.x !== undefined && e2.x !== undefined) {
          expect(Math.abs(e1.x - e2.x)).toBeLessThan(1e-12);
          expect(Math.abs((e1.y ?? 0) - (e2.y ?? 0))).toBeLessThan(1e-12);
        }
      }

      // Dynamic check after reopening: move a free point or slider and verify Euler / Quadratic invariants still hold!
      if (id === 'demo-euler-line') {
        const moved: GeometryDocument = structuredClone(restoredDoc);
        const pA = moved.objects.pA;
        if (pA?.kind === 'free_point') {
          pA.x += 1.5;
          pA.y -= 0.75;
        }
        const ev = evaluateDocument(moved);
        const O = ev.get('O') as { x: number; y: number };
        const G = ev.get('G') as { x: number; y: number };
        const H = ev.get('H') as { x: number; y: number };
        // Euler line invariant H = 3G - 2O
        expect(Math.abs(H.x - (3 * G.x - 2 * O.x))).toBeLessThan(1e-9);
        expect(Math.abs(H.y - (3 * G.y - 2 * O.y))).toBeLessThan(1e-9);
      }

      if (id === 'demo-p4-quadratic') {
        const moved: GeometryDocument = structuredClone(restoredDoc);
        const sa = moved.objects.sa;
        if (sa?.kind === 'numeric_slider') sa.value = 2;
        const ev = evaluateDocument(moved);
        // Delta = b^2 - 4ac = (-2)^2 - 4(2)(-1) = 12
        expect((ev.get('disc') as { value: number }).value).toBeCloseTo(12, 11);
      }
    }
  });

  it('H2: executes full IndexedDB CRUD, search, sort, optimistic revision conflict, recovery drafts, and measures latency', async () => {
    const repo = makeTestRepo('crud');
    const quadDoc = DEMO_PROJECTS.find((d) => d.id === 'demo-p4-quadratic')!.build();

    const t0 = performance.now();
    const created = await repo.createProject({
      title: 'โครงงานพาราโบลา',
      description: 'ทดสอบ IndexedDB',
      document: quadDoc,
    });
    const tCreate = performance.now() - t0;
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const pid = created.data.projectId;
    expect(created.data.revision).toBe(1);

    // Load
    const t1 = performance.now();
    const loaded = await repo.loadProject(pid);
    const tLoad = performance.now() - t1;
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.data.title).toBe('โครงงานพาราโบลา');
      expect(Object.keys(loaded.data.document.objects)).toHaveLength(7);
    }

    // Save rev 2
    const t2 = performance.now();
    const saved = await repo.saveProject({
      projectId: pid,
      title: 'โครงงานพาราโบลา v2',
      description: 'อัปเดตแล้ว',
      document: quadDoc,
      expectedRevision: 1,
    });
    const tSave = performance.now() - t2;
    expect(saved.ok).toBe(true);
    if (saved.ok) expect(saved.data.revision).toBe(2);

    // Optimistic revision conflict (simulating another tab saving rev 2 while this tab still expects rev 1)
    const conflict = await repo.saveProject({
      projectId: pid,
      title: 'Stale Tab Write',
      description: '',
      document: quadDoc,
      expectedRevision: 1,
    });
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) {
      expect(conflict.code).toBe('revision_conflict');
      expect(conflict.remoteRevision).toBe(2);
    }

    // Rename, Duplicate, Search, Sort
    const renamed = await repo.renameProject(pid, 'Alpha Geometry');
    expect(renamed.ok).toBe(true);

    const dup = await repo.duplicateProject(pid, 'Beta Geometry');
    expect(dup.ok).toBe(true);

    const searched = await repo.searchProjects('Beta');
    expect(searched.ok && searched.data.length).toBe(1);

    const sorted = await repo.listProjects('title', 'asc');
    expect(sorted.ok && sorted.data.map((p) => p.title)).toEqual([
      'Alpha Geometry',
      'Beta Geometry',
    ]);

    // Recovery draft save, load, clear
    const draftSave = await repo.saveRecoveryDraft({
      projectId: pid,
      title: 'Alpha Geometry',
      description: '',
      baseRevision: 2,
      draftRevision: 3,
      updatedAt: new Date().toISOString(),
      document: quadDoc,
    });
    expect(draftSave.ok).toBe(true);
    const draftLoad = await repo.loadRecoveryDraft(pid);
    expect(draftLoad.ok && draftLoad.data?.draftRevision).toBe(3);
    await repo.clearRecoveryDraft(pid);
    const draftAfter = await repo.loadRecoveryDraft(pid);
    expect(draftAfter.ok && draftAfter.data).toBeNull();

    // Delete & verify not_found
    const del = await repo.deleteProject(pid);
    expect(del.ok).toBe(true);
    const missing = await repo.loadProject(pid);
    expect(missing.ok === false && missing.code === 'not_found').toBe(true);

    // Measure serialization & undo latency
    const tSer0 = performance.now();
    const ser = serializeProjectFile(quadDoc, {
      projectId: pid,
      title: 'Bench',
      description: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      revision: 1,
    });
    const tSer = performance.now() - tSer0;
    console.info(
      `[Phase 5 Perf] serialize=${tSer.toFixed(2)}ms create=${tCreate.toFixed(2)}ms save=${tSave.toFixed(2)}ms load=${tLoad.toFixed(2)}ms bytes=${ser.length}`
    );
  });

  it('H3: rejects malicious, corrupted, cyclic, future-version, prototype-pollution, and oversized project imports', () => {
    // 1. Prototype pollution
    const protoPayload = '{"format":"thaigeo.project","fileFormatVersion":1,"__proto__":{"polluted":true}}';
    const r1 = parseAndValidateProjectFile(protoPayload);
    expect(r1.ok === false && r1.code === 'prototype_pollution').toBe(true);

    // 2. Future fileFormatVersion
    const futureEnv = JSON.stringify({
      format: THAIGEO_FORMAT_ID,
      fileFormatVersion: 99,
      document: createEmptyDocument('en'),
    });
    const r2 = parseAndValidateProjectFile(futureEnv);
    expect(r2.ok === false && r2.code === 'future_version').toBe(true);

    // 3. Future GeometryDocument schemaVersion
    const futureDoc = JSON.stringify({ schemaVersion: 99, id: 'x', objects: {}, constructionOrder: [] });
    const r3 = parseAndValidateProjectFile(futureDoc);
    expect(r3.ok === false && r3.code === 'future_version').toBe(true);

    // 4. Malicious JS expression inside numeric_expression
    const malDoc = createEmptyDocument('en');
    malDoc.objects.bad = {
      id: 'bad',
      name: 'bad',
      kind: 'numeric_expression',
      parents: [],
      expression: 'window.alert(1)',
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_POINT_STYLE },
    };
    malDoc.constructionOrder.push('bad');
    const r4 = parseAndValidateProjectFile(JSON.stringify(malDoc));
    expect(r4.ok === false && r4.code === 'expression_invalid').toBe(true);

    // 5. Deeply nested AST (resource exhaustion)
    const deepDoc = createEmptyDocument('en');
    deepDoc.objects.deep = {
      id: 'deep',
      name: 'deep',
      kind: 'numeric_expression',
      parents: [],
      expression: '('.repeat(40) + '1' + ')'.repeat(40),
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_POINT_STYLE },
    };
    deepDoc.constructionOrder.push('deep');
    const r5 = parseAndValidateProjectFile(JSON.stringify(deepDoc));
    expect(r5.ok === false && r5.code === 'expression_invalid').toBe(true);

    // 6. Cyclic dependency graph
    const cycDoc = createEmptyDocument('en');
    cycDoc.objects.a = {
      id: 'a',
      name: 'a',
      kind: 'numeric_expression',
      parents: ['b'],
      expression: 'b + 1',
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_POINT_STYLE },
    };
    cycDoc.objects.b = {
      id: 'b',
      name: 'b',
      kind: 'numeric_expression',
      parents: ['a'],
      expression: 'a + 1',
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_POINT_STYLE },
    };
    cycDoc.constructionOrder.push('a', 'b');
    const r6 = parseAndValidateProjectFile(JSON.stringify(cycDoc));
    expect(r6.ok === false && r6.code === 'graph_invalid').toBe(true);

    // 7. Oversized file (>5 MB)
    const huge = ' '.repeat(MAX_PROJECT_FILE_BYTES + 10);
    const r7 = parseAndValidateProjectFile(huge);
    expect(r7.ok === false && r7.code === 'file_too_large').toBe(true);

    // 8. Filename sanitization
    expect(sanitizeProjectFilename('../../../etc/passwd')).toBe('etcpasswd.thaigeo');
    expect(sanitizeProjectFilename('โครงงาน เรขาคณิต 2D')).toBe('โครงงาน_เรขาคณิต_2D.thaigeo');
  });

  it('5F & 5G: clones dependent subgraph with AST remapping, manages groups without cycles, and navigates history safely', () => {
    const quadDemo = DEMO_PROJECTS.find((d) => d.id === 'demo-p4-quadratic')!.build();
    useDocumentStore.getState().loadDocument(quadDemo);

    // Clone slider `sa` + function `fn` + numeric expression `disc`
    const clonedIds = useDocumentStore.getState().cloneSubgraph(['sa', 'sb', 'sc', 'fn', 'disc']);
    expect(clonedIds).toHaveLength(5);

    const docAfter = useDocumentStore.getState().document;
    const clonedFn = clonedIds
      .map((id) => docAfter.objects[id])
      .find((o) => o?.kind === 'function_plot');
    expect(clonedFn?.kind).toBe('function_plot');
    if (clonedFn && clonedFn.kind === 'function_plot') {
      // AST references remapped from a, b, c -> a_copy, b_copy, c_copy while paramName x is preserved!
      expect(clonedFn.expression).toBe('a_copy*x^2 + b_copy*x + c_copy');
    }

    // Create organizational group & verify visibility batching
    const grpId = useDocumentStore.getState().createGroup('Quadratic Clone', clonedIds);
    expect(grpId).not.toBeNull();
    useDocumentStore.getState().setGroupVisibility(grpId!, false);
    expect(useDocumentStore.getState().document.objects[clonedIds[0]!]?.visible).toBe(false);

    // Sequential history navigation back to step 0 restores original 7-object document cleanly
    const tUndo0 = performance.now();
    useDocumentStore.getState().navigateHistoryTo(0);
    const tUndo = performance.now() - tUndo0;
    expect(Object.keys(useDocumentStore.getState().document.objects)).toHaveLength(7);
    expect(tUndo).toBeLessThan(100);
  });
});
