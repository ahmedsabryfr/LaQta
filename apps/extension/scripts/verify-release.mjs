import { readdir, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { renderChangelog } from './lib/changelog.mjs';
import { checkChannelDist } from './lib/channelChecks.mjs';
import {
  FILE_LIST_NAME,
  GITHUB_CHANNEL_EXTENSION_ID,
  GITHUB_ONLY_MARKERS,
  extensionIdFromKey,
  readGithubChannelKey,
} from './lib/githubChannel.mjs';

const root = new URL('../', import.meta.url);
// CHANGELOG.md lives at the monorepo root.
const repoRoot = new URL('../../../', import.meta.url);

const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8'));

const extensionPackage = await readJson('package.json');
const extensionManifest = await readJson('public/manifest.json');
const changelog = await readJson('src/data/changelog.json');
const errors = [];

for (const rootFile of ['LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md', 'PRIVACY.md']) {
  const exists = await stat(new URL(rootFile, repoRoot)).then(
    (info) => info.isFile(),
    () => false
  );
  if (!exists) {
    errors.push(`${rootFile} is missing at the repository root; the release must ship it.`);
  }
}

if (extensionPackage.version !== extensionManifest.version) {
  errors.push(
    `Extension version mismatch: package.json is ${extensionPackage.version}, public/manifest.json is ${extensionManifest.version}.`
  );
}

if (changelog[0]?.version !== extensionManifest.version) {
  errors.push(
    `Changelog mismatch: extension is ${extensionManifest.version}, latest entry in src/data/changelog.json is ${changelog[0]?.version}.`
  );
}

const generatedChangelog = await readFile(new URL('CHANGELOG.md', repoRoot), 'utf8').catch(
  () => null
);
if (generatedChangelog !== renderChangelog(changelog)) {
  errors.push('CHANGELOG.md is out of date with src/data/changelog.json; run `pnpm changelog`.');
}

const tag =
  process.env.GITHUB_REF_TYPE === 'tag'
    ? process.env.GITHUB_REF_NAME
    : process.argv.slice(2).find((arg) => !arg.startsWith('--'));

if (tag) {
  const expectedTag = `v${extensionManifest.version}`;
  if (tag !== expectedTag) {
    errors.push(`Release tag must be ${expectedTag}; received ${tag}.`);
  }
}

// --- Optional post-build checks (pnpm release:verify --dist) -------------------------------------

const checkDist = process.argv.includes('--dist');

// `--channel=store|github` says which build dist/ must be. Without it the channel is read from
// dist/manifest.json: a `key` means the GitHub build, no `key` means the store build.
const channelArg = process.argv.find((arg) => arg.startsWith('--channel='))?.slice(10);
if (channelArg !== undefined && channelArg !== 'store' && channelArg !== 'github') {
  errors.push(`Unknown channel "${channelArg}"; use --channel=store or --channel=github.`);
}

// Every URL in the shipped bundle must start with one of these prefixes. Most entries are
// text inside third-party libraries (error messages, comments, XML namespaces) that is never
// fetched at runtime. The store build has no host permissions; the GitHub build has only the updater's download hosts.
const ALLOWED_URL_PREFIXES = [
  'https://chromewebstore.google.com/', // "Rate LaQta" link to the Chrome Web Store listing
  'https://github.com/ahmedsabryfr/LaQta', // project repository (GITHUB_REPO_SLUG in src/shared/links.ts)
  'https://api.github.com/repos/ahmedsabryfr/LaQta/releases/latest', // local-build update check (exact endpoint)
  'http://www.w3.org/', // SVG / MathML / XLink / XML namespaces (not network requests)
  'https://react.dev/errors/', // React production error decoder (message text only)
  'https://konvajs.org/', // Konva error message text
  'https://konvajs.github.io/', // react-konva error message text
  'https://github.com/konvajs/', // react-konva error message text
  'https://tailwindcss.com', // Tailwind license banner in CSS
];

// URLs allowed only when they appear exactly, with nothing after them. The update check
// validates release links with startsWith('https://github.com/'); that literal is a string
// comparison, not a request, and must not widen the prefix list above to all of github.com.
const ALLOWED_EXACT_URLS = new Set(['https://github.com/']);

// src/shared/links.ts builds repo URLs from one slug, so the minified bundle holds template
// literals such as `https://github.com/${slug}`. These stems may be followed by `${...}`; the
// resolved URLs are covered by the prefixes above and by the links unit test.
const ALLOWED_TEMPLATE_STEMS = ['https://github.com/', 'https://api.github.com/repos/'];

// Manifest keys that widen what the extension can reach; they must match the source manifest.
// `host_permissions` is checked per channel by checkChannelDist (the GitHub build adds the
// updater's download hosts, the store build has none).
const SENSITIVE_MANIFEST_KEYS = [
  'optional_host_permissions',
  'optional_permissions',
  'web_accessible_resources',
  'externally_connectable',
];

const walk = async (dir) => {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = `${dir}${entry.name}`;
    if (entry.isDirectory()) files.push(...(await walk(`${full}/`)));
    else files.push(full);
  }
  return files;
};

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

