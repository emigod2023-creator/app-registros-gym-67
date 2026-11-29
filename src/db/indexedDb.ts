import type {
  ActiveSession,
  AppSettings,
  Exercise,
  MuscleGroup,
  PhotoRecord,
  Routine,
  WorkoutHistoryEntry,
} from '../types/gym';
import { APP_VERSION } from '../utils/backup';

export const DB_NAME = 'gym67_local_db';
export const DB_VERSION = 1;

export const STORES = {
  GROUPS: 'groups',
  EXERCISES: 'exercises',
  ROUTINES: 'routines',
  ACTIVE_SESSIONS: 'activeSessions',
  HISTORY: 'history',
  PHOTOS: 'photos',
  SETTINGS: 'settings',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app-settings',
  theme: 'dark',
  preferredUnit: 'kg',
  showBothUnits: true,
  defaultRestSeconds: 90,
  autoStartRestTimer: false,
  appVersion: APP_VERSION,
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = req.result;
      const oldVersion = event.oldVersion;

      if (oldVersion < 1) {
        if (!db.objectStoreNames.contains(STORES.GROUPS)) {
          const store = db.createObjectStore(STORES.GROUPS, { keyPath: 'id' });
          store.createIndex('order', 'order', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.EXERCISES)) {
          const store = db.createObjectStore(STORES.EXERCISES, { keyPath: 'id' });
          store.createIndex('groupId', 'groupId', { unique: false });
          store.createIndex('order', 'order', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.ROUTINES)) {
          db.createObjectStore(STORES.ROUTINES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.ACTIVE_SESSIONS)) {
          db.createObjectStore(STORES.ACTIVE_SESSIONS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.HISTORY)) {
          const store = db.createObjectStore(STORES.HISTORY, { keyPath: 'id' });
          store.createIndex('finishedAt', 'finishedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.PHOTOS)) {
          db.createObjectStore(STORES.PHOTOS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.SETTINGS)) {
          db.createObjectStore(STORES.SETTINGS, { keyPath: 'id' });
        }
      }
      // Future migrations (oldVersion < 2, etc.) preserve existing stores safely without deleting user data.
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('No se pudo abrir IndexedDB'));
  });
}

function getAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error || new Error(`Error leyendo ${storeName}`));
  });
}

export interface FullLocalDatabaseSnapshot {
  groups: MuscleGroup[];
  exercises: Exercise[];
  routines: Routine[];
  activeSessions: ActiveSession[];
  history: WorkoutHistoryEntry[];
  photos: PhotoRecord[];
  settings: AppSettings;
}

export async function loadAllLocalData(): Promise<FullLocalDatabaseSnapshot> {
  const db = await openDatabase();
  try {
    const [groups, exercises, routines, activeSessions, history, photos, settingsList] =
      await Promise.all([
        getAllFromStore<MuscleGroup>(db, STORES.GROUPS),
        getAllFromStore<Exercise>(db, STORES.EXERCISES),
        getAllFromStore<Routine>(db, STORES.ROUTINES),
        getAllFromStore<ActiveSession>(db, STORES.ACTIVE_SESSIONS),
        getAllFromStore<WorkoutHistoryEntry>(db, STORES.HISTORY),
        getAllFromStore<PhotoRecord>(db, STORES.PHOTOS),
        getAllFromStore<AppSettings>(db, STORES.SETTINGS),
      ]);

    const settings = settingsList[0]
      ? { ...DEFAULT_SETTINGS, ...settingsList[0], appVersion: APP_VERSION }
      : { ...DEFAULT_SETTINGS };

    return {
      groups: groups.sort((a, b) => a.order - b.order),
      exercises: exercises.sort((a, b) => a.order - b.order),
      routines: routines.sort((a, b) => b.updatedAt - a.updatedAt),
      activeSessions: activeSessions.sort((a, b) => b.updatedAt - a.updatedAt),
      history: history.sort((a, b) => b.finishedAt - a.finishedAt),
      photos,
      settings,
    };
  } finally {
    db.close();
  }
}

