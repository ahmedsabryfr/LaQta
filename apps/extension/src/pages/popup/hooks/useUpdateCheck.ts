import { useEffect, useState } from 'react';
import {
  selectUpdateBanner,
  readDiskVersion,
  type UpdateBanner,
} from '@/pages/popup/lib/updateBanner';
import {
  dismissUpdate,
  isLocalBuild,
  runUpdateCheck,
  type AvailableUpdate,
} from '@/ui/lib/updateCheck';
import { IS_GITHUB_CHANNEL } from '@/shared/buildChannel';

interface UseUpdateCheckOptions {
  /** False until settings have loaded, and when the user turned the check off. */
  enabled: boolean;
}

export function useUpdateCheck({ enabled }: UseUpdateCheckOptions) {
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const [diskVersion, setDiskVersion] = useState<string | null>(null);
  const [restartDismissed, setRestartDismissed] = useState(false);
  const [downloadStarted, setDownloadStarted] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setUpdate(null);
      return;
    }

    let isDisposed = false;
    void runUpdateCheck({ enabled }).then((result) => {
      if (!isDisposed) setUpdate(result);
    });
    return () => {
      isDisposed = true;
    };
  }, [enabled]);

  // GitHub build only. This reads a local file, so it does not depend on the update-check toggle.
  useEffect(() => {
    if (!IS_GITHUB_CHANNEL) return;

    let isDisposed = false;
    void (async () => {
      if (!(await isLocalBuild())) return;
      const version = await readDiskVersion();
      if (!isDisposed) setDiskVersion(version);
    })();
    return () => {
      isDisposed = true;
    };
  }, []);

  const runningVersion = chrome.runtime.getManifest().version;
  const banner: UpdateBanner | null = IS_GITHUB_CHANNEL
    ? selectUpdateBanner({ diskVersion, runningVersion, update, restartDismissed })
    : null;

  const dismiss = () => {
    if (banner?.kind === 'restart') {
      setRestartDismissed(true);
      return;
    }
    if (!update) return;
    const { version } = update;
    setUpdate(null);
    void dismissUpdate(version);
  };

  const openUrl = (url: string) => {
    void Promise.resolve(chrome.tabs.create({ url })).catch(() => {
      // Nothing useful to tell the user about a failed tab open.
    });
  };

  /** Opens the release zip directly, or the release page when the zip is not listed. */
  const openDownload = () => {
    if (!update) return;
    openUrl(update.downloadUrl ?? update.url);
    setDownloadStarted(true);
  };

  /** GitHub build: opens the one-click update page in a tab. */
  const openUpdater = () => {
    // Written inline so Parcel removes the page name from the store build.
    if (process.env.LAQTA_CHANNEL === 'github') openUrl(chrome.runtime.getURL('update.html'));
  };

  const openReleaseNotes = () => {
    if (update) openUrl(update.url);
  };

  /** Reloads the unpacked extension so Chrome picks up the files that are now on disk. */
  const restart = () => {
    chrome.runtime.reload();
  };

  return {
    update,
    banner,
    downloadStarted,
    dismiss,
    openDownload,
    openUpdater,
    openReleaseNotes,
    restart,
  };
}
