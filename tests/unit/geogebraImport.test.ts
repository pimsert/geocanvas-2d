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
