// Generates the bundled icon subsets in src/icons/ from the Iconify icon-set
// packages. Only icons listed in src/icons/names.json are included so the
// extension never needs to call the Iconify API at runtime.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { getIcons } from '@iconify/utils';

const require = createRequire(import.meta.url);
const names = JSON.parse(
  await readFile(new URL('../src/icons/names.json', import.meta.url), 'utf8')
);

const collections = {
  'line-md': require('@iconify-json/line-md/icons.json'),
  mdi: require('@iconify-json/mdi/icons.json'),
};

for (const [prefix, collection] of Object.entries(collections)) {
  const iconNames = names
    .filter((name) => name.startsWith(`${prefix}:`))
    .map((name) => name.slice(prefix.length + 1));
  const subset = getIcons(collection, iconNames);

  if (!subset) {
    throw new Error(`Could not build "${prefix}" icon subset`);
  }

  const outputUrl = new URL(`../src/icons/${prefix}.json`, import.meta.url);
  await writeFile(outputUrl, `${JSON.stringify(subset, null, 2)}\n`);
  console.log(`Wrote ${iconNames.length} "${prefix}" icons to src/icons/${prefix}.json`);
}
