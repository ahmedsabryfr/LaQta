// IndexedDB storage for autosaved editor sessions. `sessions` holds one full record per session
// (image Blob + history); `summaries` holds what the Recent edits grid shows, thumbnail included,
// so listing never reads an image or a history. Both are keyed by session id and indexed by
// update time. What to keep is decided by the retention policy in editorSession.ts.
import {
  buildSessionSummary,
  isRestorableSession,
  selectSessionsToPrune,
  type SessionRetention,
  type StoredSession,
  type StoredSessionSummary,
} from './editorSession';

export const SESSION_DB_NAME = 'laqta-editor';
/** v1: `sessions`. v2: adds `summaries`, filled from the existing sessions on upgrade. */
export const SESSION_DB_VERSION = 2;
const SESSIONS_STORE = 'sessions';
const SUMMARIES_STORE = 'summaries';
const UPDATED_AT_INDEX = 'updatedAt';

let dbPromise: Promise<IDBDatabase> | null = null;

/** Creates or upgrades the stores. Existing sessions are kept and get a summary each. */
const upgradeDb = (request: IDBOpenDBRequest, oldVersion: number) => {
  const db = request.result;
  const transaction = request.transaction;
  if (!transaction) return;

  if (oldVersion < 1) {
    const sessions = db.createObjectStore(SESSIONS_STORE, { keyPath: 'id' });
    sessions.createIndex(UPDATED_AT_INDEX, 'updatedAt');
  }

  if (oldVersion < 2) {
    const summaries = db.createObjectStore(SUMMARIES_STORE, { keyPath: 'id' });
    summaries.createIndex(UPDATED_AT_INDEX, 'updatedAt');
    if (oldVersion >= 1) {
      // Summaries for sessions saved by v1. Thumbnails are made later, when the grid shows them.
      const cursorRequest = transaction.objectStore(SESSIONS_STORE).openCursor();
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) return;
        const record: unknown = cursor.value;
        if (isRestorableSession(record)) summaries.put(buildSessionSummary(record));
        else cursor.delete();
        cursor.continue();
      };
    }
  }
};

const openDb = (): Promise<IDBDatabase> => {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(SESSION_DB_NAME, SESSION_DB_VERSION);
      request.onupgradeneeded = (event) => upgradeDb(request, event.oldVersion);
      request.onsuccess = () => {
        const db = request.result;
        // Another tab upgrading the schema closes this connection; reopen on next use.
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
      request.onblocked = () => {
        // An older page still holds v1 open; it closes on `versionchange`, then this resolves.
      };
    });
  }
  return dbPromise;
};

/** Closes the cached connection; the next call reopens it. For tests. */
export const closeSessionDb = async () => {
  const pending = dbPromise;
  dbPromise = null;
  if (pending) (await pending.catch(() => null))?.close();
};

const requestToPromise = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const transactionDone = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });

/** Extra details for the summary that the stored record does not keep. */
export interface SessionSummaryExtra {
  domain?: string;
  boardItemCount?: number;
}

/**
 * Saves a session and its summary together. The summary keeps its thumbnail while the image is
 * the same one; after a crop it is dropped until a new one is made.
 */
export const putSession = async (
  session: StoredSession,
  extra: SessionSummaryExtra = {}
): Promise<StoredSessionSummary> => {
  const db = await openDb();
  const transaction = db.transaction([SESSIONS_STORE, SUMMARIES_STORE], 'readwrite');
  const summaries = transaction.objectStore(SUMMARIES_STORE);
  const summary = buildSessionSummary(session, extra);
  transaction.objectStore(SESSIONS_STORE).put(session);
  const previousRequest = summaries.get(session.id);
  previousRequest.onsuccess = () => {
    const previous = previousRequest.result as StoredSessionSummary | undefined;
    if (previous?.thumbnail && previous.thumbnailKey === summary.imageKey) {
      summary.thumbnail = previous.thumbnail;
      summary.thumbnailKey = previous.thumbnailKey;
      summary.byteSize += previous.thumbnail.size;
    }
    summaries.put(summary);
  };
  await transactionDone(transaction);
  return summary;
};

