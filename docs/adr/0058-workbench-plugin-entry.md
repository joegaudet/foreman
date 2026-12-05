# 0058: The plugin entry for the `workbench` CLI

Status: accepted, 2026-12-04. Milestone M9. Decision 21.

## Context

Decision 21 says that `foreman` plugs into the `workbench` CLI. The workbench CLI is in the
site repo (`joegaudet/joegaudet.github.io`), not in this repo, and wave 6 adds the Foreman entry
there. So this repo must give a plugin with a shape that the workbench CLI can load, and the
shape must be written down.

## Decision

- **The entry.** The subpath `@foreman-ts/cli/workbench` has a default export (also the named
  export `workbenchPlugin`) of the type `WorkbenchPlugin`. The main entry re-exports it.
- **The contract, version 1.**
  - `apiVersion: 1`: the version of the contract. A change that breaks the contract adds 1.
  - `name: 'foreman'`: the command in the workbench CLI (`workbench foreman ...`).
  - `version`: the version of the package.
  - `summary`: one sentence for the list of the plugins.
  - `commands()`: the commands under the name, each with `name` and `summary`, for the help of
    the workbench CLI. They come from the same program as the `foreman` binary.
  - `run(argv, io?)`: runs the arguments after `workbench foreman`, and gives the exit code. It
    does not call `process.exit`. `io` is the `CliIo` of ADR 0055; without it, the plugin uses
    the process.
- **No dependency.** The plugin does not import the workbench CLI. The workbench CLI loads the
  module with `import('@foreman-ts/cli/workbench')` and checks `apiVersion`.

## Consequences

Wave 6 adds the Foreman entry to the workbench CLI with this contract. If the workbench CLI
has another plugin shape, the change goes in this ADR and in `src/workbench.ts`.
