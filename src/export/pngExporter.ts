import type { ExportScene } from './exportScene';
import { exportSceneToSvgAsync } from './svgExporter';

export const MAX_PNG_DIMENSION = 10000;
export const MAX_PNG_PIXELS = 40_000_000;

export interface PngExportResult {
  ok: true;
  blob: Blob;
  bytes: Uint8Array;
  widthPx: number;
  heightPx: number;
  dpi: number;
}

export interface PngExportError {
  ok: false;
  message: string;
}

export function computePngDimensions(widthMm: number, heightMm: number, dpi: number): {
  widthPx: number;
  heightPx: number;
} {
  return {
    widthPx: Math.max(1, Math.round((widthMm * dpi) / 25.4)),
    heightPx: Math.max(1, Math.round((heightMm * dpi) / 25.4)),
  };
}

// Standard IEEE 802.3 CRC32 for valid PNG chunk encoding
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Inject a verified PNG pHYs chunk (pixels per meter) immediately after IHDR so
 * exported 150/300/600/1200 DPI PNGs carry true physical DPI metadata.
 */
export function injectPngPhysChunk(pngBytes: Uint8Array, dpi: number): Uint8Array {
  // PNG signature (8 bytes) + IHDR chunk (4 len + 4 type + 13 data + 4 crc = 25 bytes) = offset 33
  if (pngBytes.length < 33) return pngBytes;
  const ppm = Math.round(dpi / 0.0254);

  const chunk = new Uint8Array(4 + 4 + 9 + 4);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9, false); // chunk data length = 9
  chunk[4] = 0x70; // 'p'
  chunk[5] = 0x48; // 'H'
  chunk[6] = 0x59; // 'Y'
  chunk[7] = 0x73; // 's'
  view.setUint32(8, ppm, false); // X pixels per meter
  view.setUint32(12, ppm, false); // Y pixels per meter
  chunk[16] = 1; // unit specifier: meter
  const crcVal = crc32(chunk.subarray(4, 17));
  view.setUint32(17, crcVal, false);

  const out = new Uint8Array(pngBytes.length + chunk.length);
  out.set(pngBytes.subarray(0, 33), 0);
  out.set(chunk, 33);
  out.set(pngBytes.subarray(33), 33 + chunk.length);
  return out;
}

/**
 * Inspect PNG signature, IHDR pixel dimensions, and optional pHYs DPI metadata.
 */
export function readPngMetadata(pngBytes: Uint8Array): {
  validSignature: boolean;
  widthPx: number;
  heightPx: number;
  dpi?: number;
} {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  const validSignature =
    pngBytes.length >= 33 && sig.every((b, idx) => pngBytes[idx] === b);
  if (!validSignature) {
    return { validSignature: false, widthPx: 0, heightPx: 0 };
  }
  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  const widthPx = view.getUint32(16, false);
  const heightPx = view.getUint32(20, false);

  let offset = 8;
  let dpi: number | undefined;
  while (offset + 12 <= pngBytes.length) {
    const len = view.getUint32(offset, false);
    const type = String.fromCharCode(
      pngBytes[offset + 4]!,
      pngBytes[offset + 5]!,
      pngBytes[offset + 6]!,
      pngBytes[offset + 7]!
    );
    if (type === 'pHYs' && len === 9 && offset + 17 <= pngBytes.length) {
      const ppmX = view.getUint32(offset + 8, false);
      const unit = pngBytes[offset + 16];
      if (unit === 1 && ppmX > 0) {
        dpi = Math.round(ppmX * 0.0254);
      }
      break;
    }
    offset += 12 + len;
  }

  return { validSignature, widthPx, heightPx, dpi };
}

export async function exportSceneToPng(
  scene: ExportScene,
  dpi = 300
): Promise<PngExportResult | PngExportError> {
  const { widthPx, heightPx } = computePngDimensions(scene.widthMm, scene.heightMm, dpi);
  if (
    widthPx > MAX_PNG_DIMENSION ||
    heightPx > MAX_PNG_DIMENSION ||
    widthPx * heightPx > MAX_PNG_PIXELS
  ) {
    return {
      ok: false,
      message: `Requested PNG (${widthPx}×${heightPx} px at ${dpi} DPI) exceeds safety limit (${MAX_PNG_DIMENSION}px / 40M pixels). Reduce physical dimensions or DPI.`,
    };
  }

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed if font loading API unavailable
    }
  }

  const svgStr = await exportSceneToSvgAsync(scene);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to rasterize SVG image'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = widthPx;
    canvas.height = heightPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, message: 'Canvas 2D context unavailable.' };

    if (!scene.options.transparentBackground) {
      ctx.fillStyle = scene.preset.backgroundColor;
      ctx.fillRect(0, 0, widthPx, heightPx);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, widthPx, heightPx);

    const rawBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!rawBlob) return { ok: false, message: 'PNG encoding failed.' };

    const rawBytes = new Uint8Array(await rawBlob.arrayBuffer());
    const bytesWithPhys = injectPngPhysChunk(rawBytes, dpi);
    const ab = bytesWithPhys.buffer.slice(
      bytesWithPhys.byteOffset,
      bytesWithPhys.byteOffset + bytesWithPhys.byteLength
    ) as ArrayBuffer;
    const finalBlob = new Blob([ab], { type: 'image/png' });

    return {
      ok: true,
      blob: finalBlob,
      bytes: bytesWithPhys,
      widthPx,
      heightPx,
      dpi,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'PNG rasterization error',
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
