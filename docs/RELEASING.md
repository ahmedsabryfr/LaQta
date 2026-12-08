# Release process

GitHub Releases are the canonical technical record. The extension's **What's New** view and the LaQta website changelog both read `src/data/changelog.json`.

## Cadence

- Patch releases are made as needed for focused fixes.
- Minor feature releases normally use a four-to-six-week train.
- Security releases bypass the schedule.
- Major versions are reserved for meaningful compatibility, permission, storage, or workflow changes.

Chrome Web Store review time is variable, so a calendar date must not be announced until the submission is approved and ready for deferred publishing.

## Prepare a release

1. Update the version in `package.json` and `public/manifest.json`.
2. Add the new entry at the beginning of `src/data/changelog.json`, then run `pnpm changelog` to regenerate `CHANGELOG.md` (`pnpm release:verify` fails if it is stale).
3. If dependencies changed, run `pnpm notices` to refresh `THIRD_PARTY_NOTICES.md`. Then run `pnpm release:verify`, `pnpm check`, and `pnpm build` from a clean checkout.
4. Test the unpacked extension in Chrome, including update-sensitive storage and permissions behavior. Test both `pnpm build` and `pnpm build:github`.
5. Upload the build to the Chrome Web Store and submit with deferred publishing. Never commit the ZIP.
6. After approval, create a signed tag in lowercase form: `vMAJOR.MINOR.PATCH`.
7. Push the tag. The release workflow builds the GitHub archive, its fixed-name copy, checksum, provenance attestation, and GitHub Release.
8. Publish the approved Chrome submission and redeploy the website so it picks up the new changelog entry.

## Two build channels

One tag produces two builds from the same source. They differ in one manifest field and a few GitHub-only code paths.

|                  | Chrome Web Store                | GitHub zip                                             |
| ---------------- | ------------------------------- | ------------------------------------------------------ |
| Command          | `pnpm build`                    | `pnpm build:github`                                    |
| `LAQTA_CHANNEL`  | `store`                         | `github`                                               |
| Manifest `key`   | none (the store assigns the ID) | the public key in `scripts/github-channel-key.pub.txt` |
| Extension ID     | assigned by the store           | `happgdpkknhnidcflefloglfiihmkjpc`                     |
| GitHub-only code | removed from the bundle         | included                                               |

`src/shared/buildChannel.ts` holds the channel constant. Parcel inlines `process.env.LAQTA_CHANNEL` at build time, so GitHub-only branches are dead-code-eliminated from the store bundle. Where a branch must remove an import or a string, the comparison is written inline in that file; the comment in `buildChannel.ts` explains why.

`pnpm release:verify --dist --channel=store|github` checks the build in `dist/`. Without `--channel` it infers the channel from the manifest. The store build must have no `key` and none of the GitHub-only strings listed in `scripts/lib/githubChannel.mjs`. The GitHub build must have the committed key and those strings. Both build scripts empty `dist/` first (`scripts/clean-dist.mjs`), because Parcel does not. Both build scripts pass `--no-cache`: Parcel's cache does not notice a changed `LAQTA_CHANNEL` and would reuse the other channel's output.

### Why the GitHub build has a fixed ID

Chrome derives an unpacked extension's ID from its folder path, so settings would vanish whenever someone moved or re-extracted the folder. A `key` in the manifest fixes the ID. `scripts/apply-github-channel.mjs` adds it to `dist/manifest.json` after the build.

The GitHub ID is `happgdpkknhnidcflefloglfiihmkjpc`. It is the first 32 hex characters of the SHA-256 of the DER public key, with `0-f` mapped to `a-p`. It is a new key, not the Chrome Web Store key, so the GitHub build never replaces a store install and the two keep separate settings. The store dashboard also rejects uploads that carry a `key`.

Only the public half is committed. The private half was never written to disk, and nothing signs with it, because no CRX is ever packed. Do not replace the key: that changes the ID and orphans every user's settings. Anyone can build a fork with the same public key; the extension declares no web accessible resources, which keeps that from being fingerprintable.

### Release assets

The release workflow attaches the GitHub build as:

- `laqta-extension-vX.Y.Z.zip`, the versioned name. The in-extension update check looks for exactly this name (`laqta-extension-vN.N.N.zip`), so never rename it.
- `laqta-extension.zip`, a byte-identical copy, so `https://github.com/ahmedsabryfr/LaQta/releases/latest/download/laqta-extension.zip` always works. The README links to it.
- `laqta-extension-vX.Y.Z.zip.sha256`, covering both.

The workflow also builds the store variant once to verify it. It does not upload it: `chrome-upload.yml` builds and uploads the store package with `pnpm build`, without a key.

### The file list and one-click updates

`pnpm build:github` also writes `dist/laqta-files.json`: `{ "version": "X.Y.Z", "files": [...] }`, every file in the build except the list itself (`scripts/write-file-list.mjs`). The one-click updater uses it to delete only the files an older version shipped and the new one does not. It refuses a zip whose file list does not match the zip's contents, so the list must always come from the build. `pnpm release:verify --dist --channel=github` checks this.

The updater needs the versioned asset `laqta-extension-vX.Y.Z.zip` (the name is matched with `laqta-extension-vN.N.N.zip`) and GitHub's `digest` field on that asset. Keep publishing through the release workflow so both exist.

The GitHub build, and only it, ships `update.html` and these `host_permissions` (`GITHUB_HOST_PERMISSIONS` in `scripts/lib/githubChannel.mjs`): `https://github.com/*`, `https://release-assets.githubusercontent.com/*` and `https://objects.githubusercontent.com/*`. Release downloads redirect from github.com to the asset host, which sends no CORS headers, so the fetch needs host access. The store build has none; `release:verify` fails on any mismatch.

## Rollback

Chrome extensions cannot reuse a version number. Fix the issue on `main`, increment the patch version, test, and submit a new release. If a GitHub artifact is unsafe, mark the release clearly and remove the artifact without moving or reusing its Git tag.
