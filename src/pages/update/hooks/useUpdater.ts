import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getAvailableUpdate,
  readUpdateCheckState,
  type AvailableUpdate,
} from '@/ui/lib/updateCheck';
import {
  applyUpdate,
  prepareUpdate,
  UpdateError,
  type PreparedUpdate,
  type RunningManifest,
} from '../lib/applyUpdate';
import { downloadRelease, type DownloadProgress } from '../lib/download';
import {
  checkInstallFolder,
  chooseFolder,
  isFolderPickerSupported,
  loadSavedFolder,
  queryAccess,
  requestAccess,
  type InstallFolderHandle,
} from '../lib/installFolder';

export type Connection =
  | { kind: 'loading' }
  | { kind: 'unsupported' }
  | { kind: 'choose' }
  | { kind: 'allow'; blocked: boolean }
  | { kind: 'checking' }
  | { kind: 'wrong-folder' }
  | { kind: 'problem'; message: string }
  | { kind: 'connected' };

export type Job =
  | { kind: 'idle' }
  | { kind: 'downloading'; progress: DownloadProgress | null }
  | { kind: 'verifying' }
  | { kind: 'ready'; prepared: PreparedUpdate }
  | { kind: 'installing' }
  | { kind: 'restarting' }
  | { kind: 'failed'; message: string };

const messageOf = (error: unknown): string =>
  error instanceof UpdateError || error instanceof Error ? error.message : String(error);

export function useUpdater() {
  const [connection, setConnection] = useState<Connection>({ kind: 'loading' });
  const [job, setJob] = useState<Job>({ kind: 'idle' });
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const [updateLoaded, setUpdateLoaded] = useState(false);
  const handleRef = useRef<InstallFolderHandle | null>(null);
  const zipRef = useRef<Uint8Array | null>(null);

  const verifyFolder = useCallback(async (handle: InstallFolderHandle) => {
    setConnection({ kind: 'checking' });
    const result = await checkInstallFolder(handle);
    if (result.ok) setConnection({ kind: 'connected' });
    else if (result.reason === 'mismatch') setConnection({ kind: 'wrong-folder' });
    else setConnection({ kind: 'problem', message: result.detail });
  }, []);

  const connectSaved = useCallback(
    async (handle: InstallFolderHandle) => {
      handleRef.current = handle;
      if ((await queryAccess(handle)) === 'granted') await verifyFolder(handle);
      else setConnection({ kind: 'allow', blocked: false });
    },
    [verifyFolder]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const current = chrome.runtime.getManifest().version;
        const state = await readUpdateCheckState();
        if (active) {
          setUpdate(getAvailableUpdate({ ...state, dismissedVersion: null }, current));
          setUpdateLoaded(true);
        }
        if (!isFolderPickerSupported()) {
          if (active) setConnection({ kind: 'unsupported' });
          return;
        }
        const saved = await loadSavedFolder();
        if (!active) return;
        if (saved) await connectSaved(saved);
        else setConnection({ kind: 'choose' });
      } catch (error) {
        if (active) setConnection({ kind: 'problem', message: messageOf(error) });
      }
    })();
    return () => {
      active = false;
    };
  }, [connectSaved]);

  /** Opens the picker. Must run from a click. */
  const choose = useCallback(async () => {
    try {
      const handle = await chooseFolder();
      if (handle) await connectSaved(handle);
    } catch (error) {
      setConnection({ kind: 'problem', message: messageOf(error) });
    }
  }, [connectSaved]);

  /** Shows Chrome's permission prompt for the saved folder. Must run from a click. */
  const allowAccess = useCallback(async () => {
    const handle = handleRef.current;
    if (!handle) return;
    try {
      const state = await requestAccess(handle);
      if (state === 'granted') await verifyFolder(handle);
      else setConnection({ kind: 'allow', blocked: state === 'denied' });
    } catch (error) {
      setConnection({ kind: 'problem', message: messageOf(error) });
    }
  }, [verifyFolder]);

  const recheck = useCallback(() => {
    if (handleRef.current) void verifyFolder(handleRef.current);
  }, [verifyFolder]);

  /** Downloads the zip and runs every check on it. Nothing is written yet. */
  const download = useCallback(async () => {
    if (!update?.downloadUrl) return;
    try {
      setJob({ kind: 'downloading', progress: null });
      const zip = await downloadRelease(update.downloadUrl, (progress) =>
        setJob({ kind: 'downloading', progress })
      );
      setJob({ kind: 'verifying' });
      const prepared = await prepareUpdate({
        zip,
        digest: update.digest,
        running: chrome.runtime.getManifest() as unknown as RunningManifest,
      });
      zipRef.current = zip;
      setJob({ kind: 'ready', prepared });
    } catch (error) {
      setJob({ kind: 'failed', message: messageOf(error) });
    }
  }, [update]);

  /** Writes the files and restarts LaQta. `permissionsAccepted` comes from the confirm box. */
  const install = useCallback(
    async (permissionsAccepted: boolean) => {
      const handle = handleRef.current;
      const zip = zipRef.current;
      if (!handle || !zip || !update) return;
      try {
        setJob({ kind: 'installing' });
        // Chrome may load LaQta from another folder than the saved one: check again, right now.
        const folder = await checkInstallFolder(handle);
        if (!folder.ok) {
          setConnection(
            folder.reason === 'mismatch'
              ? { kind: 'wrong-folder' }
              : { kind: 'problem', message: folder.detail }
          );
          setJob({ kind: 'idle' });
          return;
        }
        await applyUpdate({
          zip,
          digest: update.digest,
          running: chrome.runtime.getManifest() as unknown as RunningManifest,
          root: handle,
          confirmPermissions: async () => permissionsAccepted,
          reload: () => {
            setJob({ kind: 'restarting' });
            chrome.runtime.reload();
          },
        });
      } catch (error) {
        setJob({ kind: 'failed', message: messageOf(error) });
      }
    },
    [update]
  );

  const resetJob = useCallback(() => {
    zipRef.current = null;
    setJob({ kind: 'idle' });
  }, []);

  return {
    connection,
    job,
    update,
    updateLoaded,
    choose,
    allowAccess,
    recheck,
    download,
    install,
    resetJob,
  };
}
