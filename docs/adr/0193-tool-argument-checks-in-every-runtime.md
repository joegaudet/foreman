# 0193: The tool argument checks in every runtime

Status: accepted, 2026-12-04. Wave 7d, server2. It adds to ADR 0110.

## Context

ADR 0110 checks the arguments of a tool call in the core runner and in `AgentTurn`. The
`runTurn` seam of the Node server, and the Ruby and Python runtimes, ran a tool with bad
arguments, or asked a person to approve it.

## Decision

- Core exports `checkToolArguments(name, schema, arguments)`. `ToolRouter.check` uses it.
- The Node server checks the arguments in `TurnRun.callTool` before the approval policy.
- Ruby (`Schema.tool_arguments_problem`) and Python (`schema.tool_arguments_problem`) use the
  schema checker of the resources. They check in the runtime before the approval policy.
- A call with bad arguments fires `run`, then `fail` with the error. The tool does not run, and
  no approval is made. The model gets the error as the tool result.
- The error has the words of ADR 0110: `The arguments of the tool <name> are not valid:
<problems>. Correct the arguments and call the tool again.` A required property and an extra
  property have the same words in the three languages.
- A schema that the checker cannot read gives no check.

## Consequences

The Ruby and Python checkers stop at the first problem, and they know only the keywords of the
protocol schemas (type, const, enum, the string, number, array and object keywords, `allOf`,
`oneOf`, and a `$ref` to the protocol components). So, for a schema with more than one problem
or with other keywords, the error can name fewer problems than the Node error.
