import 'fake-indexeddb/auto';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  createEmptyDocument,
  DEFAULT_LINE_STYLE,
  DEFAULT_POINT_STYLE,
} from '../../src/geometry/model/document';
import {
  computeDocumentContentBounds,
  createSlidePresentationViewFromBBox,
  fitBoundsToAspect,
  resolveSlidePresentationBBox,
} from '../../src/geometry/evaluation/presentationViewport';
import {
  createLessonSlide,
  parseLessonDeckFile,
  serializeLessonDeckFile,
  type LessonDeck,
} from '../../src/persistence/lessonDeckFormat';
import { exportDeckToMultipagePdfAsync } from '../../src/export/pdfExporter';
import { useDeckStore } from '../../src/stores/deckStore';
import { useDocumentStore } from '../../src/stores/documentStore';
import { useProjectStore } from '../../src/stores/projectStore';
import { projectSaveKey, useSaveDestinationStore } from '../../src/stores/saveDestinationStore';
import { triggerSmartSave } from '../../src/stores/saveWorkflow';
import { useUIStore } from '../../src/stores/uiStore';

afterEach(() => {
  vi.restoreAllMocks();
  useUIStore.getState().setUnifiedSaveOpen(false);
  useUIStore.getState().setActiveWorkspace('geometry');
  useUIStore.getState().setPresentationMode(false);
  useDeckStore.getState().closeDeck();
  useSaveDestinationStore.setState({ targets: {}, notice: null });
});

