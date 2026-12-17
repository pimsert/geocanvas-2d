import {
  getDefaultDatabase,
  type StoredDeckRecoveryDraftRecord,
  type StoredLessonDeckRecord,
  type ThaiGeoDatabase,
} from './database';
import type { LessonDeck } from './lessonDeckFormat';

export interface LessonDeckSummary {
  deckId: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  slideCount: number;
  coverThumbnailSvg?: string;
}

export type DeckRepoResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: 'not_found' | 'conflict' | 'storage_error'; message: string; remoteRevision?: number };

export class DeckRepository {
  private readonly db: ThaiGeoDatabase;

  constructor(db?: ThaiGeoDatabase) {
    this.db = db ?? getDefaultDatabase();
  }

  async listDecks(): Promise<DeckRepoResult<LessonDeckSummary[]>> {
    try {
      const rows = await this.db.decks.orderBy('updatedAt').reverse().toArray();
      return {
        ok: true,
        data: rows.map((r) => ({
          deckId: r.deckId,
          title: r.title,
          description: r.description,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
          revision: r.revision,
          slideCount: r.slideCount,
          coverThumbnailSvg: r.slides[0]?.thumbnailSvg,
        })),
      };
    } catch (err) {
      return {
        ok: false,
        code: 'storage_error',
        message: err instanceof Error ? err.message : 'Failed to list lesson decks.',
      };
    }
  }

  async loadDeck(deckId: string): Promise<DeckRepoResult<LessonDeck>> {
    try {
      const row = await this.db.decks.get(deckId);
      if (!row) {
        return { ok: false, code: 'not_found', message: `Deck "${deckId}" not found.` };
      }
      return {
        ok: true,
        data: structuredClone({
          deckId: row.deckId,
          title: row.title,
          description: row.description,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          revision: row.revision,
          slides: row.slides,
        }),
      };
    } catch (err) {
      return {
        ok: false,
        code: 'storage_error',
        message: err instanceof Error ? err.message : 'Failed to load lesson deck.',
      };
    }
  }

  async saveDeck(
    deck: LessonDeck,
    opts: { expectedRevision?: number; forceOverwrite?: boolean } = {}
  ): Promise<DeckRepoResult<LessonDeck>> {
    try {
      const existing = await this.db.decks.get(deck.deckId);
      if (
        existing &&
        !opts.forceOverwrite &&
        opts.expectedRevision !== undefined &&
        existing.revision !== opts.expectedRevision
      ) {
        return {
          ok: false,
          code: 'conflict',
          message: `Deck was modified in another tab (remote rev ${existing.revision} vs local ${opts.expectedRevision}).`,
          remoteRevision: existing.revision,
        };
      }

      const now = new Date().toISOString();
      const nextRev = existing ? existing.revision + 1 : Math.max(1, deck.revision + 1);
      const record: StoredLessonDeckRecord = structuredClone({
        deckId: deck.deckId,
        title: deck.title.trim() || 'Lesson Deck',
        description: deck.description ?? '',
        createdAt: existing?.createdAt ?? deck.createdAt ?? now,
        updatedAt: now,
        revision: nextRev,
        slideCount: deck.slides.length,
        slides: deck.slides,
      });

      await this.db.decks.put(record);
      return {
        ok: true,
        data: structuredClone({
          deckId: record.deckId,
          title: record.title,
          description: record.description,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
          revision: record.revision,
          slides: record.slides,
        }),
      };
    } catch (err) {
      return {
        ok: false,
        code: 'storage_error',
        message: err instanceof Error ? err.message : 'Failed to save lesson deck.',
      };
    }
  }

  async deleteDeck(deckId: string): Promise<DeckRepoResult<void>> {
    try {
      await this.db.decks.delete(deckId);
      await this.db.deckRecoveryDrafts.delete(deckId);
      return { ok: true, data: undefined };
    } catch (err) {
      return {
        ok: false,
        code: 'storage_error',
        message: err instanceof Error ? err.message : 'Failed to delete lesson deck.',
      };
    }
  }

  async saveRecoveryDraft(deck: LessonDeck): Promise<void> {
    try {
      const rec: StoredDeckRecoveryDraftRecord = structuredClone({
        deckId: deck.deckId,
        title: deck.title,
        baseRevision: deck.revision,
        updatedAt: new Date().toISOString(),
        slides: deck.slides,
      });
      await this.db.deckRecoveryDrafts.put(rec);
    } catch {
      // Non-fatal in private browsing / quota limits
    }
  }

  async loadRecoveryDraft(deckId: string): Promise<StoredDeckRecoveryDraftRecord | null> {
    try {
      return (await this.db.deckRecoveryDrafts.get(deckId)) ?? null;
    } catch {
      return null;
    }
  }

  async clearRecoveryDraft(deckId: string): Promise<void> {
    try {
      await this.db.deckRecoveryDrafts.delete(deckId);
    } catch {
      // Ignore
    }
  }
}

export const defaultDeckRepository = new DeckRepository();
