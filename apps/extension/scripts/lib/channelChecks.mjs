// Pure checks on a built dist/ folder for each channel, used by scripts/verify-release.mjs and
// tested in tests/channelChecks.test.mjs.

import { FILE_LIST_NAME, GITHUB_HOST_PERMISSIONS, GITHUB_ONLY_FILES } from './githubChannel.mjs';

const sameSet = (a, b) => a.length === b.length && a.every((item) => b.includes(item));

/**
 * Host permissions the built manifest must have. The GitHub build has exactly
 * GITHUB_HOST_PERMISSIONS; the store build has none.
 */
export const expectedHostPermissions = (channel) =>
  channel === 'github' ? [...GITHUB_HOST_PERMISSIONS] : [];

/**
 * @param {{ channel: 'store' | 'github', distManifest: object, distFiles: string[], fileListText: string | null }} input
 *   `distFiles` are paths relative to dist/, with forward slashes.
 * @returns {string[]} error messages; empty when the build is right.
 */
export const checkChannelDist = ({ channel, distManifest, distFiles, fileListText }) => {
  const errors = [];
  const label = channel === 'github' ? 'GitHub build' : 'Store build';

  const hostPermissions = distManifest.host_permissions ?? [];
  const expected = expectedHostPermissions(channel);
  if (!Array.isArray(hostPermissions) || !sameSet(hostPermissions, expected)) {
    errors.push(
      `${label}: dist/manifest.json host_permissions must be exactly [${expected.join(', ')}]; found [${[].concat(hostPermissions).join(', ')}].`
    );
  }
  if (channel === 'store' && 'optional_host_permissions' in distManifest) {
    errors.push('Store build: dist/manifest.json must not have optional_host_permissions.');
  }

  if (channel === 'store') {
    for (const file of GITHUB_ONLY_FILES) {
      if (distFiles.includes(file)) {
        errors.push(`Store build: dist/${file} must not exist; it belongs to the GitHub build.`);
      }
    }
    return errors;
  }

  for (const file of GITHUB_ONLY_FILES) {
    if (!distFiles.includes(file)) errors.push(`GitHub build: dist/${file} is missing.`);
  }
  if (distFiles.includes('.laqta-folder-check')) {
    errors.push('GitHub build: dist/.laqta-folder-check is a leftover of the folder check.');
  }

  if (fileListText !== null) {
    let list;
    try {
      list = JSON.parse(fileListText);
    } catch {
      errors.push(`GitHub build: dist/${FILE_LIST_NAME} is not valid JSON.`);
      return errors;
    }
    const listed = Array.isArray(list?.files) ? list.files : null;
    const shipped = distFiles.filter((file) => file !== FILE_LIST_NAME);
    if (!listed || !listed.every((file) => typeof file === 'string')) {
      errors.push(`GitHub build: dist/${FILE_LIST_NAME} has no "files" list.`);
    } else {
      const missing = shipped.filter((file) => !listed.includes(file));
      const extra = listed.filter((file) => !shipped.includes(file));
      if (missing.length > 0) {
        errors.push(`GitHub build: ${FILE_LIST_NAME} does not list: ${missing.join(', ')}.`);
      }
      if (extra.length > 0) {
        errors.push(
          `GitHub build: ${FILE_LIST_NAME} lists files that are not in dist/: ${extra.join(', ')}.`
        );
      }
      if (listed.includes(FILE_LIST_NAME)) {
        errors.push(`GitHub build: ${FILE_LIST_NAME} must not list itself.`);
      }
      if (!listed.includes('manifest.json')) {
        errors.push(`GitHub build: ${FILE_LIST_NAME} does not list manifest.json.`);
      }
    }
    if (list?.version !== distManifest.version) {
      errors.push(
        `GitHub build: ${FILE_LIST_NAME} version ${list?.version} differs from the manifest ${distManifest.version}.`
      );
    }
  }
  return errors;
};
