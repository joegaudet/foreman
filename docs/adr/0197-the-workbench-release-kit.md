# 0197: The Ember Workbench release kit

Status: accepted, 2026-12-05. Changes these parts of ADR 0190: the workflow, the publish
script, the legal file and the vendor-link step of `release.yml`. Changes the trust step of ADR 0095.

## Context

Each Workbench repo releases with the same kit: `scripts/release-kit/` (a locked copy) and a
`release.yml` that the kit writes from `release-kit.json`. Do not edit either by hand.
`scripts/release-kit.test.mjs` fails when they are not current.

## Decision

- **The workflow.** `release.yml` comes from the kit. It has the jobs `version`, `tag`, `npm`,
  `pypi-build`, `pypi`, `rubygems-build` and `rubygems`. The kit publishes the npm packages with
  `scripts/release-kit/publish.mjs`. `scripts/publish.mjs` and `scripts/publish-plan.mjs` are
  deleted.
- **The release check.** It stops all three registries. The kit runs `npm.build` before the
  npm publish. For Foreman this is the root script `build:release`:
  `node scripts/release-check.mjs && pnpm build && node scripts/legal-files.mjs`. The root
  `release` script runs `build:release`, then the kit publish. The kit runs `prebuild` before
  the PyPI and the gem builds. For Foreman this is `pnpm prepack:native`, the release check.
  `ship-foreman.sh` also runs the release check.
- **The legal file.** `scripts/legal-files.mjs` copies the root `LICENSE` into each public
  package in `build:release`. `.gitignore` ignores the copies. `release-kit.json` has
  `"legalFiles": ["LICENSE"]`, so the kit refuses a tarball with no `LICENSE`.
- **The vendor link.** The kit has no step before `pnpm install`, so `release.yml` does not run
  `scripts/vendor-link.mjs`. This is safe: `release.yml` runs only on `main` and on `v*` tags,
  `main` has no `vendor-link.json`, and `ship-foreman.sh` stops before the merge while the
  release check fails. Step 2 of the order in ADR 0190 deletes the vendor link before the merge.
- **The gems and the PyPI package.** The kit jobs publish through OIDC in the GitHub environment
  `release` (not `pypi`). They do not pass the RubyGems `owner`, so `RUBYGEMS_OWNER_ID` is not
  used. They do not have `continue-on-error`.
- **Trust.** `scripts/setup-foreman.sh` runs `scripts/release-kit/trust.mjs --yes` for the
  packages on npm. Then it runs `scripts/release-kit/claim.mjs <name> --yes` for each name that
  is not on npm. `trust.mjs` prints the forms for PyPI and RubyGems.org. The `--workflow`
  option is gone: the kit always names `release.yml`.

## Consequences

The pending trusted publishers on PyPI and RubyGems.org must name the environment `release`.
A dev dependency on a vendored package does not stop the release check, but the install of
`release.yml` fails while `vendor-link.json` exists. So delete the whole vendor link before the
release, as ADR 0190 says.
