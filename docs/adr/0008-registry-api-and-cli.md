# 0008: Registry, API and CLI

Status: accepted, 2026-12-03. Decisions 18 to 21.

## Decision

- The registry holds tools, rules, skills, agents, providers (credential references only),
  MCP servers, hooks and liveries. Each is a JSON:API resource. `docs/protocol.md` and the
  OpenAPI document describe them.
- A tool handler runs in the server process, at a webhook URL, in the client (the server sends
  the call over Dovetail and waits for the result), or on a developer machine through
  `foreman bridge`, which connects out to the server.
- The `foreman` CLI: resource commands, `apply -f`, `chat` (terminal UI), `dev`, `bridge`, and a
  plugin for the `workbench` CLI.
