import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createPublicKey } from 'node:crypto';
import test from 'node:test';
import {
  GITHUB_CHANNEL_EXTENSION_ID,
  extensionIdFromKey,
  readGithubChannelKey,
} from '../scripts/lib/githubChannel.mjs';

const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));

test('shipping manifest is valid and matches package version', async () => {
  const [manifest, packageJson] = await Promise.all([
    readJson(new URL('../public/manifest.json', import.meta.url)),
    readJson(new URL('../package.json', import.meta.url)),
  ]);

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, packageJson.version);
  assert.equal(manifest.background?.type, 'module');
  assert.equal(manifest.background?.service_worker, '../src/background/index.ts');
  assert.ok(!('host_permissions' in manifest), 'Broad host permissions must not be added silently');
  assert.deepEqual([...manifest.permissions].sort(), [
    'activeTab',
    'clipboardWrite',
    'debugger',
    'downloads',
    'scripting',
    'storage',
  ]);
});

test('extension pages declare a strict content security policy', async () => {
  const manifest = await readJson(new URL('../public/manifest.json', import.meta.url));
  assert.equal(
    manifest.content_security_policy?.extension_pages,
    "script-src 'self'; object-src 'self'"
  );
});

test('extension does not declare remotely hosted scripts', async () => {
  const manifest = await readJson(new URL('../public/manifest.json', import.meta.url));
  const serialized = JSON.stringify(manifest);
  assert.doesNotMatch(serialized, /https?:\/\//);
});

test('store manifest has no key, so the store build never carries one', async () => {
  const manifest = await readJson(new URL('../public/manifest.json', import.meta.url));
  assert.ok(!('key' in manifest), 'public/manifest.json must not have a "key"');
});

test('build scripts pick the channel: store by default, github for build:github', async () => {
  const { scripts } = await readJson(new URL('../package.json', import.meta.url));
  assert.match(scripts.build, /LAQTA_CHANNEL=store/);
  assert.doesNotMatch(scripts.build, /apply-github-channel/);
  assert.match(scripts['build:github'], /LAQTA_CHANNEL=github/);
  assert.match(scripts['build:github'], /apply-github-channel\.mjs/);
  assert.match(scripts['build:github'], /write-file-list\.mjs/);
  assert.match(scripts['build:github'], /public\/update\.html/);
  assert.doesNotMatch(scripts.build, /update\.html|write-file-list/);
});

test('GitHub channel key is a 2048-bit RSA public key that gives the recorded extension ID', async () => {
  const key = await readGithubChannelKey();
  assert.match(key, /^[A-Za-z0-9+/]+={0,2}$/);
  const publicKey = createPublicKey({
    key: Buffer.from(key, 'base64'),
    format: 'der',
    type: 'spki',
  });
  assert.equal(publicKey.asymmetricKeyType, 'rsa');
  assert.equal(publicKey.asymmetricKeyDetails.modulusLength, 2048);
  assert.equal(extensionIdFromKey(key), GITHUB_CHANNEL_EXTENSION_ID);
  assert.match(GITHUB_CHANNEL_EXTENSION_ID, /^[a-p]{32}$/);
});

test('GitHub channel key file holds only a public key', async () => {
  const text = await readFile(
    new URL('../scripts/github-channel-key.pub.txt', import.meta.url),
    'utf8'
  );
  assert.doesNotMatch(text, /PRIVATE|BEGIN/);
});

test('capture commands use valid, collision-free suggested keys', async () => {
  const { commands } = await readJson(new URL('../public/manifest.json', import.meta.url));
  const names = [
    'region-screenshot',
    'viewport-screenshot',
    'element-screenshot',
    'fullpage-screenshot',
  ];
  assert.deepEqual(Object.keys(commands), names);
  // Chrome allows at most four suggested keys per extension.
  assert.ok(Object.keys(commands).length <= 4);

  const seen = new Set();
  for (const name of names) {
    const { suggested_key: keys, description } = commands[name];
    assert.ok(description, `${name} needs a description`);
    assert.deepEqual(Object.keys(keys).sort(), ['default', 'mac']);

    // Default (Windows, Linux, ChromeOS): Chrome rejects Ctrl+Alt, Command and Option here.
    assert.match(keys.default, /^Alt\+[A-Z]$/, `${name} default key`);
    // macOS: Chrome rejects Alt with Ctrl or Command, so use Control+Command.
    assert.match(keys.mac, /^MacCtrl\+Command\+[A-Z]$/, `${name} mac key`);
    assert.equal(keys.mac.slice(-1), keys.default.slice(-1), `${name} keeps one letter on both`);

    assert.ok(!seen.has(keys.default), `${name} reuses ${keys.default}`);
    seen.add(keys.default);

    // Keys the browser or OS already owns: Alt+D/E/F in Chrome, Control+Command+Q/F/D on macOS.
    assert.doesNotMatch(keys.default, /\+[DEF]$/);
    assert.doesNotMatch(keys.mac, /\+[QFD]$/);
  }
});