if (checkDist) {
  const distUrl = new URL('dist/', root);
  const distDir = fileURLToPath(distUrl);
  const distExists = await stat(distDir).then(
    (info) => info.isDirectory(),
    () => false
  );

  if (!distExists) {
    errors.push(
      'dist/ does not exist; run `pnpm build` or `pnpm build:github` before `pnpm release:verify --dist`.'
    );
  } else {
    const files = await walk(distDir);

    for (const legalFile of ['LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md']) {
      if (!files.includes(`${distDir}${legalFile}`)) {
        errors.push(`${legalFile} is missing from dist/; the build must ship the license notices.`);
      }
    }

    const maps = files.filter((file) => file.endsWith('.map'));
    for (const map of maps) errors.push(`Source map shipped in dist: ${map.slice(distDir.length)}`);

    const distManifest = await readJson('dist/manifest.json');
    const expectedPermissions = [...(extensionManifest.permissions ?? [])].sort();
    const actualPermissions = [...(distManifest.permissions ?? [])].sort();
    if (!sameJson(expectedPermissions, actualPermissions)) {
      errors.push(
        `dist/manifest.json permissions [${actualPermissions.join(', ')}] differ from public/manifest.json [${expectedPermissions.join(', ')}].`
      );
    }
    for (const key of SENSITIVE_MANIFEST_KEYS) {
      if (!sameJson(extensionManifest[key], distManifest[key])) {
        errors.push(`dist/manifest.json "${key}" differs from public/manifest.json.`);
      }
    }
    if (distManifest.version !== extensionManifest.version) {
      errors.push(
        `dist/manifest.json version ${distManifest.version} differs from public/manifest.json ${extensionManifest.version}.`
      );
    }

    const channel = channelArg ?? ('key' in distManifest ? 'github' : 'store');
    const distFiles = files.map((file) => file.slice(distDir.length));
    const fileListText = await readFile(new URL(FILE_LIST_NAME, distUrl), 'utf8').catch(() => null);
    errors.push(...checkChannelDist({ channel, distManifest, distFiles, fileListText }));
    const manifestKey = distManifest.key;
    if (channel === 'github') {
      const committedKey = await readGithubChannelKey();
      if (typeof manifestKey !== 'string' || manifestKey.length === 0) {
        errors.push('GitHub build: dist/manifest.json has no "key"; run `pnpm build:github`.');
      } else if (manifestKey !== committedKey) {
        errors.push(
          'GitHub build: dist/manifest.json "key" differs from scripts/github-channel-key.pub.txt.'
        );
      } else if (extensionIdFromKey(manifestKey) !== GITHUB_CHANNEL_EXTENSION_ID) {
        errors.push(
          `GitHub build: the key gives extension ID ${extensionIdFromKey(manifestKey)}, expected ${GITHUB_CHANNEL_EXTENSION_ID}.`
        );
      }
    } else if (manifestKey !== undefined) {
      errors.push(
        'Store build: dist/manifest.json must not have a "key"; the store assigns the ID.'
      );
    }

    const urlPattern = /https?:\/\/[^\s"'`\\<>)]+/g;
    const textFiles = files.filter((file) => /\.(js|html|css)$/.test(file));
    if (channel === 'github') {
      const bundled = (await Promise.all(textFiles.map((file) => readFile(file, 'utf8')))).join(
        '\n'
      );
      for (const marker of GITHUB_ONLY_MARKERS) {
        if (!bundled.includes(marker)) {
          errors.push(
            `GitHub build: expected text "${marker}" is missing; was LAQTA_CHANNEL=github set?`
          );
        }
      }
    }
    for (const file of textFiles) {
      const text = await readFile(file, 'utf8');
      if (channel === 'store') {
        for (const marker of GITHUB_ONLY_MARKERS) {
          if (text.includes(marker)) {
            errors.push(
              `Store build: GitHub-only text "${marker}" found in dist/${file.slice(distDir.length)}.`
            );
          }
        }
      }
      const unexpected = new Set();
      for (const [url] of text.matchAll(urlPattern)) {
        if (ALLOWED_EXACT_URLS.has(url)) continue;
        const templateAt = url.indexOf('${');
        if (templateAt > 0 && ALLOWED_TEMPLATE_STEMS.includes(url.slice(0, templateAt))) continue;
        if (!ALLOWED_URL_PREFIXES.some((prefix) => url.startsWith(prefix))) unexpected.add(url);
      }
      for (const url of unexpected) {
        errors.push(`Unexpected URL in dist/${file.slice(distDir.length)}: ${url}`);
      }
    }
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(`ERROR: ${error}`);
  process.exit(1);
}

console.log(`Release metadata is consistent for v${extensionManifest.version}.`);
if (checkDist) console.log('Built extension in dist/ passed the release checks.');