describe('Phase A4.2 — Presentation View Consistency & Desktop Save/Save As', () => {
  test('Auto Fit handles tiny vs huge coordinates, excludes hidden & infinite lines, preserves 1:1 aspect in Portrait/Landscape', () => {
    // Tiny figure [0..1] + hidden far point at (5000, 5000) + infinite line
    const tinyDoc = createEmptyDocument('en');
    tinyDoc.objects['p1'] = { id: 'p1', name: 'A', kind: 'free_point', parents: [], x: 0, y: 0, visible: true, auxiliary: false, locked: false, style: DEFAULT_POINT_STYLE };
    tinyDoc.objects['p2'] = { id: 'p2', name: 'B', kind: 'free_point', parents: [], x: 1, y: 1, visible: true, auxiliary: false, locked: false, style: DEFAULT_POINT_STYLE };
    tinyDoc.objects['pHidden'] = { id: 'pHidden', name: 'H', kind: 'free_point', parents: [], x: 5000, y: 5000, visible: false, auxiliary: false, locked: false, style: DEFAULT_POINT_STYLE };
    tinyDoc.objects['lInf'] = { id: 'lInf', name: 'l', kind: 'line_two_points', parents: ['p1', 'p2'], p1: 'p1', p2: 'p2', visible: true, auxiliary: false, locked: false, style: DEFAULT_LINE_STYLE };
    tinyDoc.constructionOrder = ['p1', 'p2', 'pHidden', 'lInf'];

    const tinyBounds = computeDocumentContentBounds(tinyDoc);
    // Must NOT be blown up by hidden point (5000, 5000) or infinite line!
    expect(tinyBounds[2] - tinyBounds[0]).toBeLessThan(3);
    expect(tinyBounds[1] - tinyBounds[3]).toBeLessThan(3);

    // Huge figure [0..200]
    const hugeDoc = createEmptyDocument('en');
    hugeDoc.objects['q1'] = { id: 'q1', name: 'C', kind: 'free_point', parents: [], x: 0, y: 0, visible: true, auxiliary: false, locked: false, style: DEFAULT_POINT_STYLE };
    hugeDoc.objects['q2'] = { id: 'q2', name: 'D', kind: 'free_point', parents: [], x: 200, y: 100, visible: true, auxiliary: false, locked: false, style: DEFAULT_POINT_STYLE };
    hugeDoc.constructionOrder = ['q1', 'q2'];
    const hugeBounds = computeDocumentContentBounds(hugeDoc);
    expect(hugeBounds[2] - hugeBounds[0]).toBeGreaterThan(200);

    // 1:1 Aspect ratio preservation across Landscape (1600x900) and Portrait (600x900)
    const land = fitBoundsToAspect(hugeBounds, 1600, 900);
    const landRatio = (land[2] - land[0]) / (land[1] - land[3]);
    expect(landRatio).toBeCloseTo(1600 / 900, 5);

    const port = fitBoundsToAspect(hugeBounds, 600, 900);
    const portRatio = (port[2] - port[0]) / (port[1] - port[3]);
    expect(portRatio).toBeCloseTo(600 / 900, 5);

    // Uniform Scale produces identical worldHeight across tiny & huge slides
    const uTiny = resolveSlidePresentationBBox({
      document: tinyDoc,
      mode: 'uniform_scale',
      uniformWorldHeight: 20,
      viewportWidthPx: 1200,
      viewportHeightPx: 600,
    });
    const uHuge = resolveSlidePresentationBBox({
      document: hugeDoc,
      mode: 'uniform_scale',
      uniformWorldHeight: 20,
      viewportWidthPx: 1200,
      viewportHeightPx: 600,
    });
    expect(uTiny[1] - uTiny[3]).toBeCloseTo(20, 5);
    expect(uHuge[1] - uHuge[3]).toBeCloseTo(20, 5);
  });

  test('Saved Presentation View persists in .thaigeodeck, never saves dragged presentation coords, and exports to PDF', async () => {
    const doc1 = createEmptyDocument('en');
    doc1.objects['p1'] = { id: 'p1', name: 'A', kind: 'free_point', parents: [], x: 1, y: 2, visible: true, auxiliary: false, locked: false, style: DEFAULT_POINT_STYLE };
    doc1.constructionOrder = ['p1'];

    const deck = await useDeckStore.getState().createDeckWithSlides('Pres View Deck', [
      { title: 'Slide 1', document: doc1 },
    ]);
    expect(deck).not.toBeNull();

    // Enter presentation mode and simulate dragging point A to (99, 99) temporarily
    useUIStore.getState().setPresentationMode(true);
    useDocumentStore.getState().commitMovePoint('p1', [1, 2], [99, 99]);

    // Save Presentation View ONLY -> must NOT overwrite A=(1,2) with (99,99)!
    const ok = await useDeckStore.getState().saveCurrentSlidePresentationView([-5, 6, 7, -4]);
    expect(ok).toBe(true);
    const updatedSlide = useDeckStore.getState().activeDeck!.slides[0]!;
    expect(updatedSlide.presentationView?.boundingBox).toEqual([-5, 6, 7, -4]);
    const savedPt = updatedSlide.document.objects['p1'];
    expect(savedPt?.kind === 'free_point' ? savedPt.x : null).toBe(1);
    expect(savedPt?.kind === 'free_point' ? savedPt.y : null).toBe(2);

    // Round-trip .thaigeodeck preserves presentationView
    const { content } = serializeLessonDeckFile(useDeckStore.getState().activeDeck!);
    const parsed = parseLessonDeckFile(content);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.deck.slides[0]?.presentationView?.boundingBox).toEqual([-5, 6, 7, -4]);
    }

    // Legacy .thaigeodeck without presentationView still parses cleanly
    const legacyDeck: LessonDeck = {
      deckId: 'legacy_1',
      title: 'Legacy',
      description: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      revision: 1,
      slides: [createLessonSlide({ title: 'S1', document: doc1 })],
    };
    const legacyParsed = parseLessonDeckFile(serializeLessonDeckFile(legacyDeck).content);
    expect(legacyParsed.ok).toBe(true);

    // PDF export works with both saved_view and auto_fit
    const pdfSaved = await exportDeckToMultipagePdfAsync(useDeckStore.getState().activeDeck!, { viewMode: 'saved_view' });
    const pdfAuto = await exportDeckToMultipagePdfAsync(useDeckStore.getState().activeDeck!, { viewMode: 'auto_fit' });
    expect(pdfSaved.pageCount).toBe(1);
    expect(pdfAuto.pageCount).toBe(1);
    expect(createSlidePresentationViewFromBBox([-5, 6, 7, -4]).worldHeight).toBe(10);
  });

  test('Desktop Save/Save As: first save opens dialog, repeat save uses remembered handle/library, expired permission reopens dialog', async () => {
    useDocumentStore.getState().resetDocument('en');
    useDocumentStore.getState().createFreePoint(2, 3, 'A');
    const pid = useProjectStore.getState().projectId;

    // 1. First-time Save -> opens Unified Save Dialog
    const first = await triggerSmartSave('save');
    expect(first).toBe('dialog_opened');
    expect(useUIStore.getState().unifiedSaveOpen).toBe(true);
    expect(useUIStore.getState().unifiedSaveMode).toBe('save');
    useUIStore.getState().setUnifiedSaveOpen(false);

    // 2. Remember a persistent file handle + Local Library -> repeat Save writes in-place WITHOUT reopening dialog!
    const writeSpy = vi.fn(async () => {});
    const closeSpy = vi.fn(async () => {});
    const liveHandle = {
      name: 'Triangle.thaigeo',
      queryPermission: vi.fn(async () => 'granted' as const),
      createWritable: vi.fn(async () => ({ write: writeSpy, close: closeSpy })),
    };
    useSaveDestinationStore.getState().recordSave(projectSaveKey(pid), {
      filename: 'Triangle',
      saveToFile: true,
      saveToLibrary: true,
      fileHandle: liveHandle,
      fileStatus: 'saved',
      libraryStatus: 'saved',
      fileName: 'Triangle.thaigeo',
    });

    const repeat = await triggerSmartSave('save');
    expect(repeat).not.toBe('dialog_opened');
    expect(useUIStore.getState().unifiedSaveOpen).toBe(false);
    if (repeat !== 'dialog_opened') {
      expect(repeat.file.status).toBe('saved');
      expect(repeat.file.method).toBe('file_handle');
      expect(repeat.library.status).toBe('saved');
    }
    expect(writeSpy).toHaveBeenCalledTimes(1);

    // 3. Expired permission on handle -> NEVER claims file saved, reopens dialog!
    const deniedHandle = {
      name: 'Triangle.thaigeo',
      queryPermission: vi.fn(async () => 'denied' as const),
      createWritable: vi.fn(async () => ({ write: writeSpy, close: closeSpy })),
    };
    useSaveDestinationStore.getState().recordSave(projectSaveKey(pid), {
      filename: 'Triangle',
      saveToFile: true,
      saveToLibrary: true,
      fileHandle: deniedHandle,
      fileStatus: 'saved',
      libraryStatus: 'saved',
    });

    const expired = await triggerSmartSave('save');
    expect(expired).not.toBe('dialog_opened');
    if (expired !== 'dialog_opened') {
      expect(expired.file.status).toBe('failed');
      expect(expired.file.permissionExpired).toBe(true);
    }
    expect(useUIStore.getState().unifiedSaveOpen).toBe(true);
    useUIStore.getState().setUnifiedSaveOpen(false);

    // 4. Save As -> ALWAYS opens dialog in 'save_as' mode
    const saveAs = await triggerSmartSave('save_as');
    expect(saveAs).toBe('dialog_opened');
    expect(useUIStore.getState().unifiedSaveOpen).toBe(true);
    expect(useUIStore.getState().unifiedSaveMode).toBe('save_as');
  });
});
