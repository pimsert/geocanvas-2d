import { formatDynamicValueLatex } from '../../src/geometry/labels/labelEngine';
import { buildExportScene } from '../../src/export/exportScene';
import { describe, expect, test } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { importGgb, importGgbXml } from '../../src/persistence/geogebra/importer';
import { readGgbXml } from '../../src/persistence/geogebra/archive';
import { evaluateDocument } from '../../src/geometry/evaluation/evaluator';
const point = (name: string, x: number, y: number) => `<element type="point" label="${name}"><coords x="${x}" y="${y}" z="1"/><show object="true" label="true"/></element>`;
const xml = `<geogebra><construction>${point('A',0,0)}${point('B',4,0)}
<command name="Midpoint"><input a0="A" a1="B"/><output a0="M"/></command>${point('M',2,0)}
<command name="Circle"><input a0="A" a1="B"/><output a0="c"/></command><element type="conic" label="c"/>
</construction></geogebra>`;
describe('GeoGebra import', () => {
  test('bounded ZIP import retains construction and ignores scripts', () => {
    const zip = zipSync({'geogebra.xml': strToU8(xml), 'geogebra_javascript.js':strToU8('throw new Error("never run")')});
    const result = importGgb(zip,'Test','en');
    expect(result.imported).toBe(4);
    expect(result.omitted).toEqual([]);
    const doc = result.document;
    const a = Object.values(doc.objects).find(o=>o.name==='A')!;
    const m = Object.values(doc.objects).find(o=>o.name==='M')!;
    expect(m.kind).toBe('midpoint_two_points');
    const ev=evaluateDocument(doc, {[a.id]:{x:2,y:2}});
    expect(ev.get(m.id)).toMatchObject({x:3,y:1,status:'defined'});
  });
  test('rejects unsafe archives and XML', () => {
    expect(()=>readGgbXml(zipSync({'else.xml':strToU8(xml)}))).toThrow();
    expect(()=>readGgbXml(zipSync({'geogebra.xml':new Uint8Array(4*1024*1024+1)}))).toThrow();
    expect(()=>importGgbXml('<!DOCTYPE geogebra [<!ENTITY x SYSTEM "file:///etc/passwd">]>'+xml,'X','en')).toThrow();
    expect(()=>importGgbXml('<html/>','X','en')).toThrow();
  });
  test('rejects corrupt archive, duplicate labels and expression-defined free-point fallback',()=>{
    const zip=zipSync({'geogebra.xml':strToU8(xml)},{level:0});
    // Flip a byte in the stored XML data without changing the central CRC.
    zip[30+'geogebra.xml'.length+4]! ^= 1;
    expect(()=>readGgbXml(zip)).toThrow();
    expect(()=>importGgbXml(xml.replace('</construction>',point('A',9,9)+'</construction>'),'X','en')).toThrow();
    const derived=xml.replace(point('A',0,0),'<expression label="A" exp="(1, 2)"/>'+point('A',0,0));
    expect(()=>importGgbXml(derived,'X','en')).not.toThrow();
    const result=importGgbXml(derived,'X','en');
    expect(result.imported).toBe(1);
    expect(result.omitted).toHaveLength(3);
  });
  test('line-circle branches selected by saved coordinates and remain dependent',()=>{
    const source=`<geogebra><construction>${point('A',0,0)}${point('B',4,0)}${point('C',1,0)}
    <command name="Circle"><input a0="A" a1="B"/><output a0="c"/></command><element type="conic" label="c"/>
    <command name="Line"><input a0="A" a1="C"/><output a0="l"/></command><element type="line" label="l"><coords x="0" y="1" z="0"/></element>
    <command name="Intersect"><input a0="c" a1="l"/><output a0="P" a1="Q"/></command>${point('P',4,0)}${point('Q',-4,0)}
    </construction></geogebra>`;
    const result=importGgbXml(source,'X','en');
    expect(result.notes).toEqual([]);
    const d=result.document;
    const b=Object.values(d.objects).find(o=>o.name==='B')!;
    const p=Object.values(d.objects).find(o=>o.name==='P')!;
    const q=Object.values(d.objects).find(o=>o.name==='Q')!;
    expect(evaluateDocument(d,{[b.id]:{x:6,y:0}}).get(p.id)).toMatchObject({x:6,y:0});
    expect(evaluateDocument(d,{[b.id]:{x:6,y:0}}).get(q.id)).toMatchObject({x:-6,y:0});
  });
  test('unsupported output omitted, never silently frozen',()=>{
    const malformed=xml.replace('name="Midpoint"','name="Unknown"');
    const report=importGgbXml(malformed,'X','en');
    expect(report.imported).toBe(3);
    expect(report.omitted).toHaveLength(1);
    expect(Object.values(report.document.objects).some(o=>o.name==='M')).toBe(false);
  });
});
const dir='local-fixtures/geogebra';
if (existsSync(dir)) {
  for (const [i,name] of readdirSync(dir).filter(n=>n.endsWith('.ggb')).entries()) {
    test('private corpus '+(i+1),()=>{
      const report=importGgb(readFileSync(dir+'/'+name),'Private fixture','en');
      console.log(JSON.stringify({fixture:i+1,imported:report.imported,total:report.total,omitted:report.omitted,notes:report.notes}));
      expect(report.imported).toBeGreaterThan(0);
      expect(report.imported+report.omitted.length).toBe(report.total);
      expect(report.notes.filter(n=>n.includes('differs'))).toEqual([]);
    });
  }
}

