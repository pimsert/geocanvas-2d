import { Inflate } from 'fflate';

export const MAX_GGB_BYTES = 10 * 1024 * 1024;
const MAX_XML_BYTES = 4 * 1024 * 1024;
const MAX_ENTRIES = 256;

// Read only the root geogebra.xml from the central directory. Other entries,
// including scripts, thumbnails and macros, are never extracted or executed.
export function readGgbXml(bytes: Uint8Array): string {
  if (bytes.length > MAX_GGB_BYTES || bytes.length < 22) throw new Error('Invalid or oversized .ggb archive');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (n: number) => view.getUint16(n, true);
  const u32 = (n: number) => view.getUint32(n, true);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let end = bytes.length - 22;
  while (end >= Math.max(0, bytes.length - 65557)) {
    if (u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length) break;
    end--;
  }
  if (end < Math.max(0, bytes.length - 65557) || u16(end + 4) || u16(end + 6)) throw new Error('Invalid ZIP directory');
  const count = u16(end + 10);
  const start = u32(end + 16);
  if (count > MAX_ENTRIES || u16(end + 8) !== count || start + u32(end + 12) !== end) throw new Error('Unsupported ZIP directory');
  let pos = start;
  let xml: Uint8Array | undefined;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > end || u32(pos) !== 0x02014b50) throw new Error('Invalid ZIP entry');
    const flags = u16(pos + 8), method = u16(pos + 10), crc = u32(pos + 16);
    const compressed = u32(pos + 20), size = u32(pos + 24);
    const nameLen = u16(pos + 28), extraLen = u16(pos + 30), commentLen = u16(pos + 32);
    const offset = u32(pos + 42);
    const next = pos + 46 + nameLen + extraLen + commentLen;
    if (next > end) throw new Error('Truncated ZIP entry');
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos = next;
    if (name !== 'geogebra.xml') continue;
    if (xml || flags & 1 || ![0, 8].includes(method) || size > MAX_XML_BYTES ||
        offset + 30 > start || u32(offset) !== 0x04034b50 ||
        u16(offset + 8) !== method || u16(offset + 6) !== flags) throw new Error('Unsupported geogebra.xml ZIP entry');
    const localNameLen = u16(offset + 26);
    const dataStart = offset + 30 + localNameLen + u16(offset + 28);
    if (dataStart + compressed > start || decoder.decode(bytes.subarray(offset + 30, offset + 30 + localNameLen)) !== name) {
      throw new Error('Invalid geogebra.xml ZIP offsets');
    }
    const data = bytes.subarray(dataStart, dataStart + compressed);
    if (method === 0) {
      if (size !== data.length) throw new Error('Invalid stored XML size');
      xml = data;
    } else {
      const chunks: Uint8Array[] = [];
      let total = 0;
      const inflate = new Inflate((chunk) => {
        total += chunk.length;
        if (total > MAX_XML_BYTES || total > size) throw new Error('Expanded XML exceeds size limit');
        chunks.push(chunk);
      });
      // Bound each inflation step as well as cumulative expanded size.
      for (let p = 0; p < data.length; p += 1024) inflate.push(data.subarray(p, p + 1024), p + 1024 >= data.length);
      if (total !== size) throw new Error('Invalid expanded XML size');
      xml = new Uint8Array(total);
      let index = 0;
      for (const chunk of chunks) { xml.set(chunk, index); index += chunk.length; }
    }
    let actual = 0xffffffff;
    for (const b of xml) {
      actual ^= b;
      for (let bit = 0; bit < 8; bit++) actual = (actual >>> 1) ^ ((actual & 1) ? 0xedb88320 : 0);
    }
    if ((actual ^ 0xffffffff) >>> 0 !== crc) throw new Error('Corrupted geogebra.xml CRC');
  }
  if (pos !== end || !xml) throw new Error('Missing or invalid geogebra.xml');
  return decoder.decode(xml);
}
