# 0190: The release, and the vendor link of Dovetail

Status: accepted, 2026-12-04. Wave 7, release. Supersedes the consequence of ADR 0095 that the
workflow name `release.yml` is a guess.

## Context

The `oss-release` skill releases Foreman. It needs a `release.yml` workflow that a `v*` tag
starts, and a root `release` script that runs `scripts/publish.mjs`. It publishes from the
machine of the maintainer each package that CI could not publish. Then it publishes the gems
(`ruby/*/*.gemspec`) and the Python package (`python/*/pyproject.toml`) that the registries do
not have.

The Dovetail packages are not on npm, and the Dovetail gems are not on RubyGems. Foreman gets
them through the vendor link (`vendor-link.json`, `.vendor/`). Three npm packages install them:
`@foreman-ts/server`, `@foreman-ts/ember` and `@foreman-ts/cli`. The pack keeps the range
`^1.0.0` (the pnpm overrides do not go into the tarball), so an install of these packages fails.
The Gemfiles of `foreman-harness` and `foreman-rails` take `dovetail` and `dovetail-rails` from
`.vendor/`. `foreman-fastapi` has its own Dovetail server and needs no vendored package.

## Decision

- **The release check.** `scripts/release-check.mjs` stops the release while a public package
  installs a package of `vendor-link.json` (in `dependencies`, `peerDependencies` or
  `optionalDependencies`), or while a Gemfile or a `pyproject.toml` takes a dependency from
  `.vendor/`. A dev dependency on a vendored package does not stop the release. The message
  gives the steps that clear the problems.
- **Where it runs.** In the `publish` job of `release.yml`, before the install. At the start of
  `scripts/publish.mjs`, so a publish from the machine of the maintainer stops too. In the root
  `prepack:native` script, which `oss-release` runs before it publishes the gems and the wheel.
  At the start of `scripts/ship-foreman.sh`, before `oss-release` merges or tags anything. A dry
  run of the ship script shows the problems and continues.
- **The order of the first release.**
  1. Release Dovetail with `~/dev/ship-dovetail.sh` (npm packages and gems).
  2. On a branch of Foreman, delete `vendor-link.json`, `scripts/vendor-link.mjs`,
     `scripts/vendor-link.test.mjs` and the Dovetail overrides in `pnpm-workspace.yaml`. Delete
     the vendor-link step of `ci.yml` and its `INSTALLS` entry in `scripts/gate.test.mjs`. Take
     the Dovetail gems from RubyGems in the Gemfiles. Run `pnpm install`. Do not keep an empty
     `vendor-link.json`: `scripts/vendor-link.mjs` reads the Dovetail source when it starts, so
     it fails with no source.
  3. Run `~/dev/ship-foreman.sh`.
- **The vendor-link step of the workflows.** `release.yml` and `pages.yml` run
  `node scripts/vendor-link.mjs` only while `vendor-link.json` exists. When step 2 deletes the
  file, these workflows do not change.
- **Gems and PyPI in `release.yml`.** No model repo has a publish job for gems or PyPI. The
  `gems` and `pypi` jobs follow the docs of `rubygems/configure-rubygems-credentials` and
  `pypa/gh-action-pypi-publish`, with trusted publishing (OIDC). They run after the npm publish
  and skip a version that the registry has. They have `continue-on-error: true`: `oss-release`
  stops on a red run before its own step for the gems and the wheel, and that step publishes what
  these jobs did not.
- **No `bootstrap-publish.yml`.** The `oss-release` skill says that the token bootstrap fails,
  and publishes a new package from the machine of the maintainer.
- **The legal file.** Foreman has a `LICENSE` and no `NOTICE`. The packages have no `prepack`,
  so `scripts/publish.mjs` copies the root `LICENSE` into each package for the pack, and removes
  the copy after. Each public package lists `LICENSE` in `files`.

## Consequences

Foreman cannot release before Dovetail. The temporary worktrees of `oss-release` have no
`.vendor/`, so its own install fails while the vendor link exists. The check stops the run before
that. The gems and `foreman-fastapi` are at version 0.0.0, and changesets does not change them.
The maintainer sets their versions before the first release.

## Step 2, 2026-12-06

Dovetail 1.0.1 is on npm. Step 2 also needed these changes, and the list above did not name
them:

- `scripts/preflight.mjs` read `vendor-link.json` with no check. Its vendor-link check is
  deleted.
- The gemspecs asked for `dovetail ~> 0.0` and `dovetail-rails ~> 0.0`, because the pin was
  version 0.0.0. The Dovetail gems are version 1.0.0, so the ranges are now `~> 1.0`.
- Dovetail 1.0 subscribes to the ActionCable stream of a room itself, and acks a join only when
  the stream is live. The `foreman-rails` test that drove the channel through `ChannelStub` got
  an `internal` error. The test now uses real streams, as the channel spec of Dovetail does.
- `pnpm-lock.yaml` takes `@dovetail-ts/*` 1.0.1 from npm. It also gets the new dependencies of
  Dovetail 1.0, for example Tiptap and `lib0`.

The step of `pages.yml` stays, as this ADR says. It runs only while `vendor-link.json` exists.
