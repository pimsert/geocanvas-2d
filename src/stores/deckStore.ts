import { create } from 'zustand';
import {
  createEmptyDocument,
  generateObjectId,
  type BoundingBox,
  type GeometryDocument,
} from '../geometry/model/document';
import {
  createSlidePresentationViewFromBBox,
  type PresentationViewMode,
} from '../geometry/evaluation/presentationViewport';
import {
  defaultDeckRepository,
  type DeckRepository,
  type LessonDeckSummary,
} from '../persistence/deckRepository';
import {
  createLessonSlide,
  generateSlideThumbnailSvg,
  MAX_SLIDES_PER_DECK,
  parseLessonDeckFile,
  serializeLessonDeckFile,
  type LessonDeck,
  type LessonSlide,
} from '../persistence/lessonDeckFormat';
import { parseAndValidateProjectFile } from '../persistence/projectFileFormat';
import { defaultProjectRepository } from '../persistence/projectRepository';
import { useDocumentStore } from './documentStore';
import { useRuntimeStore } from './runtimeStore';
import { useUIStore } from './uiStore';
import { deckSaveKey, useSaveDestinationStore } from './saveDestinationStore';

const DECK_SYNC_CHANNEL = 'thaigeo-deck-sync-v1';

function broadcastDeckRevision(deckId: string, revision: number): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(DECK_SYNC_CHANNEL);
    ch.postMessage({ type: 'deck_saved', deckId, revision });
    ch.close();
  } catch {
    // Ignore unsupported environments
  }
}

export function subscribeDeckCrossTabSync(
  onRemoteSave: (deckId: string, remoteRev: number) => void
): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  try {
    const ch = new BroadcastChannel(DECK_SYNC_CHANNEL);
    ch.onmessage = (ev: MessageEvent<{ type?: string; deckId?: string; revision?: number }>) => {
      if (ev.data?.type === 'deck_saved' && ev.data.deckId && typeof ev.data.revision === 'number') {
        onRemoteSave(ev.data.deckId, ev.data.revision);
      }
    };
    return () => ch.close();
  } catch {
    return () => {};
  }
}

/**
 * Cleanly swap the active board document without leaking selection, transient drag coords,
 * previews, or undo history between slides.
 */
function loadSlideOntoBoard(doc: GeometryDocument): void {
  useUIStore.getState().clearSelection();
  useUIStore.getState().setActiveTool('select');
  const rt = useRuntimeStore.getState();
  rt.setPreview(null);
  for (const tid of Object.keys(rt.transientCoords)) {
    rt.clearTransientCoord(tid);
  }
  useDocumentStore.getState().loadDocument(structuredClone(doc));
}

export interface DeckStoreState {
  repository: DeckRepository;
  decks: LessonDeckSummary[];
  activeDeck: LessonDeck | null;
  activeSlideIndex: number;
  railOpen: boolean;
  deckModalOpen: boolean;
  saveStatus: 'saved' | 'saving' | 'unsaved' | 'failed';
  conflict: { deckId: string; localRevision: number; remoteRevision: number } | null;
  /** Temporary interactive board states per slideId during Presentation Mode (never mutates saved slides!) */
  presentationDrafts: Record<string, GeometryDocument>;
  presentationViewMode: PresentationViewMode;
  statusMessage: string | null;

  setDeckModalOpen: (open: boolean) => void;
  setRailOpen: (open: boolean) => void;
  toggleRail: () => void;
  clearStatusMessage: () => void;
  markDeckDirty: () => void;
  setPresentationViewMode: (mode: PresentationViewMode) => void;
  saveCurrentSlidePresentationView: (bbox: BoundingBox) => Promise<boolean>;
  notifyRemoteRevision: (deckId: string, remoteRev: number) => void;

  refreshDecks: () => Promise<void>;
  createDeck: (title: string, includeCurrentBoard?: boolean) => Promise<LessonDeck | null>;
  openDeck: (deckId: string) => Promise<boolean>;
  closeDeck: () => void;
  saveActiveDeck: (forceOverwrite?: boolean) => Promise<boolean>;
  saveActiveDeckAsCopy: (newTitle?: string) => Promise<LessonDeck | null>;
  renameDeck: (deckId: string, newTitle: string) => Promise<boolean>;
  duplicateDeck: (deckId: string) => Promise<LessonDeck | null>;
  deleteDeck: (deckId: string) => Promise<boolean>;

