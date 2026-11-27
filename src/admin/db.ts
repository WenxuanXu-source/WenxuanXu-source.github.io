import type { PostMeta } from '../lib/types';

export interface DraftRecord {
  id: string;
  savedAt: string;
  meta: PostMeta;
  body: string;
  originalSlug: string;
  originalPath: string;
  baseSha: string;
}

export interface BackupRecord {
  id?: number;
  kind: 'post';
  title: string;
  savedAt: string;
  content: string;
}

const DB_NAME = 'wxb-cms';
const DB_VERSION = 1;
const DRAFTS = 'drafts';
const BACKUPS = 'backups';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Local drafts are unavailable in this browser context.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DRAFTS)) db.createObjectStore(DRAFTS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(BACKUPS)) db.createObjectStore(BACKUPS, { keyPath: 'id', autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open local storage.'));
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then((db) => new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = run(transaction.objectStore(store));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Local storage operation failed.'));
    transaction.onerror = () => reject(transaction.error ?? new Error('Local storage transaction failed.'));
  }));
}

export async function listDrafts(): Promise<DraftRecord[]> {
  const drafts = await tx<DraftRecord[]>(DRAFTS, 'readonly', (store) => store.getAll() as IDBRequest<DraftRecord[]>);
  return drafts.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function getDraft(id: string): Promise<DraftRecord | undefined> {
  return tx<DraftRecord | undefined>(DRAFTS, 'readonly', (store) => store.get(id) as IDBRequest<DraftRecord | undefined>);
}

export async function putDraft(record: DraftRecord): Promise<void> {
  await tx(DRAFTS, 'readwrite', (store) => store.put(record));
}

export async function deleteDraft(id: string): Promise<void> {
  await tx(DRAFTS, 'readwrite', (store) => store.delete(id));
}

export async function addBackup(record: Omit<BackupRecord, 'id'>): Promise<void> {
  await tx(BACKUPS, 'readwrite', (store) => store.add(record));
}

export async function countBackups(): Promise<number> {
  return tx<number>(BACKUPS, 'readonly', (store) => store.count());
}

export async function listBackups(): Promise<BackupRecord[]> {
  const backups = await tx<BackupRecord[]>(BACKUPS, 'readonly', (store) => store.getAll() as IDBRequest<BackupRecord[]>);
  return backups.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
