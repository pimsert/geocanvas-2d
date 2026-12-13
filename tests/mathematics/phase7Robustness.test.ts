import { describe, expect, it } from 'vitest';
import { buildExportScene, DEFAULT_EXPORT_OPTIONS } from '../../src/export/exportScene';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import {
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_LINE_STYLE,
  DEFAULT_MEASUREMENT_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_POLYGON_STYLE,
  DEFAULT_SLIDER_STYLE,
  DEFAULT_TEXT_STYLE,
  createEmptyDocument,
} from '../../src/geometry/model/document';
import { parseExpression } from '../../src/mathematics/expressionEngine';

describe('Subphases 7C & 7D: Numerical Robustness, Cross-Domain Chains & Export Security', () => {
  it('C2: preserves geometric invariants across extreme scales (1e-4 to 1e4) and large translations (1e5)', () => {
    for (const { scale, shift } of [
      { scale: 1e-4, shift: 0 },
      { scale: 1e4, shift: 0 },
      { scale: 1, shift: 1e5 },
    ]) {
      const doc = createEmptyDocument();
      doc.objects['pA'] = {
        id: 'pA', name: 'A', kind: 'free_point', parents: [],
        x: shift, y: shift, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE },
      };
      doc.objects['pB'] = {
        id: 'pB', name: 'B', kind: 'free_point', parents: [],
        x: shift + 3 * scale, y: shift, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE },
      };
      doc.objects['pC'] = {
        id: 'pC', name: 'C', kind: 'free_point', parents: [],
        x: shift, y: shift + 4 * scale, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE },
      };
      doc.objects['midAB'] = {
        id: 'midAB', name: 'M', kind: 'midpoint_two_points', parents: ['pA', 'pB'],
        p1: 'pA', p2: 'pB', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE },
      };
      doc.objects['c3'] = {
        id: 'c3', name: 'c1', kind: 'circle_three_points', parents: ['pA', 'pB', 'pC'],
        p1: 'pA', p2: 'pB', p3: 'pC', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CIRCLE_STYLE },
      };
      doc.constructionOrder.push('pA', 'pB', 'pC', 'midAB', 'c3');

      const ev = evaluateDocument(doc);
      const mid = ev.get('midAB');
      const cir = ev.get('c3');
      expect(mid?.status).toBe('defined');
      expect(cir?.status).toBe('defined');
      if (mid?.status === 'defined' && mid.kind === 'midpoint_two_points' && mid.x !== undefined) {
        expect(Math.abs(mid.x - (shift + 1.5 * scale))).toBeLessThanOrEqual(1e-7 * Math.max(1, Math.abs(shift), scale));
      }
      if (cir?.status === 'defined' && cir.kind === 'circle_three_points' && cir.radius !== undefined) {
        // Right triangle 3-4-5 has circumradius 2.5 * scale
        expect(Math.abs(cir.radius - 2.5 * scale)).toBeLessThanOrEqual(1e-6 * Math.max(1, scale));
      }
    }
  });

  it('C2: safely rejects collinear 3-point circles, zero-radius circles, and splits discontinuous 1/x without asymptote bridging', () => {
    const doc = createEmptyDocument();
    doc.objects['pA'] = { id: 'pA', name: 'A', kind: 'free_point', parents: [], x: 0, y: 0, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE } };
    doc.objects['pB'] = { id: 'pB', name: 'B', kind: 'free_point', parents: [], x: 2, y: 2, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE } };
    doc.objects['pC'] = { id: 'pC', name: 'C', kind: 'free_point', parents: [], x: 4, y: 4, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE } };
    doc.objects['cCollinear'] = { id: 'cCollinear', name: 'cCol', kind: 'circle_three_points', parents: ['pA', 'pB', 'pC'], p1: 'pA', p2: 'pB', p3: 'pC', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CIRCLE_STYLE } };
    doc.objects['cZero'] = { id: 'cZero', name: 'cZero', kind: 'circle_center_point', parents: ['pA', 'pA'], center: 'pA', through: 'pA', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CIRCLE_STYLE } };
    doc.objects['fnInv'] = { id: 'fnInv', name: 'f', kind: 'function_plot', parents: [], paramName: 'x', expression: '1 / x', domainMin: -4, domainMax: 4, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_LINE_STYLE } };
    doc.constructionOrder.push('pA', 'pB', 'pC', 'cCollinear', 'cZero', 'fnInv');

    const ev = evaluateDocument(doc);
    expect(ev.get('cCollinear')?.status).not.toBe('defined');
    expect(ev.get('cZero')?.status).not.toBe('defined');

    const fnEv = ev.get('fnInv');
    expect(fnEv?.status).toBe('defined');
    if (fnEv?.status === 'defined' && fnEv.kind === 'function_plot' && fnEv.segments) {
      // Must split into at least 2 disjoint branches across x = 0 asymptote
      expect(fnEv.segments.length).toBeGreaterThanOrEqual(2);
      for (const seg of fnEv.segments) {
        for (let i = 1; i < seg.length; i++) {
          // No single line segment bridges from negative y to positive y across x=0
          const crossesZero = seg[i - 1]![0] < 0 && seg[i]![0] > 0;
          expect(crossesZero).toBe(false);
        }
      }
    }
  });

  it('C3 & C4: evaluates full cross-domain chains (Geometry -> Measurement -> Expression -> Circle -> Function -> Dynamic Label) and Slider -> Transform -> Area', () => {
    const doc = createEmptyDocument();
    doc.objects['pA'] = { id: 'pA', name: 'A', kind: 'free_point', parents: [], x: 0, y: 0, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE } };
    doc.objects['pB'] = { id: 'pB', name: 'B', kind: 'free_point', parents: [], x: 6, y: 0, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE } };
    doc.objects['pC'] = { id: 'pC', name: 'C', kind: 'free_point', parents: [], x: 0, y: 4, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POINT_STYLE } };
    doc.objects['dAB'] = { id: 'dAB', name: 'd', kind: 'measurement', parents: ['pA', 'pB'], metric: 'distance_points', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } };
    doc.objects['exprR'] = { id: 'exprR', name: 'r', kind: 'numeric_expression', parents: ['dAB'], expression: 'd / 2', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } };
    doc.objects['cirR'] = { id: 'cirR', name: 'c1', kind: 'circle_center_radius', parents: ['pC', 'exprR'], center: 'pC', radius: 1, radiusExpr: 'r', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CIRCLE_STYLE } };
    doc.objects['lblDyn'] = { id: 'lblDyn', name: 'T1', kind: 'text_annotation', parents: [], x: 1, y: 5, offsetX: 0, offsetY: 0, text: 'd={{d}}, r={{r}}', contentType: 'plain', precision: 2, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_TEXT_STYLE } };

    // Slider -> Dilation of triangle -> Area invariant
    doc.objects['slK'] = { id: 'slK', name: 'k', kind: 'numeric_slider', parents: [], value: 2, min: 0.5, max: 4, step: 0.5, animate: false, speed: 1, animationMode: 'oscillate', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SLIDER_STYLE } };
    doc.objects['tri'] = { id: 'tri', name: 'T', kind: 'triangle', parents: ['pA', 'pB', 'pC'], vertices: ['pA', 'pB', 'pC'], visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POLYGON_STYLE } };
    doc.objects['triScaled'] = { id: 'triScaled', name: 'T_scaled', kind: 'transformed_object', parents: ['tri', 'pA', 'slK'], sourceId: 'tri', op: 'dilate', centerId: 'pA', factorExpr: 'k', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POLYGON_STYLE } };
    doc.objects['areaOrig'] = { id: 'areaOrig', name: 'area0', kind: 'measurement', parents: ['tri'], metric: 'polygon_area', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } };
    doc.objects['areaNew'] = { id: 'areaNew', name: 'area1', kind: 'measurement', parents: ['triScaled'], metric: 'polygon_area', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_MEASUREMENT_STYLE } };

    doc.constructionOrder.push('pA', 'pB', 'pC', 'dAB', 'exprR', 'cirR', 'lblDyn', 'slK', 'tri', 'triScaled', 'areaOrig', 'areaNew');

    const ev1 = evaluateDocument(doc);
    const cir1 = ev1.get('cirR');
    const lbl1 = ev1.get('lblDyn');
    const a0 = ev1.get('areaOrig');
    const a1 = ev1.get('areaNew');
    expect(cir1?.status === 'defined' && cir1.kind === 'circle_center_radius' ? cir1.radius : -1).toBeCloseTo(3, 10);
    expect(lbl1?.status === 'defined' && lbl1.kind === 'text_annotation' ? lbl1.text : '').toBe('d=6.00, r=3.00');
    expect(a0?.status === 'defined' && a0.kind === 'measurement' ? a0.value : -1).toBeCloseTo(12, 10);
    expect(a1?.status === 'defined' && a1.kind === 'measurement' ? a1.value : -1).toBeCloseTo(48, 10);

    // Move B from (6,0) to (10,0) and slider k from 2 to 3 -> verify entire chain updates!
    const doc2 = structuredClone(doc);
    if (doc2.objects['pB']?.kind === 'free_point') doc2.objects['pB'].x = 10;
    if (doc2.objects['slK']?.kind === 'numeric_slider') doc2.objects['slK'].value = 3;
    const ev2 = evaluateDocument(doc2);
    const cir2 = ev2.get('cirR');
    const lbl2 = ev2.get('lblDyn');
    const a0_2 = ev2.get('areaOrig');
    const a1_2 = ev2.get('areaNew');
    expect(cir2?.status === 'defined' && cir2.kind === 'circle_center_radius' ? cir2.radius : -1).toBeCloseTo(5, 10);
    expect(lbl2?.status === 'defined' && lbl2.kind === 'text_annotation' ? lbl2.text : '').toBe('d=10.00, r=5.00');
    expect(a0_2?.status === 'defined' && a0_2.kind === 'measurement' ? a0_2.value : -1).toBeCloseTo(20, 10);
    expect(a1_2?.status === 'defined' && a1_2.kind === 'measurement' ? a1_2.value : -1).toBeCloseTo(180, 10);
  });

  it('D1 & D4: rejects hostile expression payloads and neutralizes XSS in SVG export', () => {
    // Deeply nested expression rejected by depth limit
    const deep = '('.repeat(60) + '1' + ')'.repeat(60);
    expect(parseExpression(deep).ok).toBe(false);

    // Oversized expression rejected
    const huge = Array.from({ length: 200 }, () => '1').join(' + ');
    expect(parseExpression(huge).ok).toBe(false);

    // SVG export escapes XSS in object names & plain text labels
    const doc = createEmptyDocument();
    doc.objects['pXss'] = {
      id: 'pXss',
      name: '<script>alert(1)</script>',
      kind: 'free_point',
      parents: [],
      x: 1,
      y: 1,
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_POINT_STYLE },
    };
    doc.constructionOrder.push('pXss');
    const scene = buildExportScene(doc, DEFAULT_EXPORT_OPTIONS);
    const svg = exportSceneToSvg(scene);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
  });
});
