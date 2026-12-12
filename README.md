# LaQta

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/boeplfdhkfhnafllhadgjinjbgleafpn?label=Chrome%20Web%20Store)](https://chromewebstore.google.com/detail/laqta-super-screenshot/boeplfdhkfhnafllhadgjinjbgleafpn)

LaQta is a privacy-first Chrome extension for capturing and annotating high-quality website screenshots. Captures, edits, and exports are processed locally in the browser; nothing is uploaded to LaQta servers.

<p align="center">
  <img src="docs/media/hero.gif" width="960" alt="Picking a dashboard card with LaQta's Element capture, adding a rectangle, an arrow and a magnifier in the editor, then exporting a framed screenshot">
</p>

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/popup-dark.png">
        <img src="docs/media/popup-light.png" alt="The LaQta popup with Viewport, Full Page, Element and Region capture modes and an Open Editor button">
      </picture>
      <p align="center"><sub>Four capture modes, one click away</sub></p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/settings-dark.png">
        <img src="docs/media/settings-light.png" alt="LaQta settings: output format, framed export with the Dawn background and an inset light window, watermark, and the after-capture action">
      </picture>
      <p align="center"><sub>Format, frame and after-capture settings</sub></p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="60%" valign="top">
      <img src="docs/media/editor.png" alt="The LaQta editor with a rectangle, an arrow and a magnifier on a captured card">
      <p align="center"><sub>Annotate with arrows, shapes, magnifiers and more</sub></p>
    </td>
    <td width="40%" valign="top">
      <img src="docs/media/framed-export.png" alt="The exported PNG inside a light browser window on the Dawn gradient background">
      <p align="center"><sub>Export with a browser frame and background</sub></p>
    </td>
  </tr>
</table>

<sub>The demo page is a made-up product, built only for these images.</sub>

**[Install LaQta from the Chrome Web Store](https://chromewebstore.google.com/detail/laqta-super-screenshot/boeplfdhkfhnafllhadgjinjbgleafpn)** (Chrome 114 or newer).

## Install

### Chrome Web Store (recommended)

[Add LaQta from the Chrome Web Store](https://chromewebstore.google.com/detail/laqta-super-screenshot/boeplfdhkfhnafllhadgjinjbgleafpn). It needs no Developer mode and Chrome updates it for you. A new version can reach the store a few days after it appears on GitHub, because the store reviews each upload.

### Install from GitHub

Use this if you want a release before the store has it. Chrome does not update a build installed this way, so you update it by hand (see [Updating](#updating)).

1. Download [`laqta-extension.zip`](https://github.com/ahmedsabryfr/LaQta/releases/latest/download/laqta-extension.zip). This link always gives the latest release.
2. Unzip it to a folder you will keep, for example `Documents/LaQta`. Chrome loads the extension from this folder every time it starts, so do not use Downloads and do not delete it afterwards.
3. Open `chrome://extensions`, turn on **Developer mode**, and click **Load unpacked**.
4. Pick the unzipped folder, then pin LaQta from the puzzle-piece menu in the toolbar.

Notes:

- Developer mode has to stay on. Turning it off disables every unpacked extension, including this one.
- Chrome may show a warning about extensions running in developer mode. That is expected for an unpacked extension.
- Your settings persist if you move the folder or load a newer version, because this build has a fixed extension ID.
- It has a different ID from the Chrome Web Store version, so the two keep separate settings. Remove one of them if you installed both, or they will compete for the same keyboard shortcuts.
- Work or school devices often lock Developer mode. Use the store version there.

#### Updating

The popup shows a banner when a newer release exists (turn this off with **Check for new releases** under Settings > General).

1. Click **Download** in the banner, or download `laqta-extension.zip` again.
2. Unzip the new version over the same folder and replace the files.
3. Open the LaQta popup and click **Restart LaQta**. If you prefer, open `chrome://extensions` and click the reload arrow on LaQta instead.

After the restart the GitHub build opens that version's release page on GitHub.

##### One-click updates (Chrome, GitHub build)

Chrome does not update an unpacked extension, but LaQta can replace its own files if you let it.

1. On the welcome page, or in **Settings → About → Update folder**, click **Set up** and choose the folder you loaded LaQta from.
2. When a new version is out, click **Update now** in the popup. LaQta downloads the release from GitHub, checks it, replaces its files and restarts.

Why LaQta asks for the folder: a browser extension cannot write to disk on its own. Chrome's folder picker gives LaQta access to that one folder, and LaQta uses it only to replace its own files. Chrome may offer **Allow on every visit**; pick it to skip the prompt after each browser restart. Before every update LaQta writes a small check file and confirms that Chrome loads LaQta from that folder, so choosing the wrong folder changes nothing.

If the folder cannot be connected (Brave and some other browsers lack the folder picker), or you prefer it, use **Download the zip instead** (the manual steps above). The Chrome Web Store version updates itself and has none of this.

## Features

- **Capture modes:** visible viewport, full page, a single element, and a drawn region.
- **Responsive captures:** an optional breakpoint mode captures the page at several configurable viewport sizes in one run.
- **Output control:** PNG, JPEG, or WebP; Standard, Good, and Max quality presets; a capture delay; and a filename prefix with smart filenames.
- **Capture actions:** download, copy to the clipboard, or open straight in the editor, with an optional saved default action.
- **Editor:** select, rectangle, circle, arrow (including hand-drawn and curved styles), line, text, pen, highlighter, magnifier, blur and pixelate redaction, numbered callouts, crop, cover, and spotlight tools, with snapping guides, arrow-key nudging, duplication, layer ordering, and undo/redo.
- **Bring your own images:** open local images or paste from the clipboard into the editor, and arrange several images together.
- **Framed exports:** browser-style frames with mesh-gradient background presets or your own one-to-four-colour background, a light or dark window, an inset or flat page, and padding presets or a slider, plus an optional watermark you can turn off.
- **Light and dark themes**, and a **What's New** view with the release history.

## Usage

1. Open the page you want to capture and click the LaQta toolbar icon.
2. Pick a capture mode: **Viewport**, **Full Page**, **Element**, or **Region**. For element and region captures, select the target on the page.
3. Choose what to do with the result: download it, copy it, or open it in the editor. Shift-click Viewport or Full Page to be asked each time, or set a default action in the popup.
4. In the editor, annotate, crop, and apply a frame if you want one, then download or copy the result.

### Keyboard shortcuts

Default shortcuts for capture, from `apps/extension/public/manifest.json`. Change them at `chrome://extensions/shortcuts`.

| Action               | Windows / Linux / ChromeOS | macOS               |
| -------------------- | -------------------------- | ------------------- |
| Region screenshot    | `Alt+A`                    | `Control+Command+A` |
| Viewport screenshot  | `Alt+V`                    | `Control+Command+V` |
| Element screenshot   | `Alt+I`                    | `Control+Command+I` |
| Full page screenshot | `Alt+G`                    | `Control+Command+G` |

Chrome only assigns a suggested key at install, and only if no other extension already holds it. If a shortcut shows **Not set** in LaQta's settings or on the welcome page, another extension has the keys; use **Set shortcuts in Chrome** to pick others. Why these keys were chosen: [docs/keyboard-shortcuts.md](docs/keyboard-shortcuts.md).

The editor has its own shortcuts, listed under its **Keyboard shortcuts** dialog: one letter picks each tool (`V` select, `A` arrow, `R` rectangle, `O` ellipse, `L` line, `T` text, `P` pen, `H` highlight, `N` step number, `S` spotlight, `Z` magnify, `B` pixelate or blur, `M` solid redaction, `C` crop), `Ctrl/Cmd+Z` undoes, and `Ctrl/Cmd+D` duplicates. Keyboard shortcuts can be turned off in the extension settings.

## Permissions

LaQta requests only the permissions below. The Chrome Web Store build declares no host permissions. The GitHub build adds host access to `github.com` and GitHub's release download hosts, only so the one-click updater can download the release zip. Each is used for user-requested capture and export work only. See [PRIVACY.md](PRIVACY.md) for the full disclosure.

| Permission / match             | Why LaQta needs it                                                                                                                                                                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `activeTab`                    | Temporary access to the tab you invoke LaQta on (toolbar click or shortcut): capturing the visible tab and running capture helpers in it.                                                                                           |
| `scripting`                    | Injects small functions into the active tab to measure page size, scroll and stitch full-page captures, hide scrollbars during capture, and write the image to the clipboard.                                                       |
| `debugger`                     | Drives Chrome's DevTools Protocol on the active tab for high-resolution screenshots and device-size emulation. It attaches only during a capture and detaches afterwards; see [SECURITY.md](SECURITY.md).                           |
| `downloads`                    | Saves the captured or exported image to your downloads folder.                                                                                                                                                                      |
| `storage`                      | Stores your settings (format, quality, shortcuts, frame options, breakpoints), release-notes state, and the review-prompt state in the browser. The editor also autosaves recent edits locally. Nothing is synced or sent anywhere. |
| `clipboardWrite`               | Copies a screenshot to the clipboard when you choose **Copy**.                                                                                                                                                                      |
| Content script on `<all_urls>` | Provides the on-page element and region selection overlay, scrolling, sticky-element handling, and toast notifications. It only responds to messages from the extension and sends no page data anywhere.                            |

Local (unpacked) builds check GitHub for new releases once a day when the popup opens; this never runs for Chrome Web Store installs and can be turned off in settings. See [PRIVACY.md](PRIVACY.md).

## Requirements

- Node.js 22.23.4 or newer (24 recommended; `.nvmrc` pins it)
- pnpm 10
- Chrome 114 or newer

## Development

This repository is a pnpm workspace with two apps:

| Path              | What it is                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------ |
| `apps/extension/` | The Chrome extension (package `laqta`): Parcel build, React UI, tests, release scripts           |
| `apps/website/`   | The [laqta.org](https://laqta.org) site (package `laqta-website`): Astro, deployed to Cloudflare |

Repository-wide files stay at the root: the license files, this README, `CHANGELOG.md`, `docs/` and `.github/`. There is one lockfile, `pnpm-lock.yaml`, at the root.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm extension:start
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select the `apps/extension/dist` directory. `pnpm extension:start` rebuilds on change. Every extension build (`start`, `build`, `build:github`) deletes and rewrites `apps/extension/dist/`, so a store or GitHub build replaces your dev build there. Reload the extension in `chrome://extensions` after a build.

Before opening a pull request:

```sh
pnpm check             # root formatting, then the extension's lint, format check, type-check and tests, then the website type-check
pnpm extension:build   # production build into apps/extension/dist/
```

### Scripts

From the repository root:

| Script                        | What it does                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| `pnpm extension:start`        | Watching extension build into `apps/extension/dist/` for **Load unpacked**                  |
| `pnpm extension:build`        | Production extension build for the Chrome Web Store                                         |
| `pnpm extension:build:github` | Production extension build for the GitHub zip                                               |
| `pnpm extension:check`        | The extension's `pnpm check`                                                                |
| `pnpm website:dev`            | Website dev server; syncs the extension's frame renderer and changelog first                |
| `pnpm website:build`          | Syncs, type-checks (`astro check`) and builds the website into `apps/website/dist/`         |
| `pnpm website:preview`        | Serves `apps/website/dist/`; run `pnpm website:build` first                                 |
| `pnpm website:deploy`         | Builds and deploys the website with Wrangler (see below)                                    |
| `pnpm check`                  | `format:check` for the root files, `extension:check`, then the website type-check           |
| `pnpm lint`                   | The extension's ESLint                                                                      |
| `pnpm typecheck`              | Type-checks the extension (source and tests) and the website                                |
| `pnpm test`                   | The extension's tests                                                                       |
| `pnpm changelog`              | Regenerates `CHANGELOG.md` from `apps/extension/src/data/changelog.json`                    |
| `pnpm notices`                | Regenerates `THIRD_PARTY_NOTICES.md` from the extension's production dependencies and fonts |
| `pnpm format`                 | Prettier write for the root files and the extension (`pnpm format:check` verifies)          |

Inside `apps/extension/` (or with `pnpm --filter laqta <script>` from the root):

| Script                | What it does                                                                                          |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| `pnpm dev`            | Serves the React UI standalone on a local port; use the URL Parcel prints (no extension APIs)         |
| `pnpm start`          | Watching extension build into `dist/` for **Load unpacked**                                           |
| `pnpm build`          | Production extension build into `dist/` (no source maps; lint keeps `console.log` out)                |
| `pnpm build:github`   | Production build for the GitHub zip: fixed extension ID, one-click updater; see `docs/RELEASING.md`   |
| `pnpm icons:build`    | Regenerates the bundled icon subsets                                                                  |
| `pnpm lint`           | ESLint (`pnpm lint:fix` applies safe fixes)                                                           |
| `pnpm format`         | Prettier write (`pnpm format:check` verifies, as CI does)                                             |
| `pnpm typecheck`      | `tsc --noEmit` in strict mode, for `src/` and `tests/`                                                |
| `pnpm test`           | Vitest unit tests in `tests/unit`, then the `node --test` source checks in `tests/`                   |
| `pnpm test:coverage`  | Vitest with V8 coverage                                                                               |
| `pnpm check`          | Lint, format check, type-check and tests, the same gates as CI                                        |
| `pnpm release:verify` | Checks version, changelog and `CHANGELOG.md` consistency; add `--dist` after a build to audit `dist/` |
| `pnpm changelog`      | Regenerates the root `CHANGELOG.md` from `src/data/changelog.json`                                    |
| `pnpm notices`        | Regenerates the root `THIRD_PARTY_NOTICES.md` from production dependencies and fonts                  |

The website's own scripts and layout are described in [`apps/website/README.md`](apps/website/README.md). The website is deployed by hand: **Actions → Deploy website → Run workflow**, or `pnpm website:deploy` locally; see [docs/RELEASING.md](docs/RELEASING.md#deploying-the-website).

## Project structure

Extension paths are relative to `apps/extension/`.

| Path                                               | Owns                                                                                                                                      |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `src/background`                                   | MV3 service worker: capture flows, Chrome API access, message handlers, settings writes                                                   |
| `src/content`                                      | Content script: element/region selection, scrolling, sticky-element handling                                                              |
| `src/shared`                                       | Code used by more than one context: message types, settings schema, filenames, framing                                                    |
| `src/pages`                                        | One folder per extension page: `popup/`, `editor/`, `welcome/`, `release-notes/`, `update/` (GitHub build only); each entry is `main.tsx` |
| `src/ui`, `src/store`                              | React components, hooks and Zustand stores used by two or more pages                                                                      |
| `src/types`, `src/errors`, `src/data`, `src/icons` | Types, error model, release data, bundled icon subsets                                                                                    |
| `public/`                                          | Manifest, HTML entry pages, icons, fonts                                                                                                  |
| `scripts/`                                         | Release verification, channel build scripts, generators                                                                                   |
| `tests/`                                           | `unit/` (Vitest) and `*.test.mjs` (`node --test` source checks)                                                                           |

At the repository root, `docs/` holds the architecture notes and release process, starting at [`docs/architecture`](docs/architecture/README.md).

## Architecture

- `apps/extension/src/background/index.ts` starts the MV3 service worker.
- `apps/extension/src/background/` coordinates capture operations and Chrome APIs.
- `apps/extension/src/content/` implements page selection, measurement, scrolling, and cleanup.
- `apps/extension/src/pages/` contains the React popup, settings, editor, welcome screen, and release notes. See [Where code goes](docs/architecture/README.md#where-code-goes).
- `apps/extension/src/data/changelog.json` is the canonical release history, shown in the extension's **What's New** view and on the LaQta website.
- The website bundles the extension's frame renderer (`apps/extension/src/shared/frameRenderer.ts` and what it imports) so its Export section draws real frames; `apps/website/scripts/sync-extension.mjs` does this before every website build.

Long-running operations must support cancellation and restore temporary page changes in cleanup paths. New Chrome permissions require a user-facing need, a documented justification, and privacy review. More detail is in [`docs/architecture`](docs/architecture/README.md).

## Privacy

LaQta uses Chrome permissions only for user-requested capture and export operations. Screenshots and page content are processed locally and are not uploaded to LaQta servers. See [PRIVACY.md](PRIVACY.md) for the complete disclosure.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before proposing changes. Please report suspected vulnerabilities privately using the process in [SECURITY.md](SECURITY.md), not through a public issue. For questions and help, see [SUPPORT.md](SUPPORT.md).

## Releases

GitHub Releases are the canonical technical release record. Each release is built from a version tag such as `v2.1.0`; the attached extension archive is the same source revision submitted to the Chrome Web Store. Do not commit build archives.

The release checklist and cadence are documented in [docs/RELEASING.md](docs/RELEASING.md).

## License

LaQta is licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for attribution and bundled third-party licenses. The license does not grant rights to the LaQta name or logo; see [TRADEMARKS.md](TRADEMARKS.md).
