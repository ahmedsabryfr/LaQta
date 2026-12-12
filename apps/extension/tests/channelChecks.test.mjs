import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { checkChannelDist, expectedHostPermissions } from '../scripts/lib/channelChecks.mjs';
import {
  GITHUB_HOST_PERMISSIONS,
  GITHUB_ONLY_FILES,
  GITHUB_ONLY_MARKERS,
  applyGithubChannel,
  buildFileList,
} from '../scripts/lib/githubChannel.mjs';

const sourceManifest = JSON.parse(
  await readFile(new URL('../public/manifest.json', import.meta.url), 'utf8')
);

const baseFiles = ['manifest.json', 'popup.html', 'popup.abc.js'];
const githubFiles = [...baseFiles, 'update.html', 'laqta-files.json'];
const githubManifest = applyGithubChannel(sourceManifest, 'KEY');
const fileList = (files = githubFiles) =>
  JSON.stringify(buildFileList(sourceManifest.version, files));

test('the GitHub channel adds exactly the updater host permissions and the key', () => {
  assert.deepEqual(githubManifest.host_permissions, GITHUB_HOST_PERMISSIONS);
  assert.equal(githubManifest.key, 'KEY');
  assert.deepEqual(githubManifest.permissions, sourceManifest.permissions);
  assert.ok(!('host_permissions' in sourceManifest), 'the source manifest has no host permissions');
  assert.ok(!('optional_host_permissions' in githubManifest));
  for (const host of GITHUB_HOST_PERMISSIONS) assert.match(host, /^https:\/\/[a-z.-]+\/\*$/);
});

test('the GitHub host permissions are github.com and its release asset hosts only', () => {
  assert.deepEqual(
    [...GITHUB_HOST_PERMISSIONS].sort(),
    [
      'https://github.com/*',
      'https://objects.githubusercontent.com/*',
      'https://release-assets.githubusercontent.com/*',
    ].sort()
  );
  assert.deepEqual(expectedHostPermissions('store'), []);
});

test('buildFileList is sorted and leaves out the list itself', () => {
  const list = buildFileList('1.2.3', ['b.js', 'laqta-files.json', 'a.js', 'sub/c.js']);
  assert.deepEqual(list, { version: '1.2.3', files: ['a.js', 'b.js', 'sub/c.js'] });
});

test('a correct GitHub build passes', () => {
  assert.deepEqual(
    checkChannelDist({
      channel: 'github',
      distManifest: githubManifest,
      distFiles: githubFiles,
      fileListText: fileList(),
    }),
    []
  );
});

test('a correct store build passes', () => {
  assert.deepEqual(
    checkChannelDist({
      channel: 'store',
      distManifest: sourceManifest,
      distFiles: baseFiles,
      fileListText: null,
    }),
    []
  );
});

test('the GitHub build fails with wrong, extra or missing host permissions', () => {
  for (const host_permissions of [
    undefined,
    ['https://github.com/*'],
    [...GITHUB_HOST_PERMISSIONS, 'https://example.com/*'],
    ['<all_urls>'],
  ]) {
    const errors = checkChannelDist({
      channel: 'github',
      distManifest: { ...githubManifest, host_permissions },
      distFiles: githubFiles,
      fileListText: fileList(),
    });
    assert.ok(
      errors.some((e) => /host_permissions must be exactly/.test(e)),
      String(host_permissions)
    );
  }
});

test('the store build fails with any host permission or the updater files', () => {
  const withHosts = checkChannelDist({
    channel: 'store',
    distManifest: githubManifest,
    distFiles: baseFiles,
    fileListText: null,
  });
  assert.ok(withHosts.some((e) => /host_permissions must be exactly \[\]/.test(e)));
  const withOptional = checkChannelDist({
    channel: 'store',
    distManifest: { ...sourceManifest, optional_host_permissions: ['https://github.com/*'] },
    distFiles: baseFiles,
    fileListText: null,
  });
  assert.ok(withOptional.some((e) => /optional_host_permissions/.test(e)));
  for (const file of GITHUB_ONLY_FILES) {
    const errors = checkChannelDist({
      channel: 'store',
      distManifest: sourceManifest,
      distFiles: [...baseFiles, file],
      fileListText: null,
    });
    assert.ok(
      errors.some((e) => e.includes(`dist/${file} must not exist`)),
      file
    );
  }
});

test('the GitHub build needs update.html and a file list that matches dist exactly', () => {
  const noUpdate = checkChannelDist({
    channel: 'github',
    distManifest: githubManifest,
    distFiles: githubFiles.filter((f) => f !== 'update.html'),
    fileListText: fileList(),
  });
  assert.ok(noUpdate.some((e) => /update\.html is missing/.test(e)));

  const noList = checkChannelDist({
    channel: 'github',
    distManifest: githubManifest,
    distFiles: githubFiles.filter((f) => f !== 'laqta-files.json'),
    fileListText: null,
  });
  assert.ok(noList.some((e) => /laqta-files\.json is missing/.test(e)));

  const missingEntry = checkChannelDist({
    channel: 'github',
    distManifest: githubManifest,
    distFiles: [...githubFiles, 'extra.js'],
    fileListText: fileList(),
  });
  assert.ok(missingEntry.some((e) => /does not list: extra\.js/.test(e)));

  const phantom = checkChannelDist({
    channel: 'github',
    distManifest: githubManifest,
    distFiles: githubFiles,
    fileListText: fileList([...githubFiles, 'ghost.js']),
  });
  assert.ok(phantom.some((e) => /ghost\.js/.test(e)));

  const wrongVersion = checkChannelDist({
    channel: 'github',
    distManifest: { ...githubManifest, version: '0.0.1' },
    distFiles: githubFiles,
    fileListText: fileList(),
  });
  assert.ok(wrongVersion.some((e) => /version/.test(e)));

  const broken = checkChannelDist({
    channel: 'github',
    distManifest: githubManifest,
    distFiles: githubFiles,
    fileListText: '{nope',
  });
  assert.ok(broken.some((e) => /not valid JSON/.test(e)));
});

test('every updater marker is real text in a GitHub-only source file', async () => {
  const sources = await Promise.all(
    [
      'src/pages/popup/components/GithubUpdateCard.tsx',
      'src/background/onboarding.ts',
      'src/pages/update/UpdateApp.tsx',
      'src/pages/update/lib/installFolder.ts',
      'src/pages/update/lib/applyUpdate.ts',
      'src/pages/welcome/components/OneClickUpdatesCard.tsx',
      'src/ui/lib/installFolderStore.ts',
      'src/pages/popup/components/settings/UpdateFolderRow.tsx',
    ].map((path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8'))
  );
  const all = sources.join('\n');
  for (const marker of GITHUB_ONLY_MARKERS) {
    assert.ok(all.includes(marker), `marker "${marker}" is not in the GitHub-only sources`);
  }
});