  syncCurrentSlideFromBoard: () => void;
  refreshActiveSlideThumbnail: (liveDoc?: GeometryDocument) => void;
  goToSlide: (index: number) => void;
  nextSlide: () => void;
  prevSlide: () => void;

  addBlankSlide: (title?: string) => boolean;
  addCurrentBoardAsSlide: (title?: string) => boolean;
  addDocumentAsSlide: (doc: GeometryDocument, title?: string) => boolean;
  addDocumentsAsSlides: (items: Array<{ title: string; document: GeometryDocument }>) => number;
  createDeckWithSlides: (title: string, items: Array<{ title: string; document: GeometryDocument }>) => Promise<LessonDeck | null>;
  addProjectsFromLibrary: (projectIds: string[]) => Promise<number>;
  importThaigeoFilesAsSlides: (files: Array<{ name: string; content: string }>) => {
    added: number;
    errors: string[];
  };
  duplicateSlide: (index: number) => boolean;
  renameSlide: (index: number, newTitle: string) => void;
  updateSlideNotes: (index: number, notes: string) => void;
  deleteSlide: (index: number) => boolean;
  reorderSlide: (fromIndex: number, toIndex: number) => void;

  // Classroom Presentation Mode helpers
  resetCurrentSlideInPresentation: () => void;
  saveCurrentSlideStateFromPresentation: () => Promise<boolean>;
  clearPresentationDrafts: () => void;

  // Portable .thaigeodeck import/export
  exportActiveDeckFile: () => { filename: string; content: string } | null;
  importDeckFile: (rawText: string) => Promise<{ ok: true; deck: LessonDeck } | { ok: false; message: string }>;
}

