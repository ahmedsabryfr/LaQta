// Generates the repository's CHANGELOG.md (at the monorepo root) from src/data/changelog.json.
//   node scripts/generate-changelog.mjs           write CHANGELOG.md
//   node scripts/generate-changelog.mjs --check   fail if CHANGELOG.md is out of date

import { readFile, writeFile } from 'node:fs/promises';
import { renderChangelog } from './lib/changelog.mjs';

const root = new URL('../', import.meta.url);
const repoRoot = new URL('../../../', import.meta.url);
const entries = JSON.parse(await readFile(new URL('src/data/changelog.json', root), 'utf8'));
const expected = renderChangelog(entries);
const target = new URL('CHANGELOG.md', repoRoot);

if (process.argv.includes('--check')) {
  const actual = await readFile(target, 'utf8').catch(() => '');
  if (actual !== expected) {
    console.error(
      'ERROR: CHANGELOG.md is out of date. Run `pnpm changelog` and commit the result.'
    );
    process.exit(1);
  }
  console.log('CHANGELOG.md is up to date.');
} else {
  await writeFile(target, expected);
  console.log('Wrote CHANGELOG.md.');
}
