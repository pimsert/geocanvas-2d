import type { GeometryDocument } from '../geometry/model/document';
import { sanitizeProjectFilename, serializeProjectFile } from './projectFileFormat';
import { serializeLessonDeckFile, type LessonDeck } from './lessonDeckFormat';

export type SaveDestinationStatus = 'saved' | 'cancelled' | 'failed' | 'skipped';

export interface FileSaveOutcome {
  status: SaveDestinationStatus;
  method?: 'file_picker' | 'file_handle' | 'download';
  filename?: string;
  fileHandle?: FileSystemFileHandleLike | null;
  permissionExpired?: boolean;
  message?: string;
}

export interface LibrarySaveOutcome {
  status: SaveDestinationStatus;
  message?: string;
}

export interface UnifiedSaveResult {
  file: FileSaveOutcome;
  library: LibrarySaveOutcome;
}

interface SaveFilePickerOptions {
  suggestedName?: string;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}

export interface FileSystemWritableFileStreamLike {
  write: (data: string | Blob) => Promise<void>;
  close: () => Promise<void>;
}

export interface FileSystemFileHandleLike {
  name?: string;
  createWritable: () => Promise<FileSystemWritableFileStreamLike>;
  queryPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

type WindowWithFilePicker = Window & {
  showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandleLike>;
};

export function ensureExtension(rawName: string, extension: '.thaigeo' | '.thaigeodeck'): string {
  const trimmed = rawName.trim();
  const base = trimmed.replace(/\.(thaigeo|thaigeodeck|json|ggb)$/i, '').trim() || 'thaigeo-project';
  const safeBase = sanitizeProjectFilename(base).replace(/\.(thaigeo|thaigeodeck)$/i, '');
  return `${safeBase}${extension}`;
}

export async function writeTextToExistingHandle(
  handle: FileSystemFileHandleLike,
  content: string
): Promise<FileSaveOutcome> {
  try {
    if (typeof handle.queryPermission === 'function') {
      const state = await handle.queryPermission({ mode: 'readwrite' });
      if (state === 'denied') {
        return {
          status: 'failed',
          method: 'file_handle',
          filename: handle.name,
          permissionExpired: true,
          message: 'File write permission was denied',
        };
      }
      if (state === 'prompt' && typeof handle.requestPermission === 'function') {
        const req = await handle.requestPermission({ mode: 'readwrite' });
        if (req !== 'granted') {
          return {
            status: 'failed',
            method: 'file_handle',
            filename: handle.name,
            permissionExpired: true,
            message: 'File write permission was not granted',
          };
        }
      }
    }
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
    return {
      status: 'saved',
      method: 'file_handle',
      filename: handle.name,
      fileHandle: handle,
    };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'AbortError') {
      return {
        status: 'cancelled',
        method: 'file_handle',
        filename: handle.name,
      };
    }
    return {
      status: 'failed',
      method: 'file_handle',
      filename: handle.name,
      permissionExpired: name === 'NotAllowedError' || name === 'SecurityError',
      message: err instanceof Error ? err.message : 'Failed to write existing file handle',
    };
  }
}

export async function saveTextToDeviceFile(params: {
  filename: string;
  content: string;
  extension: '.thaigeo' | '.thaigeodeck';
  description: string;
  existingHandle?: FileSystemFileHandleLike | null;
}): Promise<FileSaveOutcome> {
  const finalName = ensureExtension(params.filename, params.extension);
  if (params.existingHandle) {
    return writeTextToExistingHandle(params.existingHandle, params.content);
  }

  const win = typeof window !== 'undefined' ? (window as WindowWithFilePicker) : undefined;

  if (win && typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: finalName,
        types: [
          {
            description: params.description,
            accept: { 'application/json': [params.extension] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(params.content);
      await writable.close();
      return {
        status: 'saved',
        method: 'file_picker',
        filename: handle.name || finalName,
        fileHandle: handle,
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'AbortError') {
        return {
          status: 'cancelled',
          method: 'file_picker',
          filename: finalName,
        };
      }
      return {
        status: 'failed',
        method: 'file_picker',
        filename: finalName,
        message: err instanceof Error ? err.message : 'Failed to write file',
      };
    }
  }

  // Fallback to browser download when File System Access API is unavailable
  try {
    const blob = new Blob([params.content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = finalName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return {
      status: 'saved',
      method: 'download',
      filename: finalName,
    };
  } catch (err) {
    return {
      status: 'failed',
      method: 'download',
      filename: finalName,
      message: err instanceof Error ? err.message : 'Download failed',
    };
  }
}

export async function executeUnifiedProjectSave(params: {
  filename: string;
  document: GeometryDocument;
  projectId: string;
  createdAt: string;
  saveToFile: boolean;
  saveToLibrary: boolean;
  existingHandle?: FileSystemFileHandleLike | null;
  saveToLibraryFn: (title: string) => Promise<boolean>;
}): Promise<UnifiedSaveResult> {
  const cleanTitle = params.filename.trim().replace(/\.(thaigeo|thaigeodeck)$/i, '').trim() || 'Untitled Project';

  let library: LibrarySaveOutcome = { status: 'skipped' };
  if (params.saveToLibrary) {
    try {
      const ok = await params.saveToLibraryFn(cleanTitle);
      library = ok ? { status: 'saved' } : { status: 'failed', message: 'Local library save failed' };
    } catch (err) {
      library = {
        status: 'failed',
        message: err instanceof Error ? err.message : 'Local library save failed',
      };
    }
  }

  let file: FileSaveOutcome = { status: 'skipped' };
  if (params.saveToFile) {
    const now = new Date().toISOString();
    const content = serializeProjectFile(params.document, {
      projectId: params.projectId,
      title: cleanTitle,
      description: '',
      createdAt: params.createdAt,
      updatedAt: now,
      revision: 0,
    });
    file = await saveTextToDeviceFile({
      filename: cleanTitle,
      content,
      extension: '.thaigeo',
      description: 'ThaiGeo Studio Project (.thaigeo)',
      existingHandle: params.existingHandle,
    });
  }

  return { file, library };
}

export async function executeUnifiedDeckSave(params: {
  filename: string;
  deck: LessonDeck;
  saveToFile: boolean;
  saveToLibrary: boolean;
  existingHandle?: FileSystemFileHandleLike | null;
  saveDeckToLibraryFn: (title: string) => Promise<boolean>;
}): Promise<UnifiedSaveResult> {
  const cleanTitle = params.filename.trim().replace(/\.(thaigeo|thaigeodeck)$/i, '').trim() || params.deck.title;

  let library: LibrarySaveOutcome = { status: 'skipped' };
  if (params.saveToLibrary) {
    try {
      const ok = await params.saveDeckToLibraryFn(cleanTitle);
      library = ok ? { status: 'saved' } : { status: 'failed', message: 'Local library save failed' };
    } catch (err) {
      library = {
        status: 'failed',
        message: err instanceof Error ? err.message : 'Local library save failed',
      };
    }
  }

  let file: FileSaveOutcome = { status: 'skipped' };
  if (params.saveToFile) {
    const deckCopy: LessonDeck = {
      ...params.deck,
      title: cleanTitle,
      updatedAt: new Date().toISOString(),
    };
    const serialized = serializeLessonDeckFile(deckCopy);
    file = await saveTextToDeviceFile({
      filename: cleanTitle,
      content: serialized.content,
      extension: '.thaigeodeck',
      description: 'ThaiGeo Lesson Deck (.thaigeodeck)',
      existingHandle: params.existingHandle,
    });
  }

  return { file, library };
}
