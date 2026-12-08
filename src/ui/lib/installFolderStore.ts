// GitHub build only. Where LaQta keeps the handle to its own install folder, so the one-click
// updater (pages/update) and the settings row (pages/popup) read the same saved choice.
// A FileSystemDirectoryHandle can be stored in IndexedDB as is; the browser keeps the grant.

export type PermissionState = 'granted' | 'denied' | 'prompt';

/** The directory handle plus the permission methods the DOM typings do not have yet. */
export interface InstallFolderHandle extends FileSystemDirectoryHandle {
  queryPermission(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
}

export type FolderStatus = 'none' | PermissionState;

const DB_NAME = 'laqta-update';
const STORE_NAME = 'kv';
const HANDLE_KEY = 'install-folder';

const openDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const run = async <T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> => {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
};

const isFolderHandle = (value: unknown): value is InstallFolderHandle =>
  typeof value === 'object' &&
  value !== null &&
  (value as { kind?: unknown }).kind === 'directory' &&
  typeof (value as { queryPermission?: unknown }).queryPermission === 'function';

/** The saved folder handle, or null when none is saved (or the browser dropped it). */
export const loadSavedFolder = async (): Promise<InstallFolderHandle | null> => {
  try {
    const value = await run('readonly', (store) => store.get(HANDLE_KEY));
    return isFolderHandle(value) ? value : null;
  } catch {
    return null;
  }
};

export const saveFolder = async (handle: InstallFolderHandle): Promise<void> => {
  await run('readwrite', (store) => store.put(handle, HANDLE_KEY));
};

export const forgetFolder = async (): Promise<void> => {
  await run('readwrite', (store) => store.delete(HANDLE_KEY));
};

/** Reads the saved folder's permission without showing a prompt. */
export const readFolderStatus = async (): Promise<FolderStatus> => {
  const handle = await loadSavedFolder();
  if (!handle) return 'none';
  try {
    return await handle.queryPermission({ mode: 'readwrite' });
  } catch {
    return 'prompt';
  }
};

/** True when this browser can pick a folder and keep the handle (Chrome yes, Brave no). */
export const isFolderPickerSupported = (): boolean =>
  typeof (globalThis as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
