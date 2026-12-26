import { parseManualMarkdown } from './manualParser';
import { buildManualSearchIndex, type ManualSearchEntry } from './manualSearch';
import type { ManualDocument, ManualLocale } from './manualTypes';

export interface LoadedManualBundle {
  document: ManualDocument;
  searchIndex: ManualSearchEntry[];
}

export type RawManualFetcher = (locale: ManualLocale) => Promise<string>;

const defaultRawFetcher: RawManualFetcher = async (locale) => {
  if (locale === 'th') {
    const mod = await import('../../docs/USER_MANUAL_TH.md?raw');
    return mod.default;
  }
  const mod = await import('../../docs/USER_MANUAL_EN.md?raw');
  return mod.default;
};

const cache = new Map<ManualLocale, LoadedManualBundle>();

export async function loadManualBundle(
  locale: ManualLocale,
  fetcher: RawManualFetcher = defaultRawFetcher
): Promise<LoadedManualBundle> {
  if (fetcher === defaultRawFetcher) {
    const cached = cache.get(locale);
    if (cached) return cached;
  }

  const rawMarkdown = await fetcher(locale);
  const document = parseManualMarkdown(rawMarkdown, locale);
  const searchIndex = buildManualSearchIndex(document);
  const bundle: LoadedManualBundle = { document, searchIndex };

  if (fetcher === defaultRawFetcher) {
    cache.set(locale, bundle);
  }
  return bundle;
}

export function clearManualCache(): void {
  cache.clear();
}
