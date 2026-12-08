import { GITHUB_REPO_URL, NEW_ISSUE_URL, PRIVACY_POLICY_URL } from '@/shared/links';

/** Plain links only: the welcome page never fetches anything from GitHub. */
export const PROJECT_LINKS = {
  repo: GITHUB_REPO_URL,
  contributing: `${GITHUB_REPO_URL}/blob/main/CONTRIBUTING.md`,
  newIssue: NEW_ISSUE_URL,
  security: `${GITHUB_REPO_URL}/blob/main/SECURITY.md`,
  privacy: PRIVACY_POLICY_URL,
  license: `${GITHUB_REPO_URL}/blob/main/LICENSE`,
} as const;

const extensionUrl = (path: string): string => {
  try {
    return chrome.runtime.getURL(path);
  } catch {
    return path;
  }
};

export const resolveLogoUrl = (): string => {
  try {
    const iconPath = chrome.runtime.getManifest().icons?.['128'];
    if (iconPath) return chrome.runtime.getURL(iconPath);
  } catch {
    // Outside the extension runtime; use the relative path.
  }
  return 'icon128.png';
};

export const resolveEditorUrl = (): string => {
  try {
    return chrome.runtime.getURL(chrome.runtime.getManifest().options_ui?.page ?? 'editor.html');
  } catch {
    return 'editor.html';
  }
};

export const resolveReleaseNotesUrl = (): string => extensionUrl('release-notes.html');

export const resolveVersion = (): string | null => {
  try {
    return chrome.runtime.getManifest().version;
  } catch {
    return null;
  }
};
