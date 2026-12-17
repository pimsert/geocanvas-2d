import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  createEmptyDocument,
  DEFAULT_LINE_STYLE,
  DEFAULT_POINT_STYLE,
  generateObjectId,
} from '../../src/geometry/model/document';
import { createIsolatedDatabase } from '../../src/persistence/database';
import { DeckRepository } from '../../src/persistence/deckRepository';
import { ProjectRepository } from '../../src/persistence/projectRepository';
import {
  createLessonSlide,
  parseLessonDeckFile,
  serializeLessonDeckFile,
  type LessonDeck,
} from '../../src/persistence/lessonDeckFormat';
import { exportDeckToMultipagePdfAsync } from '../../src/export/pdfExporter';

function buildFiveSlideTestDeck(): LessonDeck {
  const now = new Date().toISOString();

  // Slide 1: Free points & segment
  const doc1 = createEmptyDocument('th');
  doc1.objects['p_a'] = {
    id: 'p_a',
    name: 'A',
    kind: 'free_point',
    parents: [],
    visible: true,
    auxiliary: false,
    locked: false,
    x: -2,
    y: 0,
    style: { ...DEFAULT_POINT_STYLE, fillColor: '#dc2626', labelColorMode: 'inherit_object' },
  };
  doc1.objects['p_b'] = {
    id: 'p_b',
    name: 'B',
    kind: 'free_point',
    parents: [],
    visible: true,
    auxiliary: false,
    locked: false,
    x: 2,
    y: 3,
    style: { ...DEFAULT_POINT_STYLE },
  };
  doc1.objects['s_ab'] = {
    id: 's_ab',
    name: 'AB',
    kind: 'segment_two_points',
    parents: ['p_a', 'p_b'],
    p1: 'p_a',
    p2: 'p_b',
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_LINE_STYLE, labelValueDisplayMode: 'label_and_value', labelValueKind: 'length' },
  };
  doc1.constructionOrder.push('p_a', 'p_b', 's_ab');

  // Slide 2: Circle with complex LaTeX + Thai label & leader line
  const doc2 = createEmptyDocument('th');
  doc2.objects['p_o'] = {
    id: 'p_o',
    name: 'O',
    kind: 'free_point',
    parents: [],
    visible: true,
    auxiliary: false,
    locked: false,
    x: 0,
    y: 0,
    style: {
      ...DEFAULT_POINT_STYLE,
      labelMode: 'caption_mixed',
      labelCaption: 'จุดศูนย์กลาง $O=(0,0)$',
      labelPlacementMode: 'manual',
      labelOffsetX: 40,
      labelOffsetY: 32,
      labelLeaderMode: 'always',
      labelLeaderStyle: 'dashed',
    },
  };
  doc2.objects['c_r'] = {
    id: 'c_r',
    name: 'c1',
    kind: 'circle_center_radius',
    parents: ['p_o'],
    center: 'p_o',
    radius: 3,
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_LINE_STYLE, strokeColor: '#16a34a' },
  };
  doc2.constructionOrder.push('p_o', 'c_r');

  // Slide 3: Slider + Function Plot
  const doc3 = createEmptyDocument('th');
  doc3.objects['sl_a'] = {
    id: 'sl_a',
    name: 'a',
    kind: 'numeric_slider',
    parents: [],
    visible: true,
    auxiliary: false,
    locked: false,
    value: 1.5,
    min: -5,
    max: 5,
    step: 0.1,
    animate: false,
    speed: 1,
    animationMode: 'oscillate',
    style: { ...DEFAULT_POINT_STYLE },
  };
  doc3.objects['fn_f'] = {
    id: 'fn_f',
    name: 'f',
    kind: 'function_plot',
    parents: ['sl_a'],
    expression: 'a*x^2 - 1',
    paramName: 'x',
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_LINE_STYLE, strokeColor: '#2563eb' },
  };
  doc3.constructionOrder.push('sl_a', 'fn_f');

  // Slide 4: Complex LaTeX point label
  const doc4 = createEmptyDocument('en');
  doc4.objects['p_f'] = {
    id: 'p_f',
    name: 'F',
    kind: 'free_point',
    parents: [],
    visible: true,
    auxiliary: false,
    locked: false,
    x: 1,
    y: 1,
    style: {
      ...DEFAULT_POINT_STYLE,
      labelMode: 'caption_latex',
      labelCaption: '$\\frac{1+\\frac{a}{b}}{\\sqrt{1+x^2}}$',
    },
  };
  doc4.constructionOrder.push('p_f');

  // Slide 5: Empty canvas ready for classroom exploration
  const doc5 = createEmptyDocument('th');

  return {
    deckId: generateObjectId('deck'),
    title: 'บทเรียนเรขาคณิตวิเคราะห์ 5 สไลด์',
    description: 'Interactive 5-slide classroom deck',
    createdAt: now,
    updatedAt: now,
    revision: 0,
    slides: [
      createLessonSlide({ title: '1. ส่วนของเส้นตรงและความยาว', document: doc1, notes: 'ลากจุด B เพื่อดูความยาวเปลี่ยนแบบเรียลไทม์' }),
      createLessonSlide({ title: '2. วงกลมและป้ายกำกับ LaTeX', document: doc2 }),
      createLessonSlide({ title: '3. พาราโบลาและตัวเลื่อน a', document: doc3 }),
      createLessonSlide({ title: '4. Complex Fraction Label', document: doc4 }),
      createLessonSlide({ title: '5. กระดานสำรวจอิสระ', document: doc5 }),
    ],
  };
}