/** Stores a thumbnail, unless the session's image changed since it was made. */
export const setSessionThumbnail = async (
  id: string,
  imageKey: string,
  thumbnail: Blob
): Promise<boolean> => {
  const db = await openDb();
  const transaction = db.transaction(SUMMARIES_STORE, 'readwrite');
  const store = transaction.objectStore(SUMMARIES_STORE);
  let stored = false;
  const request = store.get(id);
  request.onsuccess = () => {
    const summary = request.result as StoredSessionSummary | undefined;
    if (!summary || summary.imageKey !== imageKey) return;
    const previousSize = summary.thumbnail?.size ?? 0;
    store.put({
      ...summary,
      thumbnail,
      thumbnailKey: imageKey,
      byteSize: summary.byteSize - previousSize + thumbnail.size,
    });
    stored = true;
  };
  await transactionDone(transaction);
  return stored;
};

export const deleteSessions = async (ids: readonly string[]): Promise<void> => {
  if (!ids.length) return;
  const db = await openDb();
  const transaction = db.transaction([SESSIONS_STORE, SUMMARIES_STORE], 'readwrite');
  const sessions = transaction.objectStore(SESSIONS_STORE);
  const summaries = transaction.objectStore(SUMMARIES_STORE);
  for (const id of ids) {
    sessions.delete(id);
    summaries.delete(id);
  }
  await transactionDone(transaction);
};

export const deleteSession = (id: string) => deleteSessions([id]);

/** Every session's summary, newest first. */
export const listSessionSummaries = async (): Promise<StoredSessionSummary[]> => {
  const db = await openDb();
  const transaction = db.transaction(SUMMARIES_STORE, 'readonly');
  const index = transaction.objectStore(SUMMARIES_STORE).index(UPDATED_AT_INDEX);
  const summaries = await requestToPromise(index.getAll());
  return (summaries as StoredSessionSummary[]).reverse();
};

/** One saved session by id, or null when it is gone or can no longer be restored. */
export const loadSession = async (id: string): Promise<StoredSession | null> => {
  const db = await openDb();
  const transaction = db.transaction(SESSIONS_STORE, 'readonly');
  const record: unknown = await requestToPromise(transaction.objectStore(SESSIONS_STORE).get(id));
  return isRestorableSession(record) ? record : null;
};

/**
 * Deletes the sessions the retention policy no longer keeps, plus any record that lost its
 * other half (a session without a summary, or the reverse). Resolves with the ids deleted.
 */
export const pruneSessions = async (
  retention: SessionRetention,
  keepIds: readonly string[] = [],
  now = Date.now()
): Promise<string[]> => {
  const db = await openDb();
  const readTransaction = db.transaction([SESSIONS_STORE, SUMMARIES_STORE], 'readonly');
  const [sessionKeys, summaryKeys] = await Promise.all([
    requestToPromise(readTransaction.objectStore(SESSIONS_STORE).getAllKeys()),
    requestToPromise(readTransaction.objectStore(SUMMARIES_STORE).getAllKeys()),
  ]);
  const summaries = await listSessionSummaries();
  const sessionIds = new Set(sessionKeys.map(String));
  const summaryIds = new Set(summaryKeys.map(String));
  const orphans = [
    ...[...sessionIds].filter((id) => !summaryIds.has(id)),
    ...[...summaryIds].filter((id) => !sessionIds.has(id)),
  ].filter((id) => !keepIds.includes(id));
  const dropped = selectSessionsToPrune(
    summaries.filter((summary) => sessionIds.has(summary.id)),
    retention,
    now,
    keepIds
  );
  const ids = [...new Set([...dropped, ...orphans])];
  await deleteSessions(ids);
  return ids;
};
