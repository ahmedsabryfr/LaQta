import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

// Extension ID that Chrome derives from the GitHub channel's public key:
// the first 32 hex characters of sha256(DER public key), with 0-f mapped to a-p.
// See docs/RELEASING.md, "Two build channels".
export const GITHUB_CHANNEL_EXTENSION_ID = 'happgdpkknhnidcflefloglfiihmkjpc';

// Strings that exist only in the GitHub build. The store build must contain none of them.
// Each one is real text in a GitHub-only source file (tests/manifest.test.mjs checks that).
export const GITHUB_ONLY_MARKERS = [
  'Restart to finish updating',
  'Unzip it over your LaQta folder',
  'releases/tag/v',
  // The one-click updater (src/pages/update and its entry points).
  'One-click updates are on',
  'Turn on one-click updates',
  'laqta-folder-check',
  'laqta-files.json',
  'showDirectoryPicker',
  'update.html',
];

// Host permissions of the GitHub build, and only of the GitHub build. The updater downloads the
// release zip from github.com, which redirects to GitHub's release asset host. That host sends no
// CORS headers, so the fetch needs host access. GitHub moved asset downloads from
// objects.githubusercontent.com to release-assets.githubusercontent.com in late 2025; both are
// listed so the updater keeps working if either is used. The store build declares none.
export const GITHUB_HOST_PERMISSIONS = [
  'https://github.com/*',
  'https://release-assets.githubusercontent.com/*',
  'https://objects.githubusercontent.com/*',
];

// Files the GitHub build ships beyond what the store build ships.
export const GITHUB_ONLY_FILES = ['update.html', 'laqta-files.json'];
export const FILE_LIST_NAME = 'laqta-files.json';

/** The GitHub channel manifest: the source manifest plus the fixed key and the host permissions. */
export const applyGithubChannel = (manifest, key) => ({
  ...manifest,
  key,
  host_permissions: [...GITHUB_HOST_PERMISSIONS],
});

/** The body of laqta-files.json: every file the build ships, except the list itself. */
export const buildFileList = (version, paths) => ({
  version,
  files: paths.filter((path) => path !== FILE_LIST_NAME).sort(),
});

export const readGithubChannelKey = async () =>
  (await readFile(new URL('../github-channel-key.pub.txt', import.meta.url), 'utf8')).trim();

export const extensionIdFromKey = (base64Der) => {
  const hex = createHash('sha256')
    .update(Buffer.from(base64Der, 'base64'))
    .digest('hex')
    .slice(0, 32);
  return [...hex].map((char) => String.fromCharCode(97 + Number.parseInt(char, 16))).join('');
};
