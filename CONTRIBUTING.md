# Contributing to LaQta

Thank you for helping improve LaQta. Contributions should preserve its core promise: high-quality captures with predictable behavior and local-first privacy.

## Before opening a pull request

1. Search existing issues and pull requests.
2. For a substantial feature or architectural change, open a discussion first.
3. Keep changes focused. Avoid combining unrelated refactors and product changes.
4. Never commit credentials, service-account keys, or Chrome Web Store publisher IDs.

## Local setup

The repository is a pnpm workspace: the extension is in `apps/extension/` and the website in `apps/website/`. Run these from the repository root:

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm check
pnpm extension:build
```

Before adding files, read [Where code goes](docs/architecture/README.md#where-code-goes) for the folder layout, placement rule and naming convention.

Run `pnpm extension:start` for a watching development build, then load `apps/extension/dist` as an unpacked extension in Chrome. For the website, run `pnpm website:dev`. Merging does not deploy the website; a maintainer deploys it by hand (see [docs/RELEASING.md](docs/RELEASING.md#deploying-the-website)).

Code style is enforced by ESLint (`pnpm lint` in `apps/extension`) and Prettier (`pnpm format`; `pnpm format:check` at the root checks the root files and the extension, as CI does). The website is not formatted with Prettier.

Branch protection on `main` should require the single check `CI / ci-ok`, not the per-app jobs. It passes when every job that ran succeeded, including when an app job was skipped because the change did not touch that app.

## Pull requests

- Explain the user-visible behavior and motivation.
- Include verification steps and screenshots for interface changes.
- Add or update tests when behavior changes.
- Update `apps/extension/src/data/changelog.json` for user-visible changes, but do not independently bump a release version unless asked by a maintainer.
- Keep extension permissions minimal. Explain any manifest permission change in the pull request.
- Confirm that capture content and browsing data are not transmitted externally.

Use Conventional Commit-style subjects where practical, for example `fix(capture): restore sticky elements after cancellation`.

## Issue triage and finding a first issue

New issues from the issue forms start with `needs-triage`. A maintainer reviews them, confirms or asks for details, and replaces `needs-triage` with the labels below.

| Label              | Meaning                                                            |
| ------------------ | ------------------------------------------------------------------ |
| `bug`              | Something does not behave as documented                            |
| `enhancement`      | A feature request or improvement                                   |
| `needs-triage`     | Not yet reviewed by a maintainer                                   |
| `good first issue` | Small, well-scoped, and a good starting point for new contributors |
| `help wanted`      | Accepted and open for community contribution                       |

To find something to work on, filter [open issues](https://github.com/ahmedsabryfr/LaQta/issues) by `good first issue` or `help wanted`. Comment on the issue to say you are taking it before starting, so work is not duplicated. If nothing fits, open a discussion with your idea first.

## License of contributions

LaQta is licensed under the [Apache License 2.0](LICENSE). By submitting a contribution you agree that it is licensed under the same terms, as described in section 5 of the license (inbound = outbound). There is no CLA and no DCO sign-off requirement.

## Reporting security issues

Do not disclose vulnerabilities in a public issue. Follow [SECURITY.md](SECURITY.md).
