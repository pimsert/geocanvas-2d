import Dexie, { type EntityTable } from 'dexie';
import type { GeometryDocument } from '../geometry/model/document';

export const THAIGEO_DB_NAME = 'ThaiGeoStudioDB';
export const THAIGEO_DB_SCHEMA_VERSION = 2;

export interface StoredLessonSlideRecord {
  slideId: string;
  title: string;
  notes: string;
  document: GeometryDocument;
  thumbnailSvg?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredLessonDeckRecord {
  deckId: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  slideCount: number;
  slides: StoredLessonSlideRecord[];
}

export interface StoredDeckRecoveryDraftRecord {
  deckId: string;
  title: string;
  baseRevision: number;
  updatedAt: string;
  slides: StoredLessonSlideRecord[];
}

export interface StoredProjectRecord {
  projectId: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  objectCount: number;
  schemaVersion: number;
  document: GeometryDocument;
  thumbnailSvg?: string;
}

export interface StoredSnapshotRecord {
  id?: number;
  projectId: string;
  revision: number;
  createdAt: string;
  document: GeometryDocument;
}

export interface StoredRecoveryDraftRecord {
  projectId: string;
  title: string;
  description: string;
  baseRevision: number;
  draftRevision: number;
  updatedAt: string;
  document: GeometryDocument;
}

export interface StoredPreferenceRecord {
  key: string;
  value: unknown;
  updatedAt: string;
}

export class ThaiGeoDatabase extends Dexie {
  projects!: EntityTable<StoredProjectRecord, 'projectId'>;
  snapshots!: EntityTable<StoredSnapshotRecord, 'id'>;
  recoveryDrafts!: EntityTable<StoredRecoveryDraftRecord, 'projectId'>;
  preferences!: EntityTable<StoredPreferenceRecord, 'key'>;
  decks!: EntityTable<StoredLessonDeckRecord, 'deckId'>;
  deckRecoveryDrafts!: EntityTable<StoredDeckRecoveryDraftRecord, 'deckId'>;

  constructor(dbName: string = THAIGEO_DB_NAME) {
    super(dbName);
    this.version(1).stores({
      projects: 'projectId, title, updatedAt, createdAt, revision',
      snapshots: '++id, projectId, revision, createdAt',
      recoveryDrafts: 'projectId, baseRevision, updatedAt',
      preferences: 'key',
    });
    // Non-destructive v2 upgrade: preserves all existing v1 projects, snapshots, recoveryDrafts & preferences
    this.version(THAIGEO_DB_SCHEMA_VERSION).stores({
      projects: 'projectId, title, updatedAt, createdAt, revision',
      snapshots: '++id, projectId, revision, createdAt',
      recoveryDrafts: 'projectId, baseRevision, updatedAt',
      preferences: 'key',
      decks: 'deckId, title, updatedAt, createdAt, revision',
      deckRecoveryDrafts: 'deckId, baseRevision, updatedAt',
    });
  }
}

let defaultDbInstance: ThaiGeoDatabase | null = null;

export function getDefaultDatabase(): ThaiGeoDatabase {
  if (!defaultDbInstance) {
    defaultDbInstance = new ThaiGeoDatabase(THAIGEO_DB_NAME);
  }
  return defaultDbInstance;
}

export function createIsolatedDatabase(name: string): ThaiGeoDatabase {
  return new ThaiGeoDatabase(name);
}
