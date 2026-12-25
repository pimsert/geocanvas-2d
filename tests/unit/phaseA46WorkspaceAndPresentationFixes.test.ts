import 'fake-indexeddb/auto';
import { afterEach, describe, expect, test } from 'vitest';
import { buildExportScene } from '../../src/export/exportScene';
import { inferDisplayLabelMode } from '../../src/geometry/labels/labelEngine';
import {
  createEmptyDocument,
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_POINT_STYLE,
} from '../../src/geometry/model/document';
import { generateSlideThumbnailSvg } from '../../src/persistence/lessonDeckFormat';
import { useDeckStore } from '../../src/stores/deckStore';
import { useDocumentStore } from '../../src/stores/documentStore';
import { deckSaveKey, useSaveDestinationStore } from '../../src/stores/saveDestinationStore';
import { triggerSmartSave } from '../../src/stores/saveWorkflow';
import { useUIStore } from '../../src/stores/uiStore';

afterEach(() => {
  useDeckStore.getState().closeDeck();
  useUIStore.getState().setActiveWorkspace('geometry');
  useUIStore.getState().setUnifiedSaveOpen(false);
  useDocumentStore.getState().resetDocument('th');
  useSaveDestinationStore.setState({ targets: {}, notice: null });
});

describe('Phase A4.6 — Bare LaTeX Labels, Off-Origin Thumbnails, Export Content Bounds & Smart Save Reuse', () => {
  test('inferDisplayLabelMode converts bare LaTeX commands like \\theta into LaTeX/mixed labels instead of raw plain text', () => {
    expect(inferDisplayLabelMode('\\theta')).toEqual({
      mode: 'caption_latex',
      caption: '$\\theta$',
    });
    expect(inferDisplayLabelMode('2\\theta + \\alpha')).toEqual({
      mode: 'caption_latex',
      caption: '$2\\theta + \\alpha$',
    });
    const thaiMixed = inferDisplayLabelMode('มุม \\theta');
    expect(thaiMixed.mode).toBe('caption_mixed');
    expect(thaiMixed.caption).toContain('$\\theta$');
  });

  test('generateSlideThumbnailSvg frames off-origin geometry cleanly so thumbnails are never blank', () => {
    const doc = createEmptyDocument('en');
    doc.objects['p1'] = {
      id: 'p1',
      name: 'A',
      kind: 'free_point',
      parents: [],
      x: 40,
      y: 35,
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_POINT_STYLE },
    };
    doc.objects['p2'] = {
      id: 'p2',
      name: 'B',
      kind: 'free_point',
      parents: [],
      x: 46,
      y: 38,
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_POINT_STYLE },
    };
    doc.objects['c1'] = {
      id: 'c1',
      name: 'c',
      kind: 'circle_center_point',
      parents: ['p1', 'p2'],
      center: 'p1',
      through: 'p2',
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_CIRCLE_STYLE },
    };
    doc.constructionOrder = ['p1', 'p2', 'c1'];

    const thumb = generateSlideThumbnailSvg(doc);
    expect(thumb).toBeDefined();
    expect(thumb).toContain('<svg');
    expect(thumb).toContain('<circle');

    // buildExportScene in 'content' mode bounds around [40..46, 35..38] + radius
    const scene = buildExportScene(doc, { boundsMode: 'content', padding: 1 });
    expect(scene.bounds[0]).toBeLessThan(40);
    expect(scene.bounds[2]).toBeGreaterThan(46);
    expect(scene.circles).toHaveLength(1);
  });

  test('opening a saved Deck from Library seeds remembered save destination so subsequent Save does not reopen Unified Save Dialog', async () => {
    const deck = await useDeckStore.getState().createDeck('Deck Save Reuse Test', false);
    expect(deck).not.toBeNull();
    if (!deck) return;

    // Close and reopen from IndexedDB
    useDeckStore.getState().closeDeck();
    useSaveDestinationStore.setState({ targets: {}, notice: null });
    const opened = await useDeckStore.getState().openDeck(deck.deckId);
    expect(opened).toBe(true);

    // Remembered target should be seeded as Local Library
    const target = useSaveDestinationStore.getState().getTarget(deckSaveKey(deck.deckId));
    expect(target?.saveToLibrary).toBe(true);

    // Edit slide and trigger Save -> must NOT open Unified Save Dialog!
    useDocumentStore.getState().createFreePoint(2, 3, 'P');
    const result = await triggerSmartSave('save');
    expect(result).not.toBe('dialog_opened');
    expect(useUIStore.getState().unifiedSaveOpen).toBe(false);
    expect(useDeckStore.getState().saveStatus).toBe('saved');
  });
});
