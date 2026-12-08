import { useEffect, useState } from 'react';
import { getVersionEntry } from '@/data/changelog';
import { UPDATE_INFO_STORAGE_KEY, isUpdateInfo, type UpdateInfo } from '@/types/updateInfo';

export function useWhatsNew() {
  const currentVersion = chrome.runtime.getManifest().version;
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let isDisposed = false;

    const applyUpdateInfo = (value: unknown) => {
      if (isDisposed) {
        return;
      }

      setUpdateInfo(isUpdateInfo(value) ? value : null);
      setIsLoaded(true);
    };

    const loadUpdateInfo = async () => {
      const result = await chrome.storage.local.get(UPDATE_INFO_STORAGE_KEY);
      applyUpdateInfo(result[UPDATE_INFO_STORAGE_KEY]);
    };

    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local' || !(UPDATE_INFO_STORAGE_KEY in changes)) {
        return;
      }

      applyUpdateInfo(changes[UPDATE_INFO_STORAGE_KEY]?.newValue);
    };

    loadUpdateInfo().catch(() => {
      applyUpdateInfo(null);
    });
    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      isDisposed = true;
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  const hasPendingUpdate = updateInfo?.currentVersion === currentVersion;
  const entry = hasPendingUpdate ? getVersionEntry(currentVersion) : undefined;
  const shouldShow = isLoaded && hasPendingUpdate && !!entry;

  const clearPendingUpdate = async () => {
    setUpdateInfo(null);
    setIsLoaded(true);
    await chrome.storage.local.remove(UPDATE_INFO_STORAGE_KEY);
  };

  const dismiss = () => {
    clearPendingUpdate().catch(() => {
      // Keep the local dismissal even if storage cleanup fails.
    });
  };

  const openReleaseNotes = () => {
    Promise.allSettled([
      chrome.tabs.create({ url: chrome.runtime.getURL('release-notes.html') }),
      clearPendingUpdate(),
    ]).catch(() => {
      // allSettled should not reject, but avoid surfacing unexpected runtime errors.
    });
  };

  return { isLoaded, shouldShow, entry, dismiss, openReleaseNotes };
}
