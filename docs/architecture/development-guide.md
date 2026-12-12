# Development Guide

This guide is for developers who want to contribute to **LaQta**.

## Prerequisites

- Node.js 22.23.4 or newer (24 recommended; see `.nvmrc`)
- pnpm 10 (the version is pinned in the root `package.json`; run `corepack enable`)
- Google Chrome (for testing and debugging)

## Getting Started

1.  **Clone & Install**:

    ```bash
    git clone https://github.com/ahmedsabryfr/LaQta.git
    cd LaQta
    pnpm install
    cd apps/extension
    ```

    The repository is a pnpm workspace. The extension is in `apps/extension/` and the website in `apps/website/`; one `pnpm install` at the root installs both. The commands below run in `apps/extension/`, and the paths in this guide are relative to it unless they name a root file. From the root, `pnpm extension:start`, `pnpm extension:build` and `pnpm --filter laqta <script>` do the same.

2.  **Run Development Server**:
    - **Extension Development**:
      ```bash
      pnpm start
      ```
      This will use Parcel to watch and build the extension into the `apps/extension/dist/` folder. Every build (`pnpm start`, `pnpm build`, `pnpm build:github`) deletes and rewrites that folder, which is what Chrome loads, so reload the extension in `chrome://extensions/` after a build. A store or GitHub build replaces your dev build there.
    - **React-only Development** (for UI/editor work):
      ```bash
      pnpm dev
      ```
      Starts a local dev server on a port Parcel picks; open the URL it prints.

3.  **Load in Chrome**:
    - Go to `chrome://extensions/`.
    - Turn on **Developer mode**.
    - Click **Load unpacked** and select the `apps/extension/dist/` folder.

## Quality Workflow

Run these before opening a pull request. CI runs the same gates.

```bash
pnpm check          # lint + format check + type-check + tests
pnpm lint:fix       # apply safe ESLint fixes
pnpm format         # apply Prettier formatting
pnpm test:coverage  # Vitest with a V8 coverage report
pnpm build && pnpm release:verify --dist   # audit the production bundle
```

- **Lint** (`eslint.config.mjs`): ESLint 9 flat config with typescript-eslint and the React hooks rules. `console.log` is an error; use `console.warn` or `console.error` only for real problems. `pnpm lint` runs with `--max-warnings 0`, so warnings fail the build: replace `any` with a precise type or `unknown`, and fix `react-hooks/exhaustive-deps` rather than ignoring it (a targeted `eslint-disable-next-line` needs a `-- reason`). Unused variables are errors unless prefixed with `_`.
- **Format** (`.prettierrc` and `.editorconfig` at the repository root): Prettier owns layout. `pnpm format:check` in `apps/extension` covers the extension; the same script at the root covers the root files (README, `docs/`, `.github/`) and then the extension. Do not hand-format, and keep formatting-only changes in their own commit.
- **Types**: `tsconfig.json` has `strict: true` and `noUnusedParameters`; prefix a required-but-unused parameter with `_`. New code must not introduce implicit `any`.
- **Tests**: Vitest unit tests live in `tests/unit/*.test.ts` and import source through the `@/` alias. Test pure logic (math, parsing, settings merging, filenames) there. Code that talks to Chrome APIs should keep its decision logic in exported pure functions so it stays testable. The older `tests/*.test.mjs` files are `node --test` source-text checks and still run as part of `pnpm test`.
- **Injected functions**: functions passed to `chrome.scripting.executeScript` are serialized, so they cannot import helpers. Keep them self-contained and do not extract shared math out of them.
- **Generated files**: the root `CHANGELOG.md` comes from `src/data/changelog.json` (`pnpm changelog`; `pnpm release:verify` fails when it is stale). The root `THIRD_PARTY_NOTICES.md` comes from the extension's production dependencies and fonts (`pnpm notices`; rerun it when dependencies change). The build copies `LICENSE`, `NOTICE` and `THIRD_PARTY_NOTICES.md` from the repository root into `dist/`.
- **Root `tsconfig.json`**: Parcel reads compiler options only from the `tsconfig.json` at its project root, which is the repository root (the folder with the lockfile). The root file repeats `target` and `jsx` from `apps/extension/tsconfig.json`; `tests/buildConfig.test.mjs` fails if they drift. Change both together.
- **Release audit**: `pnpm release:verify --dist` fails if `dist/` contains source maps, if the manifest permissions differ from `public/manifest.json`, or if the bundle references an unexpected URL host. Add a host to the allowlist in `scripts/verify-release.mjs` only with a documented reason.

## Project Structure Conventions

- **`src/`**: All TypeScript source.
  - `background/`: Background script (MV3 service worker); entry is `index.ts`.
  - `content/`: Content script and DOM manipulation; entry is `index.ts`.
  - `shared/`: Code used by more than one context (background, content, UI).
  - `pages/`: One folder per extension page (`popup/`, `editor/`, `welcome/`, `release-notes/`, and `update/` for the GitHub build only); each has a `main.tsx` entry and its own components, hooks and stores.
  - `ui/`: React components and hooks used by two or more pages.
  - `store/`: Zustand stores used by two or more pages.
  - See [Where code goes](README.md#where-code-goes) for the placement rule.
- **`public/`**: Static assets only.
  - `manifest.json`: Extension manifest (points at `../src/background/index.ts` and `../src/content/index.ts`).
  - HTML pages, icons and fonts.

### Coding Patterns

- **Message Routing**: When adding a new message type, define it in `src/shared/messageTypes.ts`, then handle it in a handler map under `src/background/message-handlers/` or in `src/content/message-handlers/` (see [messages.md](messages.md)).
- **Error Handling**: Use the standardized error types from `src/errors/laqtaErrors.ts` to ensure consistent UI feedback via toasts.
- **Tailwind CSS**: LaQta uses Tailwind for all styling. Tailwind v4 is loaded from `src/index.css` through `@tailwindcss/postcss` (`postcss.config.mjs`); there is no `tailwind.config`.

## Adding a New Capture Type

1.  **Define Message**: Add a handler entry for the message type in `src/background/message-handlers/` (and to `PRIVILEGED_MESSAGE_TYPES` in `src/background/messages.ts` if it starts privileged work).
2.  **Implement Flow**: Create a new module under `src/background/flows/` that orchestrates the capture using the Debugger API.
3.  **Update UI**: Add a button or option in the Popup React code that sends the new message to the background.
4.  **Test Breakpoints**: If the new capture type is responsive, ensure it integrates with the `breakpoints` logic in the store.

## Debugging Tips

- **Background Script**: Inspect the background service worker by clicking the "service worker" link in `chrome://extensions/`.
- **Content Script**: Open the page console on any web page.
- **Popup**: Right-click the extension icon and select "Inspect popup" (only works while the popup is open).

---

[Return to README](README.md)
