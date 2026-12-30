import type { BookMeta, Folder, ReadingProfile } from '../types';

const DB_NAME = 'estante-virtual-db';
const DB_VERSION = 1;

const STORE_EPUBS = 'epubs';
const STORE_COVERS = 'covers';
const STORE_LOCATIONS = 'locations';
const STORE_META = 'meta';

export interface StoredCoverEntry {
  blob: Blob;
  coverPath: string | null;
}

export interface CachedLibrarySnapshot {
  displayName: string;
  defaultProfileId: string;
  profiles: ReadingProfile[];
  folders: Folder[];
  books: BookMeta[];
  savedAt: number;
}

export interface PendingProgressEntry {
  progress: number;
  cfi: string;
  updatedAt: number;
}

export type PendingProgressMap = Record<string, PendingProgressEntry>;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_EPUBS)) {
        db.createObjectStore(STORE_EPUBS);
      }
      if (!db.objectStoreNames.contains(STORE_COVERS)) {
        db.createObjectStore(STORE_COVERS);
      }
      if (!db.objectStoreNames.contains(STORE_LOCATIONS)) {
        db.createObjectStore(STORE_LOCATIONS);
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Erro ao abrir banco local.'));
    };
  });

  return dbPromise;
}

function runRequest<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

// ===== Arquivos EPUB =====
export async function saveEpubFile(bookId: string, buffer: ArrayBuffer): Promise<void> {
  await runRequest(STORE_EPUBS, 'readwrite', (store) =>
    store.put(buffer.slice(0), bookId)
  );
}

export async function getEpubFile(bookId: string): Promise<ArrayBuffer | null> {
  const result = await runRequest<ArrayBuffer | undefined>(STORE_EPUBS, 'readonly', (store) =>
    store.get(bookId)
  );
  return result ? result.slice(0) : null;
}

export async function hasEpubFile(bookId: string): Promise<boolean> {
  const key = await runRequest<IDBValidKey | undefined>(STORE_EPUBS, 'readonly', (store) =>
    store.getKey(bookId)
  );
  return key !== undefined;
}

export async function deleteEpubFile(bookId: string): Promise<void> {
  await runRequest(STORE_EPUBS, 'readwrite', (store) => store.delete(bookId));
}

export async function getAllOfflineBookIds(): Promise<string[]> {
  const keys = await runRequest<IDBValidKey[]>(STORE_EPUBS, 'readonly', (store) =>
    store.getAllKeys()
  );
  return keys.map((k) => String(k));
}

// ===== Capas em cache offline =====
export async function saveCoverBlob(
  bookId: string,
  blob: Blob,
  coverPath: string | null
): Promise<void> {
  const entry: StoredCoverEntry = { blob, coverPath };
  await runRequest(STORE_COVERS, 'readwrite', (store) => store.put(entry, bookId));
}

export async function getCoverEntry(bookId: string): Promise<StoredCoverEntry | null> {
  const result = await runRequest<StoredCoverEntry | undefined>(
    STORE_COVERS,
    'readonly',
    (store) => store.get(bookId)
  );
  return result ?? null;
}

export async function deleteCoverBlob(bookId: string): Promise<void> {
  await runRequest(STORE_COVERS, 'readwrite', (store) => store.delete(bookId));
}

export async function getAllCachedCovers(): Promise<Record<string, StoredCoverEntry>> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const map: Record<string, StoredCoverEntry> = {};
    const tx = db.transaction(STORE_COVERS, 'readonly');
    const store = tx.objectStore(STORE_COVERS);
    const cursorReq = store.openCursor();

    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        map[String(cursor.key)] = cursor.value as StoredCoverEntry;
        cursor.continue();
      } else {
        resolve(map);
      }
    };

    cursorReq.onerror = () => reject(cursorReq.error);
  });
}

// ===== Posições calculadas (epub.js locations) =====
export async function saveBookLocations(bookId: string, locations: string): Promise<void> {
  await runRequest(STORE_LOCATIONS, 'readwrite', (store) =>
    store.put(locations, bookId)
  );
}

export async function getBookLocations(bookId: string): Promise<string | null> {
  const result = await runRequest<string | undefined>(
    STORE_LOCATIONS,
    'readonly',
    (store) => store.get(bookId)
  );
  return result ?? null;
}

// ===== Snapshot da biblioteca e fila de progresso offline =====
export async function saveLibrarySnapshot(
  userId: string,
  snapshot: CachedLibrarySnapshot
): Promise<void> {
  await runRequest(STORE_META, 'readwrite', (store) =>
    store.put(snapshot, `snapshot:${userId}`)
  );
}

export async function getLibrarySnapshot(
  userId: string
): Promise<CachedLibrarySnapshot | null> {
  const result = await runRequest<CachedLibrarySnapshot | undefined>(
    STORE_META,
    'readonly',
    (store) => store.get(`snapshot:${userId}`)
  );
  return result ?? null;
}

export async function savePendingProgressMap(
  userId: string,
  map: PendingProgressMap
): Promise<void> {
  await runRequest(STORE_META, 'readwrite', (store) =>
    store.put(map, `pending-progress:${userId}`)
  );
}

export async function getPendingProgressMap(userId: string): Promise<PendingProgressMap> {
  const result = await runRequest<PendingProgressMap | undefined>(
    STORE_META,
    'readonly',
    (store) => store.get(`pending-progress:${userId}`)
  );
  return result ?? {};
}

// ===== Limpeza =====
export async function deleteBookAssets(bookId: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_EPUBS, STORE_COVERS, STORE_LOCATIONS], 'readwrite');
    tx.objectStore(STORE_EPUBS).delete(bookId);
    tx.objectStore(STORE_COVERS).delete(bookId);
    tx.objectStore(STORE_LOCATIONS).delete(bookId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllCache(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      [STORE_EPUBS, STORE_COVERS, STORE_LOCATIONS, STORE_META],
      'readwrite'
    );
    tx.objectStore(STORE_EPUBS).clear();
    tx.objectStore(STORE_COVERS).clear();
    tx.objectStore(STORE_LOCATIONS).clear();
    tx.objectStore(STORE_META).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}