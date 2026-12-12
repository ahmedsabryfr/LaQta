// Writes dist/laqta-files.json: every file the GitHub build ships, so the one-click updater can
// delete files a new version no longer ships, and only those. Run last by `pnpm build:github`,
// after every other file is in dist/. The store build never runs this.

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { buildFileList, FILE_LIST_NAME } from './lib/githubChannel.mjs';

const distUrl = new URL('../dist/', import.meta.url);
const distDir = fileURLToPath(distUrl);

const walk = async (dir, prefix = '') => {
  const paths = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory())
      paths.push(...(await walk(`${dir}${entry.name}/`, `${prefix}${entry.name}/`)));
    else paths.push(`${prefix}${entry.name}`);
  }
  return paths;
};

const manifest = JSON.parse(await readFile(new URL('manifest.json', distUrl), 'utf8'));
const list = buildFileList(manifest.version, await walk(distDir));
await writeFile(new URL(FILE_LIST_NAME, distUrl), `${JSON.stringify(list, null, 2)}\n`);
console.log(`Wrote dist/${FILE_LIST_NAME} (${list.files.length} files).`);
