import { GITHUB_REPO_URL } from '@/shared/links';

/**
 * Registers a one-time install handler that opens the welcome page
 * when the extension is freshly installed (not on updates).
 */
export const registerInstallWelcomeHandler = (): void => {
  chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
      chrome.tabs.create({
        url: chrome.runtime.getURL('welcome.html'),
      });
    }
  });
};

/**
 * The version to show release notes for after an install event, or null when nothing should
 * open: not an update, or a plain reload that kept the same version.
 */
export const updatedToVersion = (
  details: { reason: string; previousVersion?: string },
  currentVersion: string
): string | null => {
  if (details.reason !== 'update') return null;
  if (!details.previousVersion || details.previousVersion === currentVersion) return null;
  return currentVersion;
};

/** GitHub build only: after the user updates and restarts, show what changed in the new version. */
export const registerUpdateReleaseNotesHandler = (): void => {
  // Written inline so Parcel removes the whole branch, and the URL in it, from the store build.
  if (process.env.LAQTA_CHANNEL === 'github') {
    chrome.runtime.onInstalled.addListener((details) => {
      const version = updatedToVersion(details, chrome.runtime.getManifest().version);
      if (version) void chrome.tabs.create({ url: `${GITHUB_REPO_URL}/releases/tag/v${version}` });
    });
  }
};
