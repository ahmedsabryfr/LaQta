// Adds the GitHub channel's public key to dist/manifest.json so the unpacked extension gets the
// same ID on every machine and in every folder, and the host permissions the one-click updater
// needs to download the release zip (see GITHUB_HOST_PERMISSIONS). Run by `pnpm build:github` after the Parcel build.
// The store build never runs this: the Chrome Web Store assigns its own ID and rejects a `key`.

import { readFile, writeFile } from 'node:fs/promises';
import {
  GITHUB_CHANNEL_EXTENSION_ID,
  applyGithubChannel,
  extensionIdFromKey,
  readGithubChannelKey,
} from './lib/githubChannel.mjs';

const manifestUrl = new URL('../dist/manifest.json', import.meta.url);
const key = await readGithubChannelKey();

const id = extensionIdFromKey(key);
if (id !== GITHUB_CHANNEL_EXTENSION_ID) {
  console.error(`The committed key gives ID ${id}, expected ${GITHUB_CHANNEL_EXTENSION_ID}.`);
  process.exit(1);
}

const manifest = JSON.parse(await readFile(manifestUrl, 'utf8'));
await writeFile(manifestUrl, `${JSON.stringify(applyGithubChannel(manifest, key), null, 2)}\n`);
console.log(
  `Added the GitHub channel key and host permissions to dist/manifest.json (extension ID ${id}).`
);
