# 0107: A registry tool with the name of a memory tool

Status: accepted, 2026-12-04. Wave 7b, polish. It adds to ADR 0125.

## Context

With the `memory` option, the Node server gives each core `Agent` the tools `recall` and
`remember` (ADR 0103, ADR 0125). The registry can also have a tool with one of these names. The
two tools then have one name, and the tool router of the core refuses them: the turn fails with
`ToolRouter: the tool recall exists`.

The registry tools come from the API while the server runs. So a check of the config at the
start cannot see them. A refusal at the create of the tool is also wrong, because an agent with
`config.memory: false` can use the tool.

## Decision

- At the start of each turn, a registry tool with the name `recall` or `remember` wins. The
  server does not give the memory tool with that name. The other memory tool stays.
- The server sends an error to `onError` for each memory tool that it does not give, with the
  text `The registry tool <name> hides the memory tool <name>.` The server has no logger, and
  `onError` is the channel of the host for the problems of a turn.
- `withMemory` does not add tools, so it does not change. Ruby and Python have no memory tools.

## Consequences

A host that adds a tool `recall` to the registry keeps a turn that works, and sees the report
in `onError` at each turn. To use the memory tool again, the host renames or deletes its tool.
