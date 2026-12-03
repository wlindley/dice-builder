import type { AutoSavePort } from './ports';

/** IndexedDB database name used for auto-saved project snapshots. */
export const AUTOSAVE_DB_NAME = 'dice-builder-autosave';

/** IndexedDB object store name holding serialized project strings. */
export const AUTOSAVE_STORE_NAME = 'projects';

const AUTOSAVE_DB_VERSION = 1;
const DEFAULT_AUTOSAVE_KEY = 'latest';

function openAutoSaveDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(AUTOSAVE_DB_NAME, AUTOSAVE_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(AUTOSAVE_STORE_NAME)) {
        db.createObjectStore(AUTOSAVE_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open auto-save database.'));
  });
}

async function withAutoSaveStore<T>(
  factory: IDBFactory,
  mode: IDBTransactionMode,
  execute: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openAutoSaveDb(factory);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AUTOSAVE_STORE_NAME, mode);
    const request = execute(tx.objectStore(AUTOSAVE_STORE_NAME));
    let settled = false;

    const fail = (error: unknown): void => {
      if (settled) return;
      settled = true;
      db.close();
      reject(error instanceof Error ? error : new Error('IndexedDB operation failed.'));
    };

    tx.oncomplete = () => {
      if (settled) return;
      settled = true;
      db.close();
      resolve(request.result);
    };
    tx.onerror = () => fail(tx.error ?? request.error);
    tx.onabort = () => fail(tx.error ?? new Error('IndexedDB transaction aborted.'));
    request.onerror = () => fail(request.error);
  });
}

/** IndexedDB-backed `AutoSavePort` avoiding `localStorage` size limits for embedded fonts. */
export class IndexedDbAutoSavePort implements AutoSavePort {
  private readonly key: string;
  private readonly factory: IDBFactory | null;

  constructor(
    key = DEFAULT_AUTOSAVE_KEY,
    factory: IDBFactory | null = typeof indexedDB !== 'undefined' ? indexedDB : null,
  ) {
    this.key = key;
    this.factory = factory;
  }

  async load(): Promise<string | null> {
    if (!this.factory) return null;
    const result = await withAutoSaveStore<unknown>(this.factory, 'readonly', (store) =>
      store.get(this.key),
    );
    return typeof result === 'string' ? result : null;
  }

  async save(jsonText: string): Promise<void> {
    if (!this.factory) return;
    await withAutoSaveStore(this.factory, 'readwrite', (store) =>
      store.put(jsonText, this.key),
    );
  }

  async clear(): Promise<void> {
    if (!this.factory) return;
    await withAutoSaveStore(this.factory, 'readwrite', (store) =>
      store.delete(this.key),
    );
  }
}
