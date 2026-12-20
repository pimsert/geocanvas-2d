import { create } from 'zustand';
import type { FileSystemFileHandleLike, SaveDestinationStatus } from '../persistence/unifiedSave';

export interface RememberedSaveTarget {
  filename: string;
  saveToFile: boolean;
  saveToLibrary: boolean;
  fileHandle: FileSystemFileHandleLike | null;
  fileStatus: 'none' | SaveDestinationStatus | 'unsaved';
  libraryStatus: 'none' | SaveDestinationStatus | 'unsaved';
  lastFileSavedAt: string | null;
  lastLibrarySavedAt: string | null;
  lastFileName: string | null;
  lastError: string | null;
}

export interface SaveDestinationStoreState {
  targets: Record<string, RememberedSaveTarget>;
  notice: { kind: 'saved' | 'cancelled' | 'failed'; text: string } | null;

  getTarget: (key: string) => RememberedSaveTarget | undefined;
  recordSave: (
    key: string,
    patch: {
      filename: string;
      saveToFile: boolean;
      saveToLibrary: boolean;
      fileHandle?: FileSystemFileHandleLike | null;
      fileStatus: SaveDestinationStatus;
      libraryStatus: SaveDestinationStatus;
      fileName?: string;
      error?: string;
    }
  ) => void;
  markTargetDirty: (key: string) => void;
  clearTarget: (key: string) => void;
  setNotice: (notice: { kind: 'saved' | 'cancelled' | 'failed'; text: string } | null) => void;
}

export function projectSaveKey(projectId: string): string {
  return `project:${projectId}`;
}

export function deckSaveKey(deckId: string): string {
  return `deck:${deckId}`;
}

export const useSaveDestinationStore = create<SaveDestinationStoreState>((set, get) => ({
  targets: {},
  notice: null,

  getTarget: (key) => get().targets[key],

  recordSave: (key, patch) => {
    const now = new Date().toISOString();
    set((s) => {
      const prev = s.targets[key];
      const next: RememberedSaveTarget = {
        filename: patch.filename,
        saveToFile: patch.saveToFile,
        saveToLibrary: patch.saveToLibrary,
        fileHandle: patch.fileHandle !== undefined ? patch.fileHandle : (prev?.fileHandle ?? null),
        fileStatus:
          patch.fileStatus === 'skipped'
            ? (prev?.fileStatus ?? 'none')
            : patch.fileStatus,
        libraryStatus:
          patch.libraryStatus === 'skipped'
            ? (prev?.libraryStatus ?? 'none')
            : patch.libraryStatus,
        lastFileSavedAt: patch.fileStatus === 'saved' ? now : (prev?.lastFileSavedAt ?? null),
        lastLibrarySavedAt: patch.libraryStatus === 'saved' ? now : (prev?.lastLibrarySavedAt ?? null),
        lastFileName: patch.fileName ?? prev?.lastFileName ?? null,
        lastError: patch.error ?? null,
      };
      return { targets: { ...s.targets, [key]: next } };
    });
  },

  markTargetDirty: (key) => {
    set((s) => {
      const prev = s.targets[key];
      if (!prev) return s;
      const nextFileStatus = prev.fileStatus === 'saved' ? 'unsaved' : prev.fileStatus;
      const nextLibStatus = prev.libraryStatus === 'saved' ? 'unsaved' : prev.libraryStatus;
      if (nextFileStatus === prev.fileStatus && nextLibStatus === prev.libraryStatus) return s;
      return {
        targets: {
          ...s.targets,
          [key]: {
            ...prev,
            fileStatus: nextFileStatus,
            libraryStatus: nextLibStatus,
          },
        },
      };
    });
  },

  clearTarget: (key) => {
    set((s) => {
      if (!(key in s.targets)) return s;
      const next = { ...s.targets };
      delete next[key];
      return { targets: next };
    });
  },

  setNotice: (notice) => set({ notice }),
}));
