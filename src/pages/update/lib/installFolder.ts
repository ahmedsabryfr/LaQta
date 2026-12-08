// Connecting the updater to the folder Chrome loads LaQta from. Three questions, in order:
// is a folder saved, may we write to it, and is it really the folder Chrome loads from.

import {
  forgetFolder,
  isFolderPickerSupported,
  loadSavedFolder,
  saveFolder,
  type InstallFolderHandle,
  type PermissionState,
} from '@/ui/lib/installFolderStore';

export { isFolderPickerSupported, loadSavedFolder, forgetFolder };
export type { InstallFolderHandle, PermissionState };

export const FOLDER_CHECK_FILE = '.laqta-folder-check';

/** Opens the folder picker. Returns null when the user closes it without choosing. */
export const chooseFolder = async (): Promise<InstallFolderHandle | null> => {
  const picker = (
    globalThis as unknown as {
      showDirectoryPicker?: (options: {
        mode: 'readwrite';
        id: string;
      }) => Promise<InstallFolderHandle>;
    }
  ).showDirectoryPicker;
  if (!picker) throw new Error('This browser cannot pick a folder.');
  try {
    const handle = await picker.call(globalThis, { mode: 'readwrite', id: 'laqta-folder' });
    // The picker normally grants read and write at once. If it did not, the caller asks next.
    await saveFolder(handle);
    return handle;
  } catch (error) {
    if ((error as { name?: string }).name === 'AbortError') return null;
    throw error;
  }
};

/** Reads the permission without a prompt. A browser that cannot answer counts as "prompt". */
export const queryAccess = async (handle: InstallFolderHandle): Promise<PermissionState> => {
  try {
    return await handle.queryPermission({ mode: 'readwrite' });
  } catch {
    return 'prompt';
  }
};

/** Shows Chrome's permission prompt. Call it only from a click. */
export const requestAccess = async (handle: InstallFolderHandle): Promise<PermissionState> =>
  handle.requestPermission({ mode: 'readwrite' });

export type FolderCheck =
  { ok: true } | { ok: false; reason: 'mismatch' | 'error'; detail: string };

export interface FolderCheckDeps {
  /** Address of a file inside the running extension. */
  getUrl: (path: string) => string;
  fetchFile: (url: string, init: RequestInit) => Promise<Response>;
  randomToken: () => string;
}

const defaultDeps = (): FolderCheckDeps => ({
  getUrl: (path) => chrome.runtime.getURL(path),
  fetchFile: (url, init) => fetch(url, init),
  randomToken: () => crypto.randomUUID(),
});

/**
 * Proves the saved folder is the one Chrome loads LaQta from: writes a file with a random token
 * into the folder, reads it back through the extension's own address, then deletes it. Chrome may
 * load LaQta from another path than the one the handle points to (a copy, a moved folder).
 */
export const checkInstallFolder = async (
  folder: FileSystemDirectoryHandle,
  deps: FolderCheckDeps = defaultDeps()
): Promise<FolderCheck> => {
  const token = deps.randomToken();
  let wrote = false;
  try {
    const file = await folder.getFileHandle(FOLDER_CHECK_FILE, { create: true });
    const writable = await file.createWritable();
    await writable.write(token);
    await writable.close();
    wrote = true;

    let text = '';
    try {
      const response = await deps.fetchFile(deps.getUrl(FOLDER_CHECK_FILE), { cache: 'no-store' });
      if (response.ok) text = await response.text();
    } catch {
      // The file is not there under LaQta's own address: Chrome loads LaQta from another folder.
    }
    return text === token
      ? { ok: true }
      : { ok: false, reason: 'mismatch', detail: 'The check file did not show up in LaQta.' };
  } catch (error) {
    return {
      ok: false,
      reason: 'error',
      detail: error instanceof Error ? error.message : String(error),
    };
  } finally {
    if (wrote) await folder.removeEntry(FOLDER_CHECK_FILE).catch(() => undefined);
  }
};
