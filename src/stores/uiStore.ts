import { create } from 'zustand';
import type { Locale } from '../i18n/messages';
import type { ObjectId } from '../geometry/model/document';

export type ActiveTool = 'select' | 'point';
export type ThemeMode = 'light' | 'dark';

export interface UIStoreState {
  activeTool: ActiveTool;
  selectedId: ObjectId | null;
  theme: ThemeMode;
  locale: Locale;
  explorerOpen: boolean;
  inspectorOpen: boolean;

  setActiveTool: (tool: ActiveTool) => void;
  setSelectedId: (id: ObjectId | null) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  setExplorerOpen: (open: boolean) => void;
  toggleExplorer: () => void;
  setInspectorOpen: (open: boolean) => void;
  toggleInspector: () => void;
}

const isNarrowInitial = () =>
  typeof window !== 'undefined' && window.innerWidth < 1024;

export const useUIStore = create<UIStoreState>((set) => ({
  activeTool: 'select',
  selectedId: null,
  theme: 'light',
  locale: 'th',
  explorerOpen: !isNarrowInitial(),
  inspectorOpen: !isNarrowInitial(),

  setActiveTool: (activeTool) => set({ activeTool }),
  setSelectedId: (selectedId) => set({ selectedId }),
  setTheme: (theme) => set({ theme }),
  toggleTheme: () =>
    set((s) => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),
  setLocale: (locale) => set({ locale }),
  toggleLocale: () =>
    set((s) => ({ locale: s.locale === 'th' ? 'en' : 'th' })),
  setExplorerOpen: (explorerOpen) => set({ explorerOpen }),
  toggleExplorer: () => set((s) => ({ explorerOpen: !s.explorerOpen })),
  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
  toggleInspector: () => set((s) => ({ inspectorOpen: !s.inspectorOpen })),
}));
