// Which build this bundle came from. `pnpm build` makes the Chrome Web Store build ('store');
// `pnpm build:github` sets LAQTA_CHANNEL=github and makes the GitHub zip build ('github').
//
// Parcel replaces `process.env.LAQTA_CHANNEL` with a string literal at build time and removes the
// dead branch of a comparison made in the same file. It does not fold a constant imported from
// another module before it decides which modules to keep. So:
//   - Use BUILD_CHANNEL / IS_GITHUB_CHANNEL for ordinary checks and in tests.
//   - Where a GitHub-only import or string must be gone from the store bundle, write
//     `process.env.LAQTA_CHANNEL === 'github'` inline in that file (see src/pages/popup/App.tsx and
//     src/background/onboarding.ts), and keep the GitHub-only text inside that branch or in a module
//     only that branch uses. `pnpm release:verify --dist` greps the store build for it.

export type BuildChannel = 'store' | 'github';

export const BUILD_CHANNEL: BuildChannel =
  process.env.LAQTA_CHANNEL === 'github' ? 'github' : 'store';

export const IS_GITHUB_CHANNEL: boolean = BUILD_CHANNEL === 'github';
