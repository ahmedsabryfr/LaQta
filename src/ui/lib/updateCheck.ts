// Update check for local (unpacked) builds. Store installs never run this: the check is gated
// on `chrome.management.getSelf()` reporting `installType === 'development'`, which needs no
// extra permission. Every failure is silent because the check is a convenience.

import { GITHUB_LATEST_RELEASE_API_URL } from '@/shared/links';
import { isNewerVersion } from '@/shared/semver';

export const UPDATE_CHECK_STORAGE_KEY = 'laqta-update-check';
export const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const UPDATE_CHECK_TIMEOUT_MS = 5000;

export interface UpdateCheckState {
  lastCheckedAt: number | null;
  latestVersion: string | null;
  latestUrl: string | null;
  /** Direct link to the release zip; null when the release has no matching asset. */
  latestDownloadUrl: string | null;
  /**
   * SHA-256 of the release zip as GitHub reports it ("sha256:<64 hex>"), or null when the API
   * did not include one. Stored for a later in-place updater; it is not shown anywhere.
   */
  latestDigest: string | null;
  dismissedVersion: string | null;
}

export interface AvailableUpdate {
  version: string;
  /** The release page. */
  url: string;
  /** The release zip, or null when it could not be found in the release assets. */
  downloadUrl: string | null;
  /** SHA-256 of the release zip ("sha256:<64 hex>"), or null when GitHub did not report one. */
  digest: string | null;
}

export const EMPTY_UPDATE_CHECK_STATE: UpdateCheckState = {
  lastCheckedAt: null,
  latestVersion: null,
  latestUrl: null,
  latestDownloadUrl: null,
  latestDigest: null,
  dismissedVersion: null,
};

const asString = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

const SHA256_DIGEST = /^sha256:[0-9a-f]{64}$/;

/** A GitHub asset digest in canonical lowercase "sha256:<hex>" form, or null for anything else. */
const asDigest = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const digest = value.trim().toLowerCase();
  return SHA256_DIGEST.test(digest) ? digest : null;
};

export const normalizeUpdateCheckState = (value: unknown): UpdateCheckState => {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  return {
    lastCheckedAt:
      typeof raw.lastCheckedAt === 'number' && Number.isFinite(raw.lastCheckedAt)
        ? raw.lastCheckedAt
        : null,
    latestVersion: asString(raw.latestVersion),
    latestUrl: asString(raw.latestUrl),
    latestDownloadUrl: asString(raw.latestDownloadUrl),
    latestDigest: asDigest(raw.latestDigest),
    dismissedVersion: asString(raw.dismissedVersion),
  };
};

export const isLocalBuild = async (): Promise<boolean> => {
  try {
    const self = await chrome.management.getSelf();
    return self.installType === 'development';
  } catch {
    return false;
  }
};

export const readUpdateCheckState = async (): Promise<UpdateCheckState> => {
  const result = await chrome.storage.local.get(UPDATE_CHECK_STORAGE_KEY);
  return normalizeUpdateCheckState(result[UPDATE_CHECK_STORAGE_KEY]);
};

const writeUpdateCheckState = async (state: UpdateCheckState): Promise<void> => {
  await chrome.storage.local.set({ [UPDATE_CHECK_STORAGE_KEY]: state });
};

const RELEASE_ASSET_NAME = /^laqta-extension-v\d+\.\d+\.\d+\.zip$/;

/** The download link and digest of the versioned extension zip among a release's assets. */
const findReleaseAsset = (
  assets: unknown
): { downloadUrl: string | null; digest: string | null } => {
  if (Array.isArray(assets)) {
    for (const asset of assets) {
      if (typeof asset !== 'object' || asset === null) continue;
      const { name, browser_download_url: downloadUrl, digest } = asset as Record<string, unknown>;
      if (
        typeof name === 'string' &&
        RELEASE_ASSET_NAME.test(name) &&
        typeof downloadUrl === 'string' &&
        downloadUrl.startsWith('https://github.com/')
      ) {
        return { downloadUrl, digest: asDigest(digest) };
      }
    }
  }
  return { downloadUrl: null, digest: null };
};

/** Extracts the version and links from a GitHub release payload, or null for drafts/prereleases/junk. */
export const parseRelease = (payload: unknown): AvailableUpdate | null => {
  if (typeof payload !== 'object' || payload === null) return null;
  const release = payload as Record<string, unknown>;
  if (release.draft === true || release.prerelease === true) return null;

  const tag = asString(release.tag_name);
  const url = asString(release.html_url);
  if (!tag || !url) return null;

  const version = tag.replace(/^v/i, '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) return null;
  if (!url.startsWith('https://github.com/')) return null;

  return { version, url, ...findReleaseAsset(release.assets) };
};

const fetchLatestRelease = async (timeoutMs: number): Promise<AvailableUpdate | null> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(GITHUB_LATEST_RELEASE_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    // 404 (no release yet), rate limits and server errors are all treated as "nothing new".
    if (!response.ok) return null;
    return parseRelease(await response.json());
  } catch {
    // Offline, blocked, timed out or malformed: stay silent. ESLint allows only warn/error.
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/** The update to show, or null when it is not newer than `currentVersion` or was dismissed. */
export const getAvailableUpdate = (
  state: UpdateCheckState,
  currentVersion: string
): AvailableUpdate | null => {
  const { latestVersion, latestUrl, latestDownloadUrl, latestDigest, dismissedVersion } = state;
  if (!latestVersion || !latestUrl) return null;
  if (dismissedVersion === latestVersion) return null;
  return isNewerVersion(latestVersion, currentVersion)
    ? {
        version: latestVersion,
        url: latestUrl,
        downloadUrl: latestDownloadUrl,
        digest: latestDigest,
      }
    : null;
};

export interface RunUpdateCheckOptions {
  enabled: boolean;
  now?: number;
  timeoutMs?: number;
}

/**
 * Returns the update to announce, or null. Makes at most one request per 24h, only for local
 * builds, and only when `enabled`. It never throws.
 */
export const runUpdateCheck = async ({
  enabled,
  now = Date.now(),
  timeoutMs = UPDATE_CHECK_TIMEOUT_MS,
}: RunUpdateCheckOptions): Promise<AvailableUpdate | null> => {
  try {
    if (!enabled || !(await isLocalBuild())) return null;

    const currentVersion = chrome.runtime.getManifest().version;
    let state = await readUpdateCheckState();

    const isFresh =
      state.lastCheckedAt !== null && now - state.lastCheckedAt < UPDATE_CHECK_INTERVAL_MS;
    // A clock that moved backwards must not block checks forever.
    const clockSkewed = state.lastCheckedAt !== null && state.lastCheckedAt > now;

    if (!isFresh || clockSkewed) {
      const latest = await fetchLatestRelease(timeoutMs);
      // Record the attempt even on failure so a missing repo or an outage is retried daily, not on every open.
      state = {
        ...state,
        lastCheckedAt: now,
        ...(latest
          ? {
              latestVersion: latest.version,
              latestUrl: latest.url,
              latestDownloadUrl: latest.downloadUrl,
              latestDigest: latest.digest,
            }
          : {}),
      };
      await writeUpdateCheckState(state);
    }

    return getAvailableUpdate(state, currentVersion);
  } catch {
    return null;
  }
};

export const dismissUpdate = async (version: string): Promise<void> => {
  try {
    const state = await readUpdateCheckState();
    await writeUpdateCheckState({ ...state, dismissedVersion: version });
  } catch {
    // Dismissal is best effort; the banner simply returns next time.
  }
};
