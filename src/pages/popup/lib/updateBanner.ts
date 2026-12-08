// Which update banner the GitHub build shows. Pure, so the choice can be tested without a DOM.

import type { AvailableUpdate } from '@/ui/lib/updateCheck';
import { isNewerVersion } from '@/shared/semver';

export type UpdateBanner =
  { kind: 'restart'; version: string } | { kind: 'available'; update: AvailableUpdate };

const VERSION = /^\d+\.\d+\.\d+$/;

/** The version in a manifest.json payload, or null when it is missing or not X.Y.Z. */
export const parseManifestVersion = (manifest: unknown): string | null => {
  if (typeof manifest !== 'object' || manifest === null) return null;
  const { version } = manifest as Record<string, unknown>;
  return typeof version === 'string' && VERSION.test(version) ? version : null;
};

/**
 * Reads the version of the manifest.json that is on disk right now. `chrome.runtime.getManifest()`
 * is the version the browser loaded; this is what a manual unzip over the folder leaves behind.
 * Returns null on any failure.
 */
export const readDiskVersion = async (): Promise<string | null> => {
  try {
    const response = await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' });
    if (!response.ok) return null;
    return parseManifestVersion(await response.json());
  } catch {
    return null;
  }
};

/** True when the files on disk are newer than the running extension: only a restart is left. */
export const isRestartPending = (diskVersion: string | null, runningVersion: string): boolean =>
  diskVersion !== null && isNewerVersion(diskVersion, runningVersion);

interface SelectUpdateBannerInput {
  diskVersion: string | null;
  runningVersion: string;
  /** The newer release found by the daily check, if any. */
  update: AvailableUpdate | null;
  /** The user closed the restart prompt in this popup session. */
  restartDismissed: boolean;
}

/** Restart wins over Download: once the files are replaced, downloading again does nothing. */
export const selectUpdateBanner = ({
  diskVersion,
  runningVersion,
  update,
  restartDismissed,
}: SelectUpdateBannerInput): UpdateBanner | null => {
  if (diskVersion !== null && isRestartPending(diskVersion, runningVersion)) {
    return restartDismissed ? null : { kind: 'restart', version: diskVersion };
  }
  return update ? { kind: 'available', update } : null;
};