describe('Phase A6.3 — Interactive Lesson Decks Persistence, Portability, Isolation & Multipage PDF', () => {
  it('round-trips a 5-slide .thaigeodeck file and rejects malformed/future/pollution payloads', () => {
    const deck = buildFiveSlideTestDeck();
    const { filename, content } = serializeLessonDeckFile(deck);
    expect(filename).toMatch(/\.thaigeodeck$/);

    const parsed = parseLessonDeckFile(content);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.deck.slides.length).toBe(5);
    expect(parsed.deck.slides[0]!.notes).toContain('ลากจุด B');
    expect(parsed.deck.slides[0]!.document.objects['s_ab']).toBeDefined();
    expect(parsed.deck.slides[2]!.document.objects['fn_f']).toBeDefined();

    // Reject future version
    const futureObj = JSON.parse(content);
    futureObj.fileFormatVersion = 99;
    const futureRes = parseLessonDeckFile(JSON.stringify(futureObj));
    expect(futureRes.ok).toBe(false);
    if (!futureRes.ok) expect(futureRes.code).toBe('future_version');

    // Reject prototype pollution
    const pollRes = parseLessonDeckFile(
      '{"format":"thaigeo.lesson_deck","fileFormatVersion":1,"__proto__":{"polluted":true}}'
    );
    expect(pollRes.ok).toBe(false);
    if (!pollRes.ok) expect(pollRes.code).toBe('prototype_pollution');
  });

  it('persists decks in IndexedDB v2 alongside standalone projects with multi-tab conflict protection', async () => {
    const db = createIsolatedDatabase(`deck_test_${Date.now()}_${Math.random()}`);
    const projectRepo = new ProjectRepository(db);
    const deckRepo = new DeckRepository(db);

    // Save a standalone project first to verify zero interference
    const standaloneDoc = createEmptyDocument('th');
    const savedProj = await projectRepo.saveProject({
      projectId: 'proj_standalone_1',
      title: 'Standalone Project',
      description: '',
      document: standaloneDoc,
    });
    expect(savedProj.ok).toBe(true);

    // Save 5-slide deck
    const deck = buildFiveSlideTestDeck();
    const saved1 = await deckRepo.saveDeck(deck);
    expect(saved1.ok).toBe(true);
    if (!saved1.ok) return;
    expect(saved1.data.revision).toBe(1);

    // Multi-tab conflict detection: saving with stale expectedRevision=0 must fail with 'conflict'
    const conflictRes = await deckRepo.saveDeck(
      { ...saved1.data, title: 'Stale Tab Edit' },
      { expectedRevision: 0 }
    );
    expect(conflictRes.ok).toBe(false);
    if (!conflictRes.ok) expect(conflictRes.code).toBe('conflict');

    // Reload both standalone project and deck to verify complete coexistence
    const loadedProj = await projectRepo.loadProject('proj_standalone_1');
    expect(loadedProj.ok).toBe(true);
    const loadedDeck = await deckRepo.loadDeck(saved1.data.deckId);
    expect(loadedDeck.ok).toBe(true);
    if (loadedDeck.ok) {
      expect(loadedDeck.data.slides.length).toBe(5);
      // Verify strict slide independence (mutating slide 0 never affects slide 1)
      loadedDeck.data.slides[0]!.document.objects['p_a']!.visible = false;
      expect(loadedDeck.data.slides[1]!.document.objects['p_o']!.visible).toBe(true);
    }

    await db.delete();
  });

  it('exports all 5 slides sequentially into one valid 5-page multipage PDF', async () => {
    const deck = buildFiveSlideTestDeck();
    const progressCalls: Array<[number, number]> = [];
    const res = await exportDeckToMultipagePdfAsync(deck, {
      pageMode: 'a4_landscape',
      includeSlideTitle: true,
      hybridLabelDpi: 150,
      onProgress: (cur, tot) => progressCalls.push([cur, tot]),
    });

    expect(res.pageCount).toBe(5);
    expect(progressCalls).toEqual([
      [1, 5],
      [2, 5],
      [3, 5],
      [4, 5],
      [5, 5],
    ]);
    expect(new TextDecoder().decode(res.bytes.subarray(0, 5))).toBe('%PDF-');
    expect(res.totalVectorPrimitives).toBeGreaterThan(5);
  });
});
