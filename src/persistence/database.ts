import Dexie, { type EntityTable } from 'dexie';
import type { GeometryDocument } from '../geometry/model/document';

export const THAIGEO_DB_NAME = 'ThaiGeoStudioDB';
export const THAIGEO_DB_SCHEMA_VERSION = 1;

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

  constructor(dbName: string = THAIGEO_DB_NAME) {
    super(dbName);
    this.version(THAIGEO_DB_SCHEMA_VERSION).stores({
      projects: 'projectId, title, updatedAt, createdAt, revision',
      snapshots: '++id, projectId, revision, createdAt',
      recoveryDrafts: 'projectId, baseRevision, updatedAt',
      preferences: 'key',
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
