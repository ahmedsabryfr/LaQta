import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  SESSION_RETENTION,
  SESSION_SCHEMA_VERSION,
  getSessionImageKey,
  type StoredSession,
} from '@/pages/editor/utils/editorSession';
import {
  SESSION_DB_NAME,
  closeSessionDb,
  deleteSessions,
  listSessionSummaries,
  loadSession,
  pruneSessions,
  putSession,
  setSessionThumbnail,
} from '@/pages/editor/utils/sessionStore';

const DAY = 24 * 60 * 60 * 1000;
const MB = 1024 * 1024;

const makeSession = (id: string, updatedAt: number, imageBytes = 100): StoredSession => ({
  id,
  schemaVersion: SESSION_SCHEMA_VERSION,
  createdAt: updatedAt,
  updatedAt,
  title: `Edit ${id}`,
  image: new Blob([new Uint8Array(imageBytes)], { type: 'image/png' }),
  imageWidth: 40,
  imageHeight: 30,
  payload: { mime: 'image/png', domain: 'example.com' },
  history: [[]],
  historyIndex: 0,
  hasUnexportedChanges: false,
});

const requestToPromise = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Writes a database the way Phase 1 (schema v1) left it: only the `sessions` store. */
const seedVersion1 = async (records: unknown[]) => {
  const request = indexedDB.open(SESSION_DB_NAME, 1);
  request.onupgradeneeded = () => {
    const store = request.result.createObjectStore('sessions', { keyPath: 'id' });
    store.createIndex('updatedAt', 'updatedAt');
  };
  const db = await requestToPromise(request);
  const transaction = db.transaction('sessions', 'readwrite');
  for (const record of records) transaction.objectStore('sessions').put(record);
  await new Promise((resolve) => (transaction.oncomplete = resolve));
  db.close();
};

beforeEach(async () => {
  await closeSessionDb();
  globalThis.indexedDB = new IDBFactory();
});

afterEach(async () => {
  await closeSessionDb();
});

describe('session database upgrade', () => {
  it('keeps v1 sessions and gives each a summary', async () => {
    const kept = makeSession('kept', 5_000, 2048);
    await seedVersion1([kept, { id: 'broken', updatedAt: 1, schemaVersion: 1 }]);

    const summaries = await listSessionSummaries();
    expect(summaries.map((summary) => summary.id)).toEqual(['kept']);
    expect(summaries[0]).toMatchObject({
      title: 'Edit kept',
      domain: 'example.com',
      imageWidth: 40,
      imageHeight: 30,
      shapeCount: 0,
      imageKey: getSessionImageKey(kept.image, 40, 30),
    });
    expect(summaries[0].thumbnail).toBeUndefined();
    expect(summaries[0].byteSize).toBeGreaterThanOrEqual(2048);

    const restored = await loadSession('kept');
    expect(restored?.image.size).toBe(2048);
    // A record v1 could not restore either is dropped, not carried forward.
    expect(await loadSession('broken')).toBeNull();
  });

  it('creates both stores on a fresh install', async () => {
    await putSession(makeSession('a', 1));
    expect((await listSessionSummaries()).map((summary) => summary.id)).toEqual(['a']);
    expect(await loadSession('a')).not.toBeNull();
  });
});

describe('session summaries', () => {
  it('lists newest first', async () => {
    await putSession(makeSession('older', 1));
    await putSession(makeSession('newer', 2));
    expect((await listSessionSummaries()).map((summary) => summary.id)).toEqual(['newer', 'older']);
  });

  it('keeps the thumbnail while the image is the same and drops it after a crop', async () => {
    const session = makeSession('s', 1);
    const summary = await putSession(session);
    const thumbnail = new Blob([new Uint8Array(10)], { type: 'image/webp' });
    expect(await setSessionThumbnail('s', summary.imageKey, thumbnail)).toBe(true);

    await putSession({ ...session, updatedAt: 2, history: [[], []], historyIndex: 1 });
    let [stored] = await listSessionSummaries();
    expect(stored.thumbnail?.size).toBe(10);

    const cropped = new Blob([new Uint8Array(60)], { type: 'image/png' });
    await putSession({ ...session, updatedAt: 3, image: cropped, imageWidth: 20 });
    [stored] = await listSessionSummaries();
    expect(stored.thumbnail).toBeUndefined();
  });

  it('refuses a thumbnail made from an image the session no longer has', async () => {
    await putSession(makeSession('s', 1));
    const thumbnail = new Blob([new Uint8Array(10)], { type: 'image/webp' });
    expect(await setSessionThumbnail('s', 'stale-key', thumbnail)).toBe(false);
    expect(await setSessionThumbnail('gone', 'any', thumbnail)).toBe(false);
  });

  it('deletes a session and its summary together', async () => {
    await putSession(makeSession('a', 1));
    await putSession(makeSession('b', 2));
    await deleteSessions(['a']);
    expect(await loadSession('a')).toBeNull();
    expect((await listSessionSummaries()).map((summary) => summary.id)).toEqual(['b']);
  });
});

describe('pruneSessions', () => {
  it('keeps the newest 10', async () => {
    const now = 100 * DAY;
    for (let index = 0; index < 13; index += 1) {
      await putSession(makeSession(`s${index}`, now - index * 1000));
    }
    const dropped = await pruneSessions(SESSION_RETENTION, [], now);
    expect(dropped.sort()).toEqual(['s10', 's11', 's12']);
    expect(await listSessionSummaries()).toHaveLength(10);
    expect(await loadSession('s12')).toBeNull();
  });

  it('drops edits older than 7 days but keeps open ones', async () => {
    const now = 100 * DAY;
    await putSession(makeSession('fresh', now - 6 * DAY));
    await putSession(makeSession('stale', now - 8 * DAY));
    await putSession(makeSession('stale-open', now - 9 * DAY));
    const dropped = await pruneSessions(SESSION_RETENTION, ['stale-open'], now);
    expect(dropped).toEqual(['stale']);
    expect((await listSessionSummaries()).map((summary) => summary.id)).toEqual([
      'fresh',
      'stale-open',
    ]);
  });

  it('keeps the total under the size cap', async () => {
    const now = 100 * DAY;
    // Three 90 MB edits: two fit in 200 MB, the oldest does not.
    for (let index = 0; index < 3; index += 1) {
      await putSession(makeSession(`big${index}`, now - index * 1000, 90 * MB));
    }
    expect(await pruneSessions(SESSION_RETENTION, [], now)).toEqual(['big2']);
  });
});
