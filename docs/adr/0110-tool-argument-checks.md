# 0110: The JSON Schema check of tool arguments

Status: accepted, 2026-12-04. Wave 7, loop.

## Context

A model can call a tool with arguments that do not match the `inputSchema` of the tool. Before
wave 7, the tool got the bad arguments, and a person could approve a call that cannot run.

## Decision

- `ToolRouter.check(call)` checks the arguments with `ajv` (draft 2020-12, all errors, not
  strict, because tool schemas come from MCP servers and SDKs with extra keywords). It
  compiles each distinct schema one time for the process (a map by the JSON text), because the
  turn runner makes a new router for each turn. `addUsedSchema` is off, so a schema with an
  `$id` does not collide with itself. A `$schema` field is removed before the compile. A schema
  that does not compile gives no check: the call runs as before.
- The error for the model names each problem with its JSON pointer and ends with "Correct the
  arguments and call the tool again."
- The turn runner and `AgentTurn` check the arguments before the approval policy. A call with
  bad arguments goes `run`, then `fail` with the error. The tool does not run, and nobody is
  asked to approve it. `ToolRouter.run` also checks, for a host that calls it directly.

## Consequences

The model gets a clear error result and can try again in the next step. A tool with a loose
schema (`{ "type": "object" }`) accepts all arguments, as before.
