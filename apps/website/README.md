# LaQta website

The marketing site for LaQta, built with [Astro](https://astro.build) as a fully static site and deployed to
Cloudflare (static assets, see `wrangler.jsonc`). It is the `laqta-website` package in the LaQta monorepo; the
extension it shows is in `../extension`.

```sh
pnpm install   # at the repository root: one install for the whole workspace
pnpm dev       # syncs from the extension, then a local preview that reloads as you edit
pnpm build     # syncs, type-checks (astro check), then builds to dist/
pnpm typecheck # syncs, then astro check
pnpm preview   # serves dist/, so run pnpm build first
pnpm run deploy # builds, then publishes dist/ with Wrangler
pnpm sync      # refreshes the changelog and frame renderer from apps/extension
```

From the repository root, `pnpm website:dev`, `pnpm website:build` and `pnpm website:preview` do the same.

`astro dev` and `astro preview` normally run in the foreground. When Astro detects a coding agent, or you pass `--background`, it detaches into a background server and refuses to start a second one. Stop it from this folder with `pnpm exec astro dev stop` or `pnpm exec astro preview stop`.

## Deploying

The site is deployed by hand, never on push. Either:

- GitHub: **Actions → Deploy website → Run workflow** (`.github/workflows/website.yml`). It only runs on `main`: a run from any other branch fails
  at its first step. It builds with
  `SITE_URL=https://laqta.org` and publishes with Wrangler, using the `CLOUDFLARE_API_TOKEN` and
  `CLOUDFLARE_ACCOUNT_ID` secrets.
- Locally: `pnpm website:deploy` from the repository root (or `pnpm run deploy` here), signed in with
  `wrangler login`. Use `run`: plain `pnpm deploy` (also `pnpm --filter laqta-website deploy`) calls pnpm's built-in
  deploy command, not this script.

It is served by the Cloudflare Worker `laqta-website` (see `wrangler.jsonc`). The site is built for `https://laqta.org`, so share previews and canonical links only work once the domain serves it. Roll back a bad deploy with `pnpm exec wrangler rollback`.

Set `SITE_URL` (see `.env.example`) when building for a domain other than `https://laqta.org`. It drives
canonical links, Open Graph URLs and the sitemap.

## Layout

| Path | What it is |
| --- | --- |
| `src/pages/index.astro` | Home page markup, all server-rendered |
| `src/pages/changelog.astro` | Every release, from `src/data/changelog.json` |
| `src/pages/privacy.astro`, `404.astro` | Privacy policy, not-found page |
| `src/layouts/Base.astro` | `<head>` (SEO, Open Graph, JSON-LD, preloads), nav, footer |
| `src/scripts/` | Home page behaviour: `hero.ts` (guided dive), `modes.ts`, `studio.ts`, `annotate.ts`, `statement.ts` |
| `src/data/hero.ts` | Hero samples: tile rects and the three zoom stops per page |
| `public/media/` | Orbit demo captures. `hero/<page>-typ` is the typical 1× capture, `-full` the LaQta capture downsampled, `-t1..t3` the native 7× tiles around each stop |
| `public/og.png`, `docs/brand/` | Social share card (1200×630) used by Open Graph, X and JSON-LD; `og.svg` is the source and `build-og.py` regenerates it |
| `docs/brand/store/` | Chrome Web Store promo images (the loupe design): `c-tile` (440×280) and `c-marquee` (1400×560); `build.py` regenerates the HTML |
| `src/data/changelog.json`, `src/vendor/laqta-frame.js` | Generated from `apps/extension` by `scripts/sync-extension.mjs` and gitignored: its release notes, and its export-frame renderer bundled so the Export section draws frames with the real code. `pnpm dev`, `pnpm build` and `pnpm typecheck` regenerate both first; `pnpm sync [path to the extension package]` does it on its own (default `../extension`). `src/vendor/laqta-frame.d.ts`, the hand-written types for the bundle, is committed |

URLs kept from the old site: `/`, `/privacy`, `/changelog`, `/releases` (301 to `/changelog`) and the old
share image `/LaQta-banner.png` (301 to `/og.png`), in `public/_redirects`.

All captures are of the Orbit demo dashboard, so there are no third-party brands on the page.
