import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';

// Both files are JSON with `//` line comments only.
const readTsconfig = async (url) =>
  JSON.parse((await readFile(url, 'utf8')).replace(/^\s*\/\/.*$/gm, ''));

test('the monorepo root tsconfig.json gives Parcel the extension compiler options', async () => {
  // Parcel reads compiler options only from the tsconfig.json at its project root, which is the
  // monorepo root (see the comment in that file). `target` decides whether class fields are kept
  // (useDefineForClassFields) and `jsx` the JSX runtime, so they must match the extension's.
  const [root, extension] = await Promise.all([
    readTsconfig(new URL('../../../tsconfig.json', import.meta.url)),
    readTsconfig(new URL('../tsconfig.json', import.meta.url)),
  ]);
  for (const option of ['target', 'jsx', 'useDefineForClassFields', 'jsxImportSource']) {
    assert.equal(
      root.compilerOptions[option],
      extension.compilerOptions[option],
      `tsconfig.json "${option}" differs between the repo root and apps/extension`
    );
  }
  assert.deepEqual(root.files, [], 'the root tsconfig.json must not type-check any files');
});

test('there is no Babel config, so Parcel keeps its own transformers', async () => {
  // A Babel config in apps/extension is ignored (Parcel's project root is the repo root), and one at
  // the repo root would silently switch Parcel's JS pipeline onto Babel. Console calls are blocked
  // by lint instead (next test).
  const names = [
    '.babelrc',
    '.babelrc.json',
    '.babelrc.js',
    '.babelrc.cjs',
    '.babelrc.mjs',
    ...['json', 'js', 'cjs', 'mjs'].map((ext) => `babel.config.${ext}`),
  ];
  const dirs = [new URL('../', import.meta.url), new URL('../../../', import.meta.url)];
  const found = [];
  for (const dir of dirs) {
    for (const name of names) {
      const url = new URL(name, dir);
      if (
        await access(url).then(
          () => true,
          () => false
        )
      )
        found.push(url.pathname);
    }
  }
  assert.deepEqual(found, [], 'remove the Babel config; see the comment in the root tsconfig.json');
});

test('ESLint keeps blocking console.log in src, allowing only warn and error', async () => {
  const { default: config } = await import('../eslint.config.mjs');
  const entries = config.filter(
    (c) => c.rules?.['no-console'] && c.files?.some((f) => f.startsWith('src/'))
  );
  assert.equal(entries.length, 1, 'expected one src/** config entry setting no-console');
  const [severity, options] = entries[0].rules['no-console'];
  assert.ok(severity === 'error' || severity === 2, 'no-console must be an error');
  assert.deepEqual([...options.allow].sort(), ['error', 'warn']);
});
