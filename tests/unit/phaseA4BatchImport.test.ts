import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { createEmptyDocument } from '../../src/geometry/model/document';
import { serializeProjectFile } from '../../src/persistence/projectFileFormat';
import { runBatchImport, type BatchFileInput } from '../../src/persistence/batchImporter';
import { useDeckStore } from '../../src/stores/deckStore';

function makeGgbBytes(includeUnsupported = false): Uint8Array {
  const xml = `<geogebra><construction>
    <element type="point" label="A"><coords x="0" y="0" z="1"/><show object="true" label="true"/></element>
    <element type="point" label="B"><coords x="4" y="0" z="1"/><show object="true" label="true"/></element>
    <command name="${includeUnsupported ? 'UnknownCmd' : 'Midpoint'}"><input a0="A" a1="B"/><output a0="M"/></command>
    <element type="point" label="M"><coords x="2" y="0" z="1"/><show object="true" label="true"/></element>
  </construction></geogebra>`;
  return zipSync({ 'geogebra.xml': strToU8(xml) });
}

function bytesInput(name: string, bytes: Uint8Array): BatchFileInput {
  return {
    name,
    size: bytes.byteLength,
    readBytes: async () => bytes,
    readText: async () => new TextDecoder().decode(bytes),
  };
}

function textInput(name: string, text: string): BatchFileInput {
  const bytes = strToU8(text);
  return {
    name,
    size: bytes.byteLength,
    readBytes: async () => bytes,
    readText: async () => text,
  };
}

describe('Phase A4 — Batch Import & Lesson Deck Integration', () => {
  test('processes mixed .ggb (full & partial), .thaigeo, corrupt file, and unsupported extension without aborting batch', async () => {
    const doc = createEmptyDocument('en');
    const now = new Date().toISOString();
    const thaigeoJson = serializeProjectFile(doc, {
      projectId: 'proj_batch_1',
      title: 'Native Figure',
      description: '',
      createdAt: now,
      updatedAt: now,
      revision: 1,
    });

    const inputs: BatchFileInput[] = [
      bytesInput('full.ggb', makeGgbBytes(false)),
      bytesInput('partial.ggb', makeGgbBytes(true)),
      bytesInput('corrupt.ggb', strToU8('not a zip')),
      textInput('native.thaigeo', thaigeoJson),
      textInput('readme.txt', 'hello'),
    ];

    const summary = await runBatchImport(inputs, 'en');
    expect(summary.cancelled).toBe(false);
    expect(summary.fullCount).toBe(2);
    expect(summary.partialCount).toBe(1);
    expect(summary.failedCount).toBe(2);

    expect(summary.items[0]?.status).toBe('full');
    expect(summary.items[1]?.status).toBe('partial');
    expect(summary.items[1]?.omitted.length).toBe(1);
    expect(summary.items[2]?.status).toBe('failed');
    expect(summary.items[3]?.status).toBe('full');
    expect(summary.items[3]?.slideTitle).toBe('Native Figure');
    expect(summary.items[4]?.status).toBe('failed');

    // Integrate valid items into a new Lesson Deck (1 file = 1 slide)
    const validSlides = summary.items
      .filter((it) => it.include && it.document)
      .map((it) => ({ title: it.slideTitle, document: it.document! }));
    expect(validSlides).toHaveLength(3);

    const deck = await useDeckStore.getState().createDeckWithSlides('Batch Deck', validSlides);
    expect(deck).not.toBeNull();
    expect(deck?.slides).toHaveLength(3);
    expect(deck?.slides[0]?.title).toBe('full');
    expect(deck?.slides[1]?.title).toBe('partial');
    expect(deck?.slides[2]?.title).toBe('Native Figure');

    // Append 1 more slide to existing deck
    const added = useDeckStore.getState().addDocumentsAsSlides([validSlides[0]!]);
    expect(added).toBe(1);
    expect(useDeckStore.getState().activeDeck?.slides).toHaveLength(4);
    useDeckStore.getState().closeDeck();
  });

  test('supports cancellation via AbortSignal and enforces maxFiles & maxTotalBytes limits', async () => {
    const controller = new AbortController();
    const inputs = [
      bytesInput('a.ggb', makeGgbBytes(false)),
      bytesInput('b.ggb', makeGgbBytes(false)),
      bytesInput('c.ggb', makeGgbBytes(false)),
    ];

    const cancelledSummary = await runBatchImport(inputs, 'en', {
      signal: controller.signal,
      onProgress: (done) => {
        if (done === 1) controller.abort();
      },
    });
    expect(cancelledSummary.cancelled).toBe(true);
    expect(cancelledSummary.items.length).toBe(1);

    const cappedSummary = await runBatchImport(inputs, 'en', { maxFiles: 2 });
    expect(cappedSummary.items.length).toBe(2);
    expect(cappedSummary.truncatedCount).toBe(1);

    const sizeLimited = await runBatchImport(inputs, 'en', { maxTotalBytes: 10 });
    expect(sizeLimited.failedCount).toBe(3);
  });
});
