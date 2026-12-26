import { inlineToPlainText } from './manualParser';
import type { ManualBlock, ManualDocument, ManualListBlock } from './manualTypes';

export interface ManualSearchEntry {
  sectionId: string;
  sectionTitle: string;
  titleNormalized: string;
  bodyText: string;
  bodyNormalized: string;
}

export interface ManualSearchResult {
  sectionId: string;
  sectionTitle: string;
  snippet: string;
  matchStart: number;
  matchLength: number;
  score: number;
}

function listToPlainText(list: ManualListBlock): string {
  return list.items
    .map((item) => {
      const parts = [inlineToPlainText(item.content)];
      for (const nested of item.nestedLists) {
        parts.push(listToPlainText(nested));
      }
      return parts.join(' ');
    })
    .join(' ');
}

function blockToPlainText(block: ManualBlock): string {
  switch (block.type) {
    case 'heading':
      return block.text;
    case 'paragraph':
    case 'blockquote':
      return inlineToPlainText(block.children);
    case 'list':
      return listToPlainText(block);
    case 'code_block':
      return block.code;
    case 'table': {
      const headerText = block.headers.map(inlineToPlainText).join(' ');
      const rowsText = block.rows
        .map((r) => r.map(inlineToPlainText).join(' '))
        .join(' ');
      return `${headerText} ${rowsText}`;
    }
    case 'math_block':
      return block.latex;
    case 'hr':
      return '';
  }
}

export function normalizeSearchQuery(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function buildManualSearchIndex(doc: ManualDocument): ManualSearchEntry[] {
  return doc.sections.map((section) => {
    const bodyText = section.blocks
      .map(blockToPlainText)
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      sectionId: section.id,
      sectionTitle: section.title,
      titleNormalized: section.title.normalize('NFC').toLowerCase(),
      bodyText,
      bodyNormalized: bodyText.normalize('NFC').toLowerCase(),
    };
  });
}

function extractSnippet(
  sourceText: string,
  normalizedText: string,
  query: string
): { snippet: string; matchStart: number; matchLength: number } {
  const idx = normalizedText.indexOf(query);
  if (idx === -1) {
    const preview = sourceText.slice(0, 120);
    return {
      snippet: sourceText.length > 120 ? `${preview}…` : preview,
      matchStart: -1,
      matchLength: 0,
    };
  }

  const radius = 55;
  const start = Math.max(0, idx - radius);
  const end = Math.min(sourceText.length, idx + query.length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < sourceText.length ? '…' : '';
  const snippet = `${prefix}${sourceText.slice(start, end)}${suffix}`;
  const matchStart = idx - start + prefix.length;

  return {
    snippet,
    matchStart,
    matchLength: query.length,
  };
}

export function searchManualIndex(
  index: ManualSearchEntry[],
  rawQuery: string
): ManualSearchResult[] {
  const query = normalizeSearchQuery(rawQuery);
  if (!query) return [];

  const results: ManualSearchResult[] = [];
  for (const entry of index) {
    const titleIdx = entry.titleNormalized.indexOf(query);
    const bodyIdx = entry.bodyNormalized.indexOf(query);

    if (titleIdx === -1 && bodyIdx === -1) continue;

    // Score title matches higher than body-only matches
    const score = (titleIdx !== -1 ? 100 : 0) + (bodyIdx !== -1 ? 20 : 0);
    const { snippet, matchStart, matchLength } =
      bodyIdx !== -1
        ? extractSnippet(entry.bodyText, entry.bodyNormalized, query)
        : {
            snippet: entry.bodyText.slice(0, 120) + (entry.bodyText.length > 120 ? '…' : ''),
            matchStart: -1,
            matchLength: 0,
          };

    results.push({
      sectionId: entry.sectionId,
      sectionTitle: entry.sectionTitle,
      snippet,
      matchStart,
      matchLength,
      score,
    });
  }

  return results.sort((a, b) => b.score - a.score);
}
