import { describe, expect, test } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { importGgb, importGgbXml } from '../../src/persistence/geogebra/importer';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
import { serializeProjectFile, parseAndValidateProjectFile } from '../../src/persistence/projectFileFormat';
import { createLessonSlide, serializeLessonDeckFile, parseLessonDeckFile } from '../../src/persistence/lessonDeckFormat';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';

const pt = (label: string, x: number, y: number) =>
  `<element type="point" label="${label}"><coords x="${x}" y="${y}" z="1"/><show object="true" label="true"/></element>`;

describe('Phase A5 — GeoGebra Compatibility Expansion', () => {
  test('built-in xAxis and yAxis references (Intersect, Point, Parallel, Perpendicular)', () => {
    const xml = `<geogebra><construction>
      <command name="Intersect"><input a0="xAxis" a1="yAxis"/><output a0="O"/></command>${pt('O', 0, 0)}
      <command name="Point"><input a0="xAxis"/><output a0="A"/></command>${pt('A', 3, 0)}
      <command name="Point"><input a0="yAxis"/><output a0="B"/></command>${pt('B', 0, 4)}
      <command name="Line"><input a0="B" a1="xAxis"/><output a0="h"/></command>
      <element type="line" label="h"><coords x="0" y="-1" z="4"/><show object="true" label="false"/></element>
      <command name="OrthogonalLine"><input a0="A" a1="xAxis"/><output a0="v"/></command>
      <element type="line" label="v"><coords x="1" y="0" z="-3"/><show object="true" label="false"/></element>
      <command name="Intersect"><input a0="h" a1="v"/><output a0="C"/></command>${pt('C', 3, 4)}
    </construction></geogebra>`;

    const report = importGgbXml(xml, 'AxesTest', 'en');
    expect(report.imported).toBe(6);
    expect(report.total).toBe(6);
    expect(report.omitted).toEqual([]);
    expect(report.notes).toEqual([]);
    expect(report.diagnostics?.helperCount).toBeGreaterThanOrEqual(5);

    const doc = report.document;
    const byName = (n: string) => Object.values(doc.objects).find(o => o.name === n)!;
    expect(byName('O').kind).toBe('intersection_point');
    expect(byName('A').kind).toBe('point_on_object');
    expect(byName('B').kind).toBe('point_on_object');
    expect(byName('h').kind).toBe('parallel_line');
    expect(byName('v').kind).toBe('perpendicular_line');

    const ev = evaluateDocument(doc);
    expect(ev.get(byName('O').id)).toMatchObject({ status: 'defined', x: 0, y: 0 });
    expect(ev.get(byName('C').id)).toMatchObject({ status: 'defined', x: 3, y: 4 });
  });

  test('Regular Polygon(A, B, 4) generates dynamic polygon_vertex points and edges', () => {
    const xml = `<geogebra><construction>
      ${pt('A', 0, 0)}
      ${pt('B', 2, 0)}
      <command name="Polygon"><input a0="A" a1="B" a2="4"/><output a0="poly1" a1="e1" a2="e2" a3="e3" a4="e4" a5="C" a6="D"/></command>
      <element type="polygon" label="poly1"><show object="true" label="false"/></element>
      <element type="segment" label="e1"><coords x="0" y="2" z="0"/><show object="true" label="false"/></element>
      <element type="segment" label="e2"><coords x="-2" y="0" z="4"/><show object="true" label="false"/></element>
      <element type="segment" label="e3"><coords x="0" y="-2" z="4"/><show object="true" label="false"/></element>
      <element type="segment" label="e4"><coords x="2" y="0" z="0"/><show object="true" label="false"/></element>
      ${pt('C', 2, 2)}
      ${pt('D', 0, 2)}
      <command name="Segment"><input a0="A" a1="C"/><output a0="diag"/></command>
      <element type="segment" label="diag"><coords x="-2" y="2" z="0"/><show object="true" label="false"/></element>
    </construction></geogebra>`;

    const report = importGgbXml(xml, 'RegPolyTest', 'en');
    expect(report.imported).toBe(10);
    expect(report.total).toBe(10);
    expect(report.omitted).toEqual([]);
    expect(report.notes).toEqual([]);

    const doc = report.document;
    const byName = (n: string) => Object.values(doc.objects).find(o => o.name === n)!;
    expect(byName('poly1').kind).toBe('regular_polygon');
    expect(byName('C').kind).toBe('polygon_vertex');
    expect(byName('D').kind).toBe('polygon_vertex');

    // Drag B from (2,0) to (4,0) -> C must move to (4,4) and D to (0,4)
    const moved = evaluateDocument(doc, { [byName('B').id]: { x: 4, y: 0 } });
    const cMoved = moved.get(byName('C').id);
    const dMoved = moved.get(byName('D').id);
    expect(cMoved?.status).toBe('defined');
    expect(dMoved?.status).toBe('defined');
    expect(cMoved && 'x' in cMoved ? cMoved.x : NaN).toBeCloseTo(4, 10);
    expect(cMoved && 'y' in cMoved ? cMoved.y : NaN).toBeCloseTo(4, 10);
    expect(dMoved && 'x' in dMoved ? dMoved.x : NaN).toBeCloseTo(0, 10);
    expect(dMoved && 'y' in dMoved ? dMoved.y : NaN).toBeCloseTo(4, 10);
  });

  test('Rotate (literal degrees and dynamic angle expression), Mirror, Translate, Dilate', () => {
    const xml = `<geogebra><construction>
      ${pt('O', 0, 0)}
      ${pt('A', 2, 0)}
      ${pt('B', 0, 2)}
      <command name="Angle"><input a0="A" a1="O" a2="B"/><output a0="α"/></command>
      <element type="angle" label="α"><angleStyle val="0"/><value val="${Math.PI / 2}"/><show object="true" label="true"/></element>
      <command name="Rotate"><input a0="A" a1="90°" a2="O"/><output a0="A'"/></command>${pt("A'", 0, 2)}
      <command name="Rotate"><input a0="B" a1="(-α)" a2="O"/><output a0="B'"/></command>${pt("B'", 2, 0)}
      <command name="Mirror"><input a0="A" a1="yAxis"/><output a0="A_ref"/></command>${pt('A_ref', -2, 0)}
      <command name="Dilate"><input a0="A" a1="2" a2="O"/><output a0="A_dil"/></command>${pt('A_dil', 4, 0)}
    </construction></geogebra>`;

    const report = importGgbXml(xml, 'TransformTest', 'en');
    expect(report.imported).toBe(8);
    expect(report.omitted).toEqual([]);
    expect(report.notes).toEqual([]);

    const doc = report.document;
    const byName = (n: string) => Object.values(doc.objects).find(o => o.name === n)!;
    expect(byName("A'").kind).toBe('transformed_object');
    expect(byName("B'").kind).toBe('transformed_object');

    // Drag A to (3, 0) -> A' moves to (0, 3), A_ref to (-3, 0), A_dil to (6, 0)
    const moved = evaluateDocument(doc, { [byName('A').id]: { x: 3, y: 0 } });
    const ap = moved.get(byName("A'").id);
    expect(ap && 'x' in ap ? ap.x : NaN).toBeCloseTo(0, 6);
    expect(ap && 'y' in ap ? ap.y : NaN).toBeCloseTo(3, 6);
    const aref = moved.get(byName('A_ref').id);
    expect(aref && 'x' in aref ? aref.x : NaN).toBeCloseTo(-3, 6);
    const adil = moved.get(byName('A_dil').id);
    expect(adil && 'x' in adil ? adil.x : NaN).toBeCloseTo(6, 6);
  });

  test('Circle(center, segment), Circle(center, k + m), InteriorAngles, Angle(l1, l2), and LaTeX text', () => {
    const xml = `<geogebra><construction>
      ${pt('A', 0, 0)}
      ${pt('B', 3, 0)}
      ${pt('C', 0, 4)}
      <command name="Polygon"><input a0="A" a1="B" a2="C"/><output a0="t1" a1="c" a2="a" a3="b"/></command>
      <element type="polygon" label="t1"><show object="true" label="false"/></element>
      <element type="segment" label="c"><coords x="0" y="3" z="0"/><show object="true" label="false"/></element>
      <element type="segment" label="a"><coords x="-4" y="-3" z="12"/><show object="true" label="false"/></element>
      <element type="segment" label="b"><coords x="4" y="0" z="0"/><show object="true" label="false"/></element>
      <command name="InteriorAngles"><input a0="t1"/><output a0="α" a1="β" a2="γ"/></command>
      <element type="angle" label="α"><angleStyle val="1"/><value val="${Math.PI / 2}"/><show object="true" label="true"/></element>
      <element type="angle" label="β"><angleStyle val="1"/><value val="${Math.atan2(4, 3)}"/><show object="true" label="true"/></element>
      <element type="angle" label="γ"><angleStyle val="1"/><value val="${Math.atan2(3, 4)}"/><show object="true" label="true"/></element>
      <command name="Angle"><input a0="c" a1="b"/><output a0="δ"/></command>
      <element type="angle" label="δ"><angleStyle val="1"/><value val="${Math.PI / 2}"/><show object="true" label="true"/></element>
      <command name="Circle"><input a0="A" a1="c"/><output a0="circ1"/></command>
      <element type="conic" label="circ1"><show object="true" label="false"/></element>
      <command name="Circle"><input a0="A" a1="c + b"/><output a0="circ2"/></command>
      <element type="conic" label="circ2"><show object="true" label="false"/></element>
      <expression label="text1" exp="&quot;$I_1 = 90^\\circ$&quot;"/>
      <element type="text" label="text1"><show object="true" label="true"/><isLaTeX val="true"/><startPoint x="1" y="1" z="1"/></element>
    </construction></geogebra>`;

    const zip = zipSync({ 'geogebra.xml': strToU8(xml) });
    const report = importGgb(zip, 'CombinedA5', 'en');
    expect(report.imported).toBe(14);
    expect(report.total).toBe(14);
    expect(report.omitted).toEqual([]);
    expect(report.notes).toEqual([]);

    const doc = report.document;
    const byName = (n: string) => Object.values(doc.objects).find(o => o.name === n)!;
    const ev = evaluateDocument(doc);
    expect(ev.get(byName('circ1').id)).toMatchObject({ status: 'defined', radius: 3 });
    expect(ev.get(byName('circ2').id)).toMatchObject({ status: 'defined', radius: 7 });
    expect(ev.get(byName('δ').id)).toMatchObject({ status: 'defined', angleDeg: 90 });
    expect(byName('text1').kind).toBe('text_annotation');

    // Drag B to (6, 0) -> circ1 radius becomes 6, circ2 radius becomes 10
    const moved = evaluateDocument(doc, { [byName('B').id]: { x: 6, y: 0 } });
    expect(moved.get(byName('circ1').id)).toMatchObject({ status: 'defined', radius: 6 });
    expect(moved.get(byName('circ2').id)).toMatchObject({ status: 'defined', radius: 10 });

    // Round-trip .thaigeo + .thaigeodeck + SVG/TikZ export
    const nowIso = new Date().toISOString();
    const savedProj = serializeProjectFile(doc, {
      projectId: 'a5-test',
      title: 'CombinedA5',
      description: '',
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
    });
    expect(parseAndValidateProjectFile(savedProj).ok).toBe(true);

    const slide = createLessonSlide({ title: 'Slide 1', document: doc });
    const serializedDeck = serializeLessonDeckFile({
      deckId: 'a5-deck',
      title: 'A5 Deck',
      description: '',
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
      slides: [slide],
    });
    expect(parseLessonDeckFile(serializedDeck.content).ok).toBe(true);

    const scene = buildExportScene(doc);
    expect(exportSceneToSvg(scene)).toContain('<svg');
    expect(exportSceneToTikz(scene)).toContain('\\begin{tikzpicture}');
  });

  test('Structured diagnostics categorize unsupported commands, missing dependencies, and unsafe text accurately', () => {
    const xml = `<geogebra><construction>
      ${pt('A', 0, 0)}
      ${pt('B', 2, 0)}
      <command name="Locus"><input a0="A" a1="B"/><output a0="loc1"/></command>
      <element type="locus" label="loc1"/>
      <command name="Point"><input a0="loc1"/><output a0="P"/></command>
      ${pt('P', 1, 0)}
      <expression label="badText" exp="&quot;val = &quot; + A"/>
      <element type="text" label="badText"><show object="true" label="true"/><startPoint x="0" y="0" z="1"/></element>
    </construction></geogebra>`;

    const report = importGgbXml(xml, 'DiagTest', 'en');
    expect(report.imported).toBe(2);
    expect(report.total).toBe(5);
    expect(report.omitted).toHaveLength(3);
    expect(report.diagnostics?.categories.unsupportedCommands).toHaveLength(1);
    expect(report.diagnostics?.categories.missingDependencies).toHaveLength(1);
    expect(report.diagnostics?.categories.unsupportedElements).toHaveLength(1);
    // P must NOT be frozen as a free point!
    expect(Object.values(report.document.objects).some(o => o.name === 'P')).toBe(false);
  });
});
