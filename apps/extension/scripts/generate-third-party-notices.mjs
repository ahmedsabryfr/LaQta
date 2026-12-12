// Generates THIRD_PARTY_NOTICES.md at the monorepo root: license notices for the production
// dependencies bundled into the extension, the bundled icon subsets, the fonts in public/fonts, and
// the npm fonts the website (apps/website) serves.
//   node scripts/generate-third-party-notices.mjs   write THIRD_PARTY_NOTICES.md
// Requires `pnpm install` first (it reads each package's license file from node_modules).

import { execFileSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';

// The extension package: the dependency tree and the fonts are read from here.
const root = new URL('../', import.meta.url);
// The monorepo root, where THIRD_PARTY_NOTICES.md lives beside LICENSE and NOTICE.
const repoRoot = new URL('../../../', import.meta.url);

// Packages that appear in the production dependency tree but ship no code in the extension.
// @types/* and csstype only provide TypeScript declarations for react and react-reconciler.
const isTypesOnly = (name) => name.startsWith('@types/') || name === 'csstype';

// Icon subsets bundled into src/icons/*.json (see scripts/generate-icons.mjs). The icon-set
// packages ship no license file, so the terms come from each set's info.json metadata.
const ICON_SETS = [
  {
    name: 'Material Line Icons (line-md)',
    source: 'https://github.com/cyberalien/line-md',
    license: 'MIT',
    copyright: 'Copyright (c) Vjacheslav Trushkin',
    text: 'mit',
  },
  {
    name: 'Material Design Icons (mdi)',
    source: 'https://github.com/Templarian/MaterialDesign',
    license: 'Apache-2.0',
    copyright: 'Copyright (c) Pictogrammers',
    text: 'apache',
  },
];

const MIT_TEXT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

const LICENSE_FILE = /^(licen[sc]e|copying)(\.(md|txt))?$/i;

const findLicenseText = async (dir) => {
  const entries = await readdir(dir);
  const file = entries.find((entry) => LICENSE_FILE.test(entry));
  if (!file) return null;
  return (await readFile(`${dir}/${file}`, 'utf8')).replace(/\r\n/g, '\n').trim();
};

const block = (text) => {
  // Indent-free fenced block; use a longer fence if the text itself contains backtick fences.
  const fence = text.includes('```') ? '````' : '```';
  return `${fence}text\n${text}\n${fence}`;
};

const listProductionPackages = () => {
  // --filter keeps the list to this package; without it pnpm lists the whole workspace.
  const output = execFileSync(
    'pnpm',
    ['--filter', 'laqta', 'licenses', 'list', '--prod', '--json'],
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }
  );
  const byLicense = JSON.parse(output);
  const packages = [];
  for (const [license, entries] of Object.entries(byLicense)) {
    for (const entry of entries) {
      if (isTypesOnly(entry.name)) continue;
      entry.versions.forEach((version, index) => {
        packages.push({
          name: entry.name,
          version,
          license,
          homepage: entry.homepage,
          dir:
            entry.paths.find((path) =>
              path.includes(`${entry.name.replace('/', '+')}@${version}`)
            ) ??
            entry.paths[index] ??
            entry.paths[0],
        });
      });
    }
  }
  return packages.sort(
    (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version)
  );
};

const listFonts = async () => {
  const dir = new URL('public/fonts/', root);
  const files = await readdir(dir);
  const licenses = files.filter((file) => /^LICENSE-.+\.txt$/.test(file)).sort();
  const fonts = [];
  for (const licenseFile of licenses) {
    const family = licenseFile.slice('LICENSE-'.length, -'.txt'.length);
    const faces = files.filter(
      (file) => file.startsWith(`${family}-`) && /\.(ttf|woff2)$/.test(file)
    );
    const text = (await readFile(new URL(licenseFile, dir), 'utf8')).replace(/\r\n/g, '\n').trim();
    fonts.push({ family, faces: faces.sort(), text });
  }
  return fonts;
};

const apacheNote =
  'The full text of the Apache License, Version 2.0 is reproduced in the Permanent Marker font section below and in the `LICENSE` file of this project.';

const lines = [
  '# Third-party notices',
  '',
  'LaQta is licensed under the Apache License 2.0 (see `LICENSE`). The extension bundles the third-party software, icons, and fonts listed below, each under its own license. The last section lists the fonts the website (laqta.org) serves.',
  '',
  'This file is generated by `pnpm notices` from the production dependencies. Do not edit it by hand.',
  '',
  '## npm packages',
  '',
];

const packages = listProductionPackages();
const missing = [];
for (const pkg of packages) {
  const text = await findLicenseText(pkg.dir);
  if (!text) missing.push(`${pkg.name}@${pkg.version}`);
  lines.push(`### ${pkg.name} ${pkg.version}`, '', `License: ${pkg.license}`);
  if (pkg.homepage) lines.push(`Homepage: ${pkg.homepage}`);
  lines.push('', text ? block(text) : '(No license file is shipped with this package.)', '');
}

if (missing.length > 0) {
  console.error(`ERROR: no license file found for: ${missing.join(', ')}`);
  process.exit(1);
}

lines.push('## Icons', '');
for (const set of ICON_SETS) {
  lines.push(
    `### ${set.name}`,
    '',
    `License: ${set.license}`,
    `Source: ${set.source}`,
    '',
    set.text === 'mit'
      ? block(`${set.copyright}\n\n${MIT_TEXT}`)
      : `${set.copyright}\n\n${apacheNote}`,
    ''
  );
}

lines.push('## Fonts', '');
for (const font of await listFonts()) {
  lines.push(`### ${font.family}`, '', `Files: ${font.faces.join(', ') || '(none)'}`, '');
  lines.push(block(font.text), '');
}

// The website (apps/website) serves two npm fonts under the SIL OFL 1.1; the site's own code is
// Apache-2.0 like the rest of the repository.
const WEBSITE_FONTS = ['@fontsource/jetbrains-mono', '@fontsource-variable/schibsted-grotesk'];
const websiteRequire = createRequire(new URL('apps/website/package.json', repoRoot));

lines.push('## Website (laqta.org)', '');
for (const name of WEBSITE_FONTS) {
  const pkgPath = websiteRequire.resolve(`${name}/package.json`);
  const pkg = JSON.parse(await readFile(pkgPath, 'utf8'));
  const text = await findLicenseText(dirname(pkgPath));
  if (!text) {
    console.error(`ERROR: no license file found for website font ${name}@${pkg.version}`);
    process.exit(1);
  }
  lines.push(`### ${name} ${pkg.version}`, '', `License: ${pkg.license}`);
  if (pkg.homepage) lines.push(`Homepage: ${pkg.homepage}`);
  lines.push('', block(text), '');
}

await writeFile(new URL('THIRD_PARTY_NOTICES.md', repoRoot), `${lines.join('\n')}\n`);
console.log(
  `Wrote THIRD_PARTY_NOTICES.md (${packages.length} packages, ${ICON_SETS.length} icon sets).`
);
