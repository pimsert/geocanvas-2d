import { describe, expect, test, vi, afterEach } from 'vitest';
import { createEmptyDocument } from '../../src/geometry/model/document';
import { createLessonSlide, type LessonDeck } from '../../src/persistence/lessonDeckFormat';
import {
  ensureExtension,
  executeUnifiedDeckSave,
  executeUnifiedProjectSave,
} from '../../src/persistence/unifiedSave';
import { useDeckStore } from '../../src/stores/deckStore';
import { useDocumentStore } from '../../src/stores/documentStore';
import { useProjectStore } from '../../src/stores/projectStore';
import { useUIStore } from '../../src/stores/uiStore';
import { clearSavedGeometrySnapshot, switchWorkspace } from '../../src/stores/workspaceManager';

afterEach(() => {
  vi.restoreAllMocks();
  delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  clearSavedGeometrySnapshot();
  useUIStore.getState().setActiveWorkspace('geometry');
  useDeckStore.getState().closeDeck();
});

describe('Phase A3 — Separate Workspaces & Unified Save', () => {
  test('switching between Geometry Studio and Lesson Deck Studio preserves unsaved work, undo stack, and deck slides', () => {
    useDocumentStore.getState().resetDocument('en');
    useDocumentStore.getState().createFreePoint(1, 2, 'A');
    useDocumentStore.getState().createFreePoint(3, 4, 'B');
    useProjectStore.setState({ title: 'Triangle Study' });
    useUIStore.getState().setSelectedId(Object.keys(useDocumentStore.getState().document.objects)[0] ?? null);

    expect(Object.keys(useDocumentStore.getState().document.objects)).toHaveLength(2);
    expect(useDocumentStore.getState().undoStack.length).toBeGreaterThan(0);

    // Prepare an active deck in Deck Store
    const slideDoc = createEmptyDocument('en');
    const deck: LessonDeck = {
      deckId: 'deck_test_1',
      title: 'Geometry Lesson 1',
      description: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      revision: 1,
      slides: [createLessonSlide({ title: 'Slide 1', document: slideDoc })],
    };
    useDeckStore.setState({ activeDeck: deck, activeSlideIndex: 0 });

    // Switch to Lesson Deck Studio
    switchWorkspace('deck');
    expect(useUIStore.getState().activeWorkspace).toBe('deck');
    // Board now shows Slide 1 (0 objects)
    expect(Object.keys(useDocumentStore.getState().document.objects)).toHaveLength(0);

    // Edit Slide 1 inside Lesson Deck Studio
    useDocumentStore.getState().createFreePoint(5, 6, 'S');
    expect(Object.keys(useDocumentStore.getState().document.objects)).toHaveLength(1);

    // Switch back to Geometry Studio
    switchWorkspace('geometry');
    expect(useUIStore.getState().activeWorkspace).toBe('geometry');
    // Original Geometry Studio document (2 points A, B), title, and undo stack are intact!
    expect(Object.keys(useDocumentStore.getState().document.objects)).toHaveLength(2);
    expect(useProjectStore.getState().title).toBe('Triangle Study');
    expect(useDocumentStore.getState().undoStack.length).toBeGreaterThan(0);

    // Active deck still retained the slide edit (point S)!
    const storedSlide = useDeckStore.getState().activeDeck?.slides[0];
    expect(Object.keys(storedSlide?.document.objects ?? {})).toHaveLength(1);
  });

  test('Unified Save supports Local only, File only, Both, File Picker cancellation, and isolated failures', async () => {
    const doc = createEmptyDocument('en');
    const createdAt = new Date().toISOString();

    expect(ensureExtension('My Lesson.thaigeo', '.thaigeo')).toBe('My_Lesson.thaigeo');
    expect(ensureExtension('Unit 1', '.thaigeodeck')).toBe('Unit_1.thaigeodeck');

    // 1. Local Library only
    const resLocalOnly = await executeUnifiedProjectSave({
      filename: 'LocalOnly',
      document: doc,
      projectId: 'p1',
      createdAt,
      saveToFile: false,
      saveToLibrary: true,
      saveToLibraryFn: async () => true,
    });
    expect(resLocalOnly.library.status).toBe('saved');
    expect(resLocalOnly.file.status).toBe('skipped');

    // 2. Both with File Picker success
    const writeSpy = vi.fn(async () => {});
    const closeSpy = vi.fn(async () => {});
    (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker = vi.fn(async () => ({
      name: 'BothTest.thaigeo',
      createWritable: async () => ({ write: writeSpy, close: closeSpy }),
    }));
    const resBoth = await executeUnifiedProjectSave({
      filename: 'BothTest',
      document: doc,
      projectId: 'p2',
      createdAt,
      saveToFile: true,
      saveToLibrary: true,
      saveToLibraryFn: async () => true,
    });
    expect(resBoth.library.status).toBe('saved');
    expect(resBoth.file.status).toBe('saved');
    expect(resBoth.file.method).toBe('file_picker');
    expect(writeSpy).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);

    // 3. File Picker AbortError cancellation -> NEVER reported as saved!
    const abortErr = new Error('The user aborted a request.');
    abortErr.name = 'AbortError';
    (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker = vi.fn(async () => {
      throw abortErr;
    });
    const resCancelled = await executeUnifiedProjectSave({
      filename: 'CancelTest',
      document: doc,
      projectId: 'p3',
      createdAt,
      saveToFile: true,
      saveToLibrary: true,
      saveToLibraryFn: async () => true,
    });
    expect(resCancelled.library.status).toBe('saved');
    expect(resCancelled.file.status).toBe('cancelled');

    // 4. Deck Unified Save with Local Library failure + File Picker success (independent reporting!)
    const deck: LessonDeck = {
      deckId: 'd1',
      title: 'Deck One',
      description: '',
      createdAt,
      updatedAt: createdAt,
      revision: 1,
      slides: [createLessonSlide({ title: 'S1', document: doc })],
    };
    (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker = vi.fn(async () => ({
      name: 'Deck_One.thaigeodeck',
      createWritable: async () => ({ write: vi.fn(async () => {}), close: vi.fn(async () => {}) }),
    }));
    const resDeck = await executeUnifiedDeckSave({
      filename: 'Deck One',
      deck,
      saveToFile: true,
      saveToLibrary: true,
      saveDeckToLibraryFn: async () => false,
    });
    expect(resDeck.library.status).toBe('failed');
    expect(resDeck.file.status).toBe('saved');
    expect(resDeck.file.filename).toBe('Deck_One.thaigeodeck');
  });
});
