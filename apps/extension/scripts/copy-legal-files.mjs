// Copies the license files into dist/ after a production build so the packaged extension carries
// the Apache-2.0 license, the NOTICE, and the third-party notices (bundled MIT/ISC/OFL code and
// fonts require their notices to ship with the distribution). The files live at the monorepo root.

import { copyFile, mkdir } from 'node:fs/promises';

const repoRoot = new URL('../../../', import.meta.url);
const dist = new URL('../dist/', import.meta.url);
const files = ['LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md'];

await mkdir(dist, { recursive: true });
for (const file of files) {
  await copyFile(new URL(file, repoRoot), new URL(file, dist));
}
console.log(`Copied ${files.join(', ')} into dist/.`);
