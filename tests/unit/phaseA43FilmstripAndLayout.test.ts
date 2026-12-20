import 'fake-indexeddb/auto';
import { afterEach, describe, expect, test } from 'vitest';
import { createEmptyDocument } from '../../src/geometry/model/document';
import {
  createLessonSlide,
  parseLessonDeckFile,
  serializeLessonDeckFile,
  type LessonDeck,
} from '../../src/persistence/lessonDeckFormat';
import { useDeckStore } from '../../src/stores/deckStore';
import { useUIStore } from '../../src/stores/uiStore';

afterEach(() => {
  useDeckStore.getState().closeDeck();
  useUIStore.getState().setActiveWorkspace('geometry');
});

describe('Phase A4.3 — Filmstrip Scalability (1, 7, 30, 100 slides) & Per-Workspace Layout Preferences', () => {
  test.each([1, 7, 30, 100])('Lesson Deck supports %i slides with clean navigation and .thaigeodeck serialization', async (count) => {
    const slides = Array.from({ length: count }, (_, i) => {
      const d = createEmptyDocument('en');
      d.metadata.title = `Slide ${i + 1}`;
      return createLessonSlide({ title: `Slide ${i + 1}`, document: d });
    });
    const deck: LessonDeck = {
      deckId: `deck_scale_${count}`,
      title: `Deck ${count}`,
      description: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      revision: 1,
      slides,
    };
    const { content } = serializeLessonDeckFile(deck);
    const parsed = parseLessonDeckFile(content);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.deck.slides).toHaveLength(count);
    }

    useDeckStore.setState({ activeDeck: deck, activeSlideIndex: 0 });
    if (count >= 7) {
      useDeckStore.getState().goToSlide(3); // Slide 4 of 7
      expect(useDeckStore.getState().activeSlideIndex).toBe(3);
      useDeckStore.getState().goToSlide(count - 1);
      expect(useDeckStore.getState().activeSlideIndex).toBe(count - 1);
      useDeckStore.getState().goToSlide(0);
      expect(useDeckStore.getState().activeSlideIndex).toBe(0);
    }
  });

  test('Properties Inspector starts collapsed, stays collapsed on selection (on-demand), and isolates per workspace', () => {
    window.localStorage.clear();
    // Reset store layout state cleanly
    useUIStore.setState({
      activeWorkspace: 'geometry',
      explorerOpen: true,
      inspectorOpen: false,
      workspaceLayouts: {
        geometry: { explorerOpen: true, inspectorOpen: false },
        deck: { explorerOpen: true, inspectorOpen: false },
      },
    });

    // Starts collapsed
    expect(useUIStore.getState().inspectorOpen).toBe(false);

    // Selecting objects in Geometry Studio must NOT auto-open Inspector (Phase A4.4 On-Demand)
    useUIStore.getState().setSelectedId('pt_1');
    expect(useUIStore.getState().inspectorOpen).toBe(false);
    useUIStore.getState().setSelectedId('pt_2');
    expect(useUIStore.getState().inspectorOpen).toBe(false);

    // Explicit user toggle opens Inspector in Geometry Studio
    useUIStore.getState().toggleInspector();
    expect(useUIStore.getState().inspectorOpen).toBe(true);

    // Switching to Lesson Deck Studio has its own independent layout preference (still collapsed)
    useUIStore.getState().setActiveWorkspace('deck');
    expect(useUIStore.getState().inspectorOpen).toBe(false);
    useUIStore.getState().setSelectedId('pt_slide_1');
    expect(useUIStore.getState().inspectorOpen).toBe(false);

    // Switching back to Geometry Studio restores user's open preference
    useUIStore.getState().setActiveWorkspace('geometry');
    expect(useUIStore.getState().inspectorOpen).toBe(true);
  });
});
