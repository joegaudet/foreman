# 0012: Dependencies and the lockfile

Status: accepted, 2026-12-03. Milestone M0. It changes the list of "Dependencies of later
waves" in the plan.

## Context

M0 installs each third-party dependency that later waves need, so that later waves do not
change the lockfile. `npm view` on 2026-12-03 showed some differences from the plan.

## Decision

- **Jig.** The npm package `jig` is not Jig: it is an old Jenkins tool. Jig is `@jig-ts/*`
  0.2.0 (`ember`, `vite`, `test`, `harnessed`). The local Jig repo is also at 0.2.0.
- **ACP.** `@zed-industries/agent-client-protocol` is deprecated: it moved to
  `@agentclientprotocol/sdk` (2.12.1). Foreman uses the new name.
- **OpenTelemetry.** `@opentelemetry/sdk-trace-base` is deprecated in favour of
  `@opentelemetry/sdk-trace` (3.1.2), with `@opentelemetry/api` 1.10.0. Foreman uses
  `@opentelemetry/sdk-trace`. (`langsmith`, a peer of `@langchain/langgraph-sdk`, still pulls
  the old package as an optional peer, with a peer warning.)
- **Formwright.** `@ember-joinery/formwright` and `@ember-marquetry/formwright` ask for
  `@ember-formwright/ember` ^1.3.0, so Foreman uses ^1.3.0 and not the latest 4.0.0.
- **Switchyard.** Jig, Marquetry and Dovetail ask for `@switchyard-ts/*` ^0.5.0. Foreman needs
  0.6.0. The changelog of 0.6.0 says that it has no change from 0.5.0, so `pnpm-workspace.yaml`
  overrides each `@switchyard-ts/*` package to 0.6.0. One copy serves all of them, as Dovetail
  does with 0.5.0.
- **Where the dependencies are.** The packages of later waves do not exist yet. The Node
  dependencies of later waves are `devDependencies` of the root `package.json`. The Ember
  dependencies (Joinery, Marquetry, Formwright, Jig, Switchyard for Ember, the Dovetail Ember
  addons) are `devDependencies` of `test-app`. A package of a later wave adds the same range
  to its own `package.json`. Then the coordinator runs `pnpm install`, which changes only the
  importers of the lockfile, not the resolved versions.
- **Dovetail.** The vendored Dovetail packages have the version 0.0.0 (Dovetail is not
  released). Foreman declares `^1.0.0`, the first release of the Dovetail plan. The overrides
  of `pnpm-workspace.yaml` replace each range with the folder in `.vendor/`.
- **pnpm.** The environment of the waves has pnpm 10.28.0, so `packageManager` is
  `pnpm@10.28.0` and the build scripts are allowed with `onlyBuiltDependencies` (the sibling
  repos use pnpm 11 and `allowBuilds`). The vendor link runs Dovetail's own pnpm (11.25.0)
  with `npx`.
- **Kolay.** `docs-app` uses Kolay and the `ember-repl` patch of Dovetail. Their peer warnings
  (`typedoc` asks for TypeScript 5, `codemirror-lang-*` ask for an older `@codemirror/view`)
  are the same as in Dovetail.

## Consequences

The list in the plan now names `@jig-ts/*`, `@agentclientprotocol/sdk` and
`@opentelemetry/sdk-trace`. When Jig, Marquetry and Dovetail ask for Switchyard ^0.6.0, delete
the Switchyard overrides.
