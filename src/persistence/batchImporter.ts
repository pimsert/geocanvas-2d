import type { GeometryDocument } from '../geometry/model/document';
import { MAX_GGB_BYTES } from './geogebra/archive';
import { importGgb } from './geogebra/importer';
import { parseAndValidateProjectFile } from './projectFileFormat';

export const MAX_BATCH_FILES = 50;
export const MAX_BATCH_TOTAL_BYTES = 50 * 1024 * 1024; // 50 MiB

export type BatchItemStatus = 'full' | 'partial' | 'failed';

export interface BatchFileInput {
  name: string;
  size: number;
  readBytes: () => Promise<Uint8Array>;
  readText: () => Promise<string>;
}

export interface BatchImportItem {
  id: string;
  fileName: string;
  format: 'ggb' | 'thaigeo' | 'unknown';
  status: BatchItemStatus;
  slideTitle: string;
  include: boolean;
  importedCount: number;
  totalCount: number;
  omitted: string[];
  notes: string[];
  error?: string;
  document?: GeometryDocument;
}

export interface BatchImportSummary {
  items: BatchImportItem[];
  cancelled: boolean;
  truncatedCount: number;
  fullCount: number;
  partialCount: number;
  failedCount: number;
}

export function fileToBatchInput(file: File): BatchFileInput {
  return {
    name: file.name,
    size: file.size,
    readBytes: async () => new Uint8Array(await file.arrayBuffer()),
    readText: async () => file.text(),
  };
}

export async function runBatchImport(
  files: readonly BatchFileInput[],
  locale: 'th' | 'en',
  opts?: {
    signal?: AbortSignal;
    onProgress?: (done: number, total: number) => void;
    maxFiles?: number;
    maxTotalBytes?: number;
  }
): Promise<BatchImportSummary> {
  const maxFiles = opts?.maxFiles ?? MAX_BATCH_FILES;
  const maxTotalBytes = opts?.maxTotalBytes ?? MAX_BATCH_TOTAL_BYTES;
  const capped = files.slice(0, maxFiles);
  const truncatedCount = Math.max(0, files.length - capped.length);

  const items: BatchImportItem[] = [];
  let cumulativeBytes = 0;
  let cancelled = false;

  for (let i = 0; i < capped.length; i++) {
    if (opts?.signal?.aborted) {
      cancelled = true;
      break;
    }

    const file = capped[i]!;
    const baseTitle = file.name.replace(/\.(ggb|thaigeo|json)$/i, '').trim() || `Slide ${i + 1}`;
    const itemId = `batch_${i}_${Date.now()}`;

    // Yield to event loop so UI updates and cancellation stay responsive
    await Promise.resolve();
    if (opts?.signal?.aborted) {
      cancelled = true;
      break;
    }

    cumulativeBytes += file.size;
    if (cumulativeBytes > maxTotalBytes) {
      items.push({
        id: itemId,
        fileName: file.name,
        format: /\.ggb$/i.test(file.name) ? 'ggb' : /\.(thaigeo|json)$/i.test(file.name) ? 'thaigeo' : 'unknown',
        status: 'failed',
        slideTitle: baseTitle,
        include: false,
        importedCount: 0,
        totalCount: 0,
        omitted: [],
        notes: [],
        error:
          locale === 'th'
            ? 'ขนาดรวมของ Batch เกินขีดจำกัด (50 MB)'
            : 'Batch total size limit (50 MB) exceeded',
      });
      opts?.onProgress?.(i + 1, capped.length);
      continue;
    }

    if (/\.ggb$/i.test(file.name)) {
      try {
        if (file.size > MAX_GGB_BYTES) {
          throw new Error('Maximum .ggb size is 10 MB');
        }
        const bytes = await file.readBytes();
        const report = importGgb(bytes, baseTitle, locale);
        const status: BatchItemStatus = report.omitted.length === 0 ? 'full' : 'partial';
        items.push({
          id: itemId,
          fileName: file.name,
          format: 'ggb',
          status,
          slideTitle: baseTitle,
          include: true,
          importedCount: report.imported,
          totalCount: report.total,
          omitted: report.omitted,
          notes: report.notes,
          document: report.document,
        });
      } catch (err) {
        items.push({
          id: itemId,
          fileName: file.name,
          format: 'ggb',
          status: 'failed',
          slideTitle: baseTitle,
          include: false,
          importedCount: 0,
          totalCount: 0,
          omitted: [],
          notes: [],
          error: err instanceof Error ? err.message : String(err),
        });
      }
    } else if (/\.(thaigeo|json)$/i.test(file.name)) {
      try {
        if (file.size > MAX_GGB_BYTES) {
          throw new Error('Maximum .thaigeo size is 10 MB');
        }
        const text = await file.readText();
        const parsed = parseAndValidateProjectFile(text);
        if (!parsed.ok) {
          throw new Error(parsed.message);
        }
        const count = Object.keys(parsed.project.document.objects).length;
        items.push({
          id: itemId,
          fileName: file.name,
          format: 'thaigeo',
          status: 'full',
          slideTitle: parsed.project.title || baseTitle,
          include: true,
          importedCount: count,
          totalCount: count,
          omitted: [],
          notes: [],
          document: parsed.project.document,
        });
      } catch (err) {
        items.push({
          id: itemId,
          fileName: file.name,
          format: 'thaigeo',
          status: 'failed',
          slideTitle: baseTitle,
          include: false,
          importedCount: 0,
          totalCount: 0,
          omitted: [],
          notes: [],
          error: err instanceof Error ? err.message : String(err),
        });
      }
    } else {
      items.push({
        id: itemId,
        fileName: file.name,
        format: 'unknown',
        status: 'failed',
        slideTitle: baseTitle,
        include: false,
        importedCount: 0,
        totalCount: 0,
        omitted: [],
        notes: [],
        error:
          locale === 'th'
            ? 'รองรับเฉพาะไฟล์ .ggb และ .thaigeo เท่านั้น'
            : 'Only .ggb and .thaigeo files are supported',
      });
    }

    opts?.onProgress?.(i + 1, capped.length);
  }

  return {
    items,
    cancelled,
    truncatedCount,
    fullCount: items.filter((it) => it.status === 'full').length,
    partialCount: items.filter((it) => it.status === 'partial').length,
    failedCount: items.filter((it) => it.status === 'failed').length,
  };
}