export const useDeckStore = create<DeckStoreState>((set, get) => ({
  repository: defaultDeckRepository,
  decks: [],
  activeDeck: null,
  activeSlideIndex: 0,
  railOpen: true,
  deckModalOpen: false,
  saveStatus: 'saved',
  conflict: null,
  presentationDrafts: {},
  presentationViewMode: 'auto_fit',
  statusMessage: null,

  setDeckModalOpen: (open) => set({ deckModalOpen: open }),
  setRailOpen: (open) => set({ railOpen: open }),
  toggleRail: () => set((s) => ({ railOpen: !s.railOpen })),
  clearStatusMessage: () => set({ statusMessage: null }),

  markDeckDirty: () => {
    const { activeDeck } = get();
    if (!activeDeck) return;
    if (useUIStore.getState().presentationMode) return;
    set({ saveStatus: 'unsaved' });
  },

  setPresentationViewMode: (mode) => {
    const { activeDeck } = get();
    if (activeDeck) {
      set({
        presentationViewMode: mode,
        activeDeck: {
          ...activeDeck,
          presentationViewMode: mode,
          updatedAt: new Date().toISOString(),
        },
        saveStatus: 'unsaved',
      });
    } else {
      set({ presentationViewMode: mode });
    }
  },

  saveCurrentSlidePresentationView: async (bbox) => {
    const { activeDeck, activeSlideIndex } = get();
    if (!activeDeck) return false;
    const slide = activeDeck.slides[activeSlideIndex];
    if (!slide) return false;
    // IMPORTANT: Saves ONLY presentationView metadata on the slide — NEVER saves temporary dragged object coordinates!
    const nextView = createSlidePresentationViewFromBBox(bbox);
    const now = new Date().toISOString();
    const nextSlides = activeDeck.slides.map((s, idx) =>
      idx === activeSlideIndex ? { ...s, presentationView: nextView, updatedAt: now } : s
    );
    const updatedDeck: LessonDeck = {
      ...activeDeck,
      slides: nextSlides,
      updatedAt: now,
    };
    const saved = await get().repository.saveDeck(updatedDeck);
    if (!saved.ok) {
      set({ activeDeck: updatedDeck, saveStatus: 'unsaved', statusMessage: saved.message });
      return false;
    }
    broadcastDeckRevision(saved.data.deckId, saved.data.revision);
    set({ activeDeck: saved.data, saveStatus: 'saved' });
    await get().refreshDecks();
    return true;
  },

  notifyRemoteRevision: (deckId, remoteRev) => {
    const active = get().activeDeck;
    if (active && active.deckId === deckId && remoteRev > active.revision) {
      set({
        conflict: {
          deckId,
          localRevision: active.revision,
          remoteRevision: remoteRev,
        },
      });
    }
    void get().refreshDecks();
  },

  refreshDecks: async () => {
    const res = await get().repository.listDecks();
    if (res.ok) set({ decks: res.data });
  },

  createDeck: async (title, includeCurrentBoard = true) => {
    const locale = useUIStore.getState().locale;
    const now = new Date().toISOString();
    const initialDoc = includeCurrentBoard
      ? structuredClone(useDocumentStore.getState().document)
      : createEmptyDocument(locale);
    const firstSlide = createLessonSlide({
      title: locale === 'th' ? 'สไลด์ 1' : 'Slide 1',
      document: initialDoc,
    });
    const newDeck: LessonDeck = {
      deckId: generateObjectId('deck'),
      title: title.trim() || (locale === 'th' ? 'ชุดสื่อการสอนใหม่' : 'New Lesson Deck'),
      description: '',
      createdAt: now,
      updatedAt: now,
      revision: 0,
      slides: [firstSlide],
    };

    const saved = await get().repository.saveDeck(newDeck);
    if (!saved.ok) {
      set({ saveStatus: 'failed', statusMessage: saved.message });
      return null;
    }
    broadcastDeckRevision(saved.data.deckId, saved.data.revision);
    set({
      activeDeck: saved.data,
      activeSlideIndex: 0,
      railOpen: true,
      saveStatus: 'saved',
      conflict: null,
      presentationDrafts: {},
      deckModalOpen: false,
    });
    loadSlideOntoBoard(saved.data.slides[0]!.document);
    useUIStore.getState().setActiveWorkspace('deck');
    await get().refreshDecks();
    return saved.data;
  },

  openDeck: async (deckId) => {
    const res = await get().repository.loadDeck(deckId);
    if (!res.ok) {
      set({ statusMessage: res.message });
      return false;
    }
    const deck = res.data;
    set({
      activeDeck: deck,
      activeSlideIndex: 0,
      railOpen: true,
      saveStatus: 'saved',
      conflict: null,
      presentationDrafts: {},
      presentationViewMode: deck.presentationViewMode ?? 'auto_fit',
      deckModalOpen: false,
    });
    if (deck.slides[0]) {
      loadSlideOntoBoard(deck.slides[0].document);
    }
    const saveKey = deckSaveKey(deck.deckId);
    if (!useSaveDestinationStore.getState().getTarget(saveKey)) {
      useSaveDestinationStore.getState().recordSave(saveKey, {
        filename: deck.title,
        saveToFile: false,
        saveToLibrary: true,
        fileHandle: null,
        fileStatus: 'skipped',
        libraryStatus: 'saved',
      });
    }
    useUIStore.getState().setActiveWorkspace('deck');
    return true;
  },

  closeDeck: () => {
    set({
      activeDeck: null,
      activeSlideIndex: 0,
      presentationDrafts: {},
      conflict: null,
      saveStatus: 'saved',
    });
  },

  syncCurrentSlideFromBoard: () => {
    const { activeDeck, activeSlideIndex } = get();
    if (!activeDeck) return;
    if (useUIStore.getState().presentationMode) return; // Never overwrite saved slide during presentation!
    const currentSlide = activeDeck.slides[activeSlideIndex];
    if (!currentSlide) return;

    const liveDoc = structuredClone(useDocumentStore.getState().document);
    const updatedSlide: LessonSlide = {
      ...currentSlide,
      document: liveDoc,
      thumbnailSvg: generateSlideThumbnailSvg(liveDoc),
      updatedAt: new Date().toISOString(),
    };
    const nextSlides = activeDeck.slides.map((s, idx) =>
      idx === activeSlideIndex ? updatedSlide : s
    );
    const nextDeck: LessonDeck = {
      ...activeDeck,
      slides: nextSlides,
      updatedAt: updatedSlide.updatedAt,
    };
    set({ activeDeck: nextDeck, saveStatus: 'unsaved' });
  },

  refreshActiveSlideThumbnail: (liveDocOverride) => {
    // Phase A4.7 Task 1: Non-destructive live thumbnail update for active slide ONLY.
    // Never mutates saveStatus, revision, undo history, or Presentation Mode saved slides.
    if (useUIStore.getState().presentationMode) return;
    const { activeDeck, activeSlideIndex } = get();
    if (!activeDeck) return;
    const currentSlide = activeDeck.slides[activeSlideIndex];
    if (!currentSlide) return;
    const doc = liveDocOverride ?? useDocumentStore.getState().document;
    const nextThumb = generateSlideThumbnailSvg(doc);
    if (nextThumb === currentSlide.thumbnailSvg) return;
    const nextSlides = [...activeDeck.slides];
    nextSlides[activeSlideIndex] = {
      ...currentSlide,
      thumbnailSvg: nextThumb,
    };
    set({
      activeDeck: {
        ...activeDeck,
        slides: nextSlides,
      },
    });
  },

  saveActiveDeck: async (forceOverwrite = false) => {
    if (!useUIStore.getState().presentationMode) {
      get().syncCurrentSlideFromBoard();
    }
    const deck = get().activeDeck;
    if (!deck) return false;
    set({ saveStatus: 'saving' });
    const res = await get().repository.saveDeck(deck, {
      expectedRevision: deck.revision,
      forceOverwrite,
    });
    if (!res.ok) {
      if (res.code === 'conflict' && res.remoteRevision !== undefined) {
        set({
          saveStatus: 'failed',
          conflict: {
            deckId: deck.deckId,
            localRevision: deck.revision,
            remoteRevision: res.remoteRevision,
          },
        });
      } else {
        set({ saveStatus: 'failed', statusMessage: res.message });
      }
      return false;
    }
    await get().repository.clearRecoveryDraft(res.data.deckId);
    broadcastDeckRevision(res.data.deckId, res.data.revision);
    set({
      activeDeck: res.data,
      saveStatus: 'saved',
      conflict: null,
    });
    await get().refreshDecks();
    return true;
  },

  saveActiveDeckAsCopy: async (newTitle) => {
    if (!useUIStore.getState().presentationMode) {
      get().syncCurrentSlideFromBoard();
    }
    const deck = get().activeDeck;
    if (!deck) return null;
    const now = new Date().toISOString();
    const copyDeck: LessonDeck = structuredClone({
      ...deck,
      deckId: generateObjectId('deck'),
      title: (newTitle ?? `${deck.title} (Copy)`).trim(),
      createdAt: now,
      updatedAt: now,
      revision: 0,
      slides: deck.slides.map((s) => ({ ...s, slideId: generateObjectId('slide') })),
    });
    const res = await get().repository.saveDeck(copyDeck);
    if (!res.ok) {
      set({ saveStatus: 'failed', statusMessage: res.message });
      return null;
    }
    broadcastDeckRevision(res.data.deckId, res.data.revision);
    set({
      activeDeck: res.data,
      saveStatus: 'saved',
      conflict: null,
      presentationDrafts: {},
    });
    await get().refreshDecks();
    return res.data;
  },

  renameDeck: async (deckId, newTitle) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return false;
    const active = get().activeDeck;
    if (active && active.deckId === deckId) {
      set({ activeDeck: { ...active, title: trimmed }, saveStatus: 'unsaved' });
      return get().saveActiveDeck();
    }
    const loaded = await get().repository.loadDeck(deckId);
    if (!loaded.ok) return false;
    const saved = await get().repository.saveDeck({ ...loaded.data, title: trimmed });
    if (!saved.ok) return false;
    await get().refreshDecks();
    return true;
  },

  duplicateDeck: async (deckId) => {
    const loaded = await get().repository.loadDeck(deckId);
    if (!loaded.ok) return null;
    const now = new Date().toISOString();
    const copy: LessonDeck = structuredClone({
      ...loaded.data,
      deckId: generateObjectId('deck'),
      title: `${loaded.data.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
      revision: 0,
      slides: loaded.data.slides.map((s) => ({ ...s, slideId: generateObjectId('slide') })),
    });
    const saved = await get().repository.saveDeck(copy);
    if (!saved.ok) return null;
    await get().refreshDecks();
    return saved.data;
  },

  deleteDeck: async (deckId) => {
    const res = await get().repository.deleteDeck(deckId);
    if (!res.ok) return false;
    if (get().activeDeck?.deckId === deckId) {
      get().closeDeck();
    }
    await get().refreshDecks();
    return true;
  },

  goToSlide: (targetIndex) => {
    const { activeDeck, activeSlideIndex, presentationDrafts } = get();
    if (!activeDeck) return;
    if (targetIndex < 0 || targetIndex >= activeDeck.slides.length) return;
    if (targetIndex === activeSlideIndex) return;

    const isPresenting = useUIStore.getState().presentationMode;
    const outgoingSlide = activeDeck.slides[activeSlideIndex];

    if (isPresenting) {
      // Save temporary presentation state independently per slide; NEVER mutate activeDeck!
      const nextDrafts = { ...presentationDrafts };
      if (outgoingSlide) {
        nextDrafts[outgoingSlide.slideId] = structuredClone(useDocumentStore.getState().document);
      }
      const incomingSlide = activeDeck.slides[targetIndex]!;
      const docToLoad = nextDrafts[incomingSlide.slideId] ?? incomingSlide.document;
      set({ activeSlideIndex: targetIndex, presentationDrafts: nextDrafts });
      loadSlideOntoBoard(docToLoad);
    } else {
      get().syncCurrentSlideFromBoard();
      const updatedDeck = get().activeDeck!;
      const incomingSlide = updatedDeck.slides[targetIndex]!;
      set({ activeSlideIndex: targetIndex });
      loadSlideOntoBoard(incomingSlide.document);
    }
  },

  nextSlide: () => {
    const { activeDeck, activeSlideIndex } = get();
    if (!activeDeck) return;
    if (activeSlideIndex + 1 < activeDeck.slides.length) {
      get().goToSlide(activeSlideIndex + 1);
    }
  },

  prevSlide: () => {
    const { activeDeck, activeSlideIndex } = get();
    if (!activeDeck) return;
    if (activeSlideIndex - 1 >= 0) {
      get().goToSlide(activeSlideIndex - 1);
    }
  },

  addBlankSlide: (title) => {
    const deck = get().activeDeck;
    if (!deck || deck.slides.length >= MAX_SLIDES_PER_DECK) return false;
    get().syncCurrentSlideFromBoard();
    const updatedDeck = get().activeDeck!;
    const locale = useUIStore.getState().locale;
    const slideNum = updatedDeck.slides.length + 1;
    const newSlide = createLessonSlide({
      title: title ?? (locale === 'th' ? `สไลด์ ${slideNum}` : `Slide ${slideNum}`),
      document: createEmptyDocument(locale),
    });
    const nextSlides = [...updatedDeck.slides, newSlide];
    set({
      activeDeck: { ...updatedDeck, slides: nextSlides, updatedAt: newSlide.updatedAt },
      activeSlideIndex: nextSlides.length - 1,
      saveStatus: 'unsaved',
    });
    loadSlideOntoBoard(newSlide.document);
    return true;
  },

  addDocumentAsSlide: (doc, title) => {
    const deck = get().activeDeck;
    if (!deck || deck.slides.length >= MAX_SLIDES_PER_DECK) return false;
    if (useUIStore.getState().activeWorkspace === 'deck') {
      get().syncCurrentSlideFromBoard();
    }
    const updatedDeck = get().activeDeck!;
    const locale = useUIStore.getState().locale;
    const slideNum = updatedDeck.slides.length + 1;
    const newSlide = createLessonSlide({
      title: title?.trim() || (locale === 'th' ? `สไลด์ ${slideNum}` : `Slide ${slideNum}`),
      document: structuredClone(doc),
    });
    const nextSlides = [...updatedDeck.slides, newSlide];
    set({
      activeDeck: { ...updatedDeck, slides: nextSlides, updatedAt: newSlide.updatedAt },
      activeSlideIndex: nextSlides.length - 1,
      saveStatus: 'unsaved',
    });
    if (useUIStore.getState().activeWorkspace === 'deck') {
      loadSlideOntoBoard(newSlide.document);
    }
    return true;
  },

  addDocumentsAsSlides: (items) => {
    const deck = get().activeDeck;
    if (!deck || items.length === 0) return 0;
    if (useUIStore.getState().activeWorkspace === 'deck') {
      get().syncCurrentSlideFromBoard();
    }
    const updatedDeck = get().activeDeck!;
    const remaining = MAX_SLIDES_PER_DECK - updatedDeck.slides.length;
    if (remaining <= 0) return 0;
    const toAdd = items.slice(0, remaining);
    const newSlides = toAdd.map((item, idx) =>
      createLessonSlide({
        title: item.title.trim() || `Slide ${updatedDeck.slides.length + idx + 1}`,
        document: structuredClone(item.document),
      })
    );
    const nextSlides = [...updatedDeck.slides, ...newSlides];
    const lastIdx = nextSlides.length - 1;
    set({
      activeDeck: { ...updatedDeck, slides: nextSlides, updatedAt: new Date().toISOString() },
      activeSlideIndex: lastIdx,
      saveStatus: 'unsaved',
    });
    if (useUIStore.getState().activeWorkspace === 'deck' && newSlides[newSlides.length - 1]) {
      loadSlideOntoBoard(newSlides[newSlides.length - 1]!.document);
    }
    return newSlides.length;
  },

  createDeckWithSlides: async (title, items) => {
    const locale = useUIStore.getState().locale;
    const now = new Date().toISOString();
    const capped = items.slice(0, MAX_SLIDES_PER_DECK);
    const slides =
      capped.length > 0
        ? capped.map((item, idx) =>
            createLessonSlide({
              title: item.title.trim() || (locale === 'th' ? `สไลด์ ${idx + 1}` : `Slide ${idx + 1}`),
              document: structuredClone(item.document),
            })
          )
        : [
            createLessonSlide({
              title: locale === 'th' ? 'สไลด์ 1' : 'Slide 1',
              document: createEmptyDocument(locale),
            }),
          ];
    const newDeck: LessonDeck = {
      deckId: generateObjectId('deck'),
      title: title.trim() || (locale === 'th' ? 'ชุดสื่อการสอนใหม่' : 'New Lesson Deck'),
      description: '',
      createdAt: now,
      updatedAt: now,
      revision: 0,
      slides,
    };
    const saved = await get().repository.saveDeck(newDeck);
    if (!saved.ok) {
      set({ saveStatus: 'failed', statusMessage: saved.message });
      return null;
    }
    broadcastDeckRevision(saved.data.deckId, saved.data.revision);
    set({
      activeDeck: saved.data,
      activeSlideIndex: 0,
      railOpen: true,
      saveStatus: 'saved',
      conflict: null,
      presentationDrafts: {},
      deckModalOpen: false,
    });
    useUIStore.getState().setActiveWorkspace('deck');
    loadSlideOntoBoard(saved.data.slides[0]!.document);
    useUIStore.getState().setActiveWorkspace('deck');
    await get().refreshDecks();
    return saved.data;
  },

  addCurrentBoardAsSlide: (title) => {
    const deck = get().activeDeck;
    if (!deck || deck.slides.length >= MAX_SLIDES_PER_DECK) return false;
    const currentDoc = structuredClone(useDocumentStore.getState().document);
    const locale = useUIStore.getState().locale;
    const slideNum = deck.slides.length + 1;
    const newSlide = createLessonSlide({
      title: title ?? (locale === 'th' ? `สไลด์ ${slideNum}` : `Slide ${slideNum}`),
      document: currentDoc,
    });
    const nextSlides = [...deck.slides, newSlide];
    set({
      activeDeck: { ...deck, slides: nextSlides, updatedAt: newSlide.updatedAt },
      activeSlideIndex: nextSlides.length - 1,
      saveStatus: 'unsaved',
    });
    loadSlideOntoBoard(newSlide.document);
    return true;
  },

  addProjectsFromLibrary: async (projectIds) => {
    const deck = get().activeDeck;
    if (!deck) return 0;
    get().syncCurrentSlideFromBoard();
    let updatedDeck = get().activeDeck!;
    let added = 0;

    for (const pid of projectIds) {
      if (updatedDeck.slides.length >= MAX_SLIDES_PER_DECK) break;
      const res = await defaultProjectRepository.loadProject(pid);
      if (!res.ok) continue;
      const slide = createLessonSlide({
        title: res.data.title,
        notes: res.data.description,
        document: res.data.document,
      });
      updatedDeck = {
        ...updatedDeck,
        slides: [...updatedDeck.slides, slide],
        updatedAt: slide.updatedAt,
      };
      added++;
    }

    if (added > 0) {
      const nextIdx = updatedDeck.slides.length - 1;
      set({
        activeDeck: updatedDeck,
        activeSlideIndex: nextIdx,
        saveStatus: 'unsaved',
      });
      loadSlideOntoBoard(updatedDeck.slides[nextIdx]!.document);
    }
    return added;
  },

  importThaigeoFilesAsSlides: (files) => {
    const deck = get().activeDeck;
    if (!deck) return { added: 0, errors: ['No active lesson deck.'] };
    get().syncCurrentSlideFromBoard();
    let updatedDeck = get().activeDeck!;
    let added = 0;
    const errors: string[] = [];

    for (const file of files) {
      if (updatedDeck.slides.length >= MAX_SLIDES_PER_DECK) {
        errors.push(`Slide limit (${MAX_SLIDES_PER_DECK}) reached; skipped "${file.name}".`);
        break;
      }
      const parsed = parseAndValidateProjectFile(file.content);
      if (!parsed.ok) {
        errors.push(`${file.name}: ${parsed.message}`);
        continue;
      }
      const fallbackTitle = file.name.replace(/\.thaigeo$/i, '');
      const slide = createLessonSlide({
        title: parsed.project.title || fallbackTitle,
        notes: parsed.project.description,
        document: parsed.project.document,
      });
      updatedDeck = {
        ...updatedDeck,
        slides: [...updatedDeck.slides, slide],
        updatedAt: slide.updatedAt,
      };
      added++;
    }

    if (added > 0) {
      const nextIdx = updatedDeck.slides.length - 1;
      set({
        activeDeck: updatedDeck,
        activeSlideIndex: nextIdx,
        saveStatus: 'unsaved',
      });
      loadSlideOntoBoard(updatedDeck.slides[nextIdx]!.document);
    }
    return { added, errors };
  },

  duplicateSlide: (index) => {
    const deck = get().activeDeck;
    if (!deck || index < 0 || index >= deck.slides.length) return false;
    if (deck.slides.length >= MAX_SLIDES_PER_DECK) return false;
    get().syncCurrentSlideFromBoard();
    const updatedDeck = get().activeDeck!;
    const src = updatedDeck.slides[index]!;
    const dup = createLessonSlide({
      title: `${src.title} (Copy)`,
      notes: src.notes,
      document: src.document,
    });
    const nextSlides = [...updatedDeck.slides];
    nextSlides.splice(index + 1, 0, dup);
    set({
      activeDeck: { ...updatedDeck, slides: nextSlides, updatedAt: dup.updatedAt },
      activeSlideIndex: index + 1,
      saveStatus: 'unsaved',
    });
    loadSlideOntoBoard(dup.document);
    return true;
  },

  renameSlide: (index, newTitle) => {
    const deck = get().activeDeck;
    const trimmed = newTitle.trim();
    if (!deck || !trimmed || index < 0 || index >= deck.slides.length) return;
    const nextSlides = deck.slides.map((s, idx) =>
      idx === index ? { ...s, title: trimmed, updatedAt: new Date().toISOString() } : s
    );
    set({
      activeDeck: { ...deck, slides: nextSlides, updatedAt: new Date().toISOString() },
      saveStatus: 'unsaved',
    });
  },

  updateSlideNotes: (index, notes) => {
    const deck = get().activeDeck;
    if (!deck || index < 0 || index >= deck.slides.length) return;
    const nextSlides = deck.slides.map((s, idx) =>
      idx === index ? { ...s, notes, updatedAt: new Date().toISOString() } : s
    );
    set({
      activeDeck: { ...deck, slides: nextSlides, updatedAt: new Date().toISOString() },
      saveStatus: 'unsaved',
    });
  },

  deleteSlide: (index) => {
    const deck = get().activeDeck;
    if (!deck || deck.slides.length <= 1 || index < 0 || index >= deck.slides.length) return false;
    const nextSlides = deck.slides.filter((_, idx) => idx !== index);
    const nextIdx = Math.min(index, nextSlides.length - 1);
    set({
      activeDeck: { ...deck, slides: nextSlides, updatedAt: new Date().toISOString() },
      activeSlideIndex: nextIdx,
      saveStatus: 'unsaved',
    });
    loadSlideOntoBoard(nextSlides[nextIdx]!.document);
    return true;
  },

  reorderSlide: (fromIndex, toIndex) => {
    const deck = get().activeDeck;
    if (!deck) return;
    if (
      fromIndex < 0 ||
      fromIndex >= deck.slides.length ||
      toIndex < 0 ||
      toIndex >= deck.slides.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    get().syncCurrentSlideFromBoard();
    const updatedDeck = get().activeDeck!;
    const activeSlideId = updatedDeck.slides[get().activeSlideIndex]?.slideId;
    const nextSlides = [...updatedDeck.slides];
    const [moved] = nextSlides.splice(fromIndex, 1);
    nextSlides.splice(toIndex, 0, moved!);
    const nextActiveIdx = activeSlideId
      ? Math.max(0, nextSlides.findIndex((s) => s.slideId === activeSlideId))
      : toIndex;
    set({
      activeDeck: { ...updatedDeck, slides: nextSlides, updatedAt: new Date().toISOString() },
      activeSlideIndex: nextActiveIdx,
      saveStatus: 'unsaved',
    });
  },

  resetCurrentSlideInPresentation: () => {
    const { activeDeck, activeSlideIndex, presentationDrafts } = get();
    if (!activeDeck) return;
    const slide = activeDeck.slides[activeSlideIndex];
    if (!slide) return;
    const nextDrafts = { ...presentationDrafts };
    delete nextDrafts[slide.slideId];
    set({ presentationDrafts: nextDrafts });
    loadSlideOntoBoard(slide.document);
  },

  saveCurrentSlideStateFromPresentation: async () => {
    const { activeDeck, activeSlideIndex, presentationDrafts } = get();
    if (!activeDeck) return false;
    const slide = activeDeck.slides[activeSlideIndex];
    if (!slide) return false;

    const liveDoc = structuredClone(useDocumentStore.getState().document);
    const updatedSlide: LessonSlide = {
      ...slide,
      document: liveDoc,
      thumbnailSvg: generateSlideThumbnailSvg(liveDoc),
      updatedAt: new Date().toISOString(),
    };
    const nextSlides = activeDeck.slides.map((s, idx) =>
      idx === activeSlideIndex ? updatedSlide : s
    );
    const nextDrafts = { ...presentationDrafts };
    delete nextDrafts[slide.slideId];
    set({
      activeDeck: { ...activeDeck, slides: nextSlides, updatedAt: updatedSlide.updatedAt },
      presentationDrafts: nextDrafts,
      saveStatus: 'unsaved',
    });
    return get().saveActiveDeck();
  },

  clearPresentationDrafts: () => {
    const { activeDeck, activeSlideIndex } = get();
    set({ presentationDrafts: {} });
    if (activeDeck && activeDeck.slides[activeSlideIndex]) {
      loadSlideOntoBoard(activeDeck.slides[activeSlideIndex]!.document);
    }
  },

  exportActiveDeckFile: () => {
    if (!useUIStore.getState().presentationMode) {
      get().syncCurrentSlideFromBoard();
    }
    const deck = get().activeDeck;
    if (!deck) return null;
    return serializeLessonDeckFile(deck);
  },

  importDeckFile: async (rawText) => {
    const parsed = parseLessonDeckFile(rawText);
    if (!parsed.ok) {
      return { ok: false, message: parsed.message };
    }
    const saved = await get().repository.saveDeck({
      ...parsed.deck,
      deckId: generateObjectId('deck'),
      revision: 0,
    });
    if (!saved.ok) {
      return { ok: false, message: saved.message };
    }
    set({
      activeDeck: saved.data,
      activeSlideIndex: 0,
      railOpen: true,
      saveStatus: 'saved',
      conflict: null,
      presentationDrafts: {},
      deckModalOpen: false,
    });
    if (saved.data.slides[0]) {
      loadSlideOntoBoard(saved.data.slides[0].document);
    }
    await get().refreshDecks();
    return { ok: true, deck: saved.data };
  },
}));