export async function putRecord<T>(storeName: string, record: T): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error(`Error guardando en ${storeName}`));
      tx.onabort = () => reject(tx.error || new Error(`Transacción abortada en ${storeName}`));
    });
  } finally {
    db.close();
  }
}

export async function putManyRecords<T>(storeName: string, records: T[]): Promise<void> {
  if (records.length === 0) return;
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const rec of records) {
        store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error(`Error guardando lote en ${storeName}`));
      tx.onabort = () => reject(tx.error || new Error(`Transacción abortada en ${storeName}`));
    });
  } finally {
    db.close();
  }
}

export async function deleteRecord(storeName: string, id: string): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error(`Error eliminando de ${storeName}`));
      tx.onabort = () => reject(tx.error || new Error(`Transacción abortada en ${storeName}`));
    });
  } finally {
    db.close();
  }
}

export async function replaceStoreRecords<T>(storeName: string, records: T[]): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      for (const rec of records) {
        store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error(`Error reemplazando ${storeName}`));
      tx.onabort = () => reject(tx.error || new Error(`Transacción abortada en ${storeName}`));
    });
  } finally {
    db.close();
  }
}

/**
 * Atomic single-transaction full restore or merge commit across all object stores.
 * If any step fails, IndexedDB automatically rolls back the entire transaction.
 */
export async function commitFullDatabaseSnapshot(
  snapshot: FullLocalDatabaseSnapshot
): Promise<void> {
  const db = await openDatabase();
  try {
    const storeNames = [
      STORES.GROUPS,
      STORES.EXERCISES,
      STORES.ROUTINES,
      STORES.ACTIVE_SESSIONS,
      STORES.HISTORY,
      STORES.PHOTOS,
      STORES.SETTINGS,
    ];
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      for (const name of storeNames) {
        tx.objectStore(name).clear();
      }
      for (const g of snapshot.groups) tx.objectStore(STORES.GROUPS).put(g);
      for (const e of snapshot.exercises) tx.objectStore(STORES.EXERCISES).put(e);
      for (const r of snapshot.routines) tx.objectStore(STORES.ROUTINES).put(r);
      for (const a of snapshot.activeSessions) tx.objectStore(STORES.ACTIVE_SESSIONS).put(a);
      for (const h of snapshot.history) tx.objectStore(STORES.HISTORY).put(h);
      for (const p of snapshot.photos) tx.objectStore(STORES.PHOTOS).put(p);
      tx.objectStore(STORES.SETTINGS).put({ ...snapshot.settings, id: 'app-settings' });

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Error en restauración atómica de IndexedDB'));
      tx.onabort = () => reject(tx.error || new Error('Restauración abortada; datos previos intactos'));
    });
  } finally {
    db.close();
  }
}

export async function clearAllLocalData(): Promise<void> {
  await commitFullDatabaseSnapshot({
    groups: [],
    exercises: [],
    routines: [],
    activeSessions: [],
    history: [],
    photos: [],
    settings: { ...DEFAULT_SETTINGS },
  });
}

export interface StorageStatusInfo {
  persisted: boolean;
  supported: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
}

export async function requestAndInspectStorage(): Promise<StorageStatusInfo> {
  const supported = typeof navigator !== 'undefined' && 'storage' in navigator;
  if (!supported) {
    return { persisted: false, supported: false, usageBytes: null, quotaBytes: null };
  }

  let persisted = false;
  try {
    if (typeof navigator.storage.persisted === 'function') {
      persisted = await navigator.storage.persisted();
    }
    if (!persisted && typeof navigator.storage.persist === 'function') {
      persisted = await navigator.storage.persist();
    }
  } catch {
    persisted = false;
  }

  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  try {
    if (typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      usageBytes = typeof est.usage === 'number' ? est.usage : null;
      quotaBytes = typeof est.quota === 'number' ? est.quota : null;
    }
  } catch {
    // ignore
  }

  return { persisted, supported: true, usageBytes, quotaBytes };
}