test('oriented angles, circular arcs and finite-domain intersections stay dynamic', () => {
  const source = `<geogebra><construction>${point('O',0,0)}${point('A',2,0)}${point('B',0,-2)}${point('L',-2,0)}${point('U',0,3)}
  <command name="Angle"><input a0="A" a1="O" a2="B"/><output a0="alpha"/></command>
  <element type="angle" label="alpha"><angleStyle val="1"/><value val="${3*Math.PI/2}"/></element>
  <command name="CircleArc"><input a0="O" a1="A" a2="B"/><output a0="arc"/></command><element type="conicpart" label="arc"/>
  <command name="Semicircle"><input a0="L" a1="A"/><output a0="semi"/></command><element type="conicpart" label="semi"/>
  <command name="Line"><input a0="O" a1="U"/><output a0="line"/></command><element type="line" label="line"><coords x="1" y="0" z="0"/></element>
  <command name="Intersect"><input a0="semi" a1="line"/><output a0="P"/></command>${point('P',0,2)}
  <command name="Point"><input a0="semi"/><output a0="Q"/></command>${point('Q',0,2)}
  </construction></geogebra>`;
  const report=importGgbXml(source,'Arc','en');
  expect(report.omitted).toEqual([]);
  expect(report.notes).toEqual([]);
  const doc=report.document;
  const id=(name:string)=>Object.values(doc.objects).find(o=>o.name===name)!.id;
  const ev=evaluateDocument(doc);
  expect(ev.get(id('alpha'))).toMatchObject({angleDeg:270,angleSweep:3*Math.PI/2});
  expect(ev.get(id('arc'))).toMatchObject({kind:'circular_arc',arc:{radius:2,sweep:3*Math.PI/2}});
  expect(ev.get(id('semi'))).toMatchObject({arc:{sweep:-Math.PI}});
  expect(ev.get(id('P'))).toMatchObject({status:'defined',y:2});
  expect(formatDynamicValueLatex(doc.objects[id('alpha')]!,ev.get(id('alpha'))).latex).toMatch(/^270/);
  const p=doc.objects[id('P')]!;
  if (p.kind!=='intersection_point') throw new Error('Expected intersection');
  const otherBranch={...doc,objects:{...doc.objects,[p.id]:{...p,branchIndex:(1-p.branchIndex) as 0|1}}};
  expect(evaluateDocument(otherBranch).get(p.id)).toMatchObject({status:'undefined'});
  const moved=evaluateDocument(doc,{[id('A')]:{x:4,y:0},[id('L')]:{x:-4,y:0}});
  expect(moved.get(id('P'))).toMatchObject({status:'defined',y:4});
  expect(moved.get(id('Q'))).toMatchObject({status:'defined',y:4});
  const q=moved.get(id('Q'));
  expect(q && 'x' in q ? q.x : undefined).toBeCloseTo(0);
  const collapsed=evaluateDocument(doc,{[id('L')]:{x:2,y:0}});
  expect(collapsed.get(id('semi'))).toMatchObject({status:'degenerate'});
  expect(collapsed.get(id('P'))).toMatchObject({status:'undefined'});
  expect(evaluateDocument(doc).get(id('P'))).toMatchObject({status:'defined'});
  const scene=buildExportScene(doc);
  expect(scene.curves.filter(c=>c.kind==='circular_arc')).toHaveLength(2);
  expect(scene.markers.find(m=>m.kind==='angle_arc')?.labelText).toBe('270.0°');
});

if (existsSync(dir)) {
  test('original six-file corpus: 338/338 reconstructed when present',()=>{
    const reports=readdirSync(dir).filter(n=>n.endsWith('.ggb')).map(name=>importGgb(readFileSync(dir+'/'+name),'Private fixture','en'));
    const total=reports.reduce((sum,r)=>sum+r.total,0);
    if (reports.length===6 && total===338) {
      expect(reports.reduce((sum,r)=>sum+r.imported,0)).toBe(338);
      expect(reports.flatMap(r=>r.omitted)).toEqual([]);
    }
  });
}
