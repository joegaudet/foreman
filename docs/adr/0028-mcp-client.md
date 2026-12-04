# 0028: The MCP client

Status: accepted, 2026-12-04. Milestone M3.

## Context

`@foreman-ts/agent-mcp` has the MCP client in M3 and the MCP server in M7. The registry keeps
MCP servers with a transport, a URL or a command.

## Decision

- **The SDK.** The client wraps the `Client` of `@modelcontextprotocol/sdk` with
  `StdioClientTransport` and `StreamableHTTPClientTransport`. `connectMcp(config)` takes the
  attributes of an `mcp-server` resource. The host gives `fetch` and headers for HTTP, and
  `env`, `cwd` and `stderr` for stdio.
- **Plain values.** The client gives plain JSON values: tools, a tool result (`ok`, `text`,
  `structured`, `content`), prompts with text messages, and resources. Each list follows the
  cursor of each page.
- **Errors.** A tool result with `isError` gives `ok: false`. A protocol error throws
  `McpError`.
- **Tool names.** An MCP tool in Foreman is `<server>__<tool>`, with only letters, digits, `_`
  and `-`, and 64 characters at most, so the registry accepts it.
- **Handlers.** `toolHandlers()` gives a handler for each tool that fits the `tools` option of
  the Node server. A handler gives the structured content, or the text.
- **Tests.** The tests use an in-process MCP server on the low-level `Server` of the SDK: the
  in-memory transport, the web-standard Streamable HTTP transport with the `fetch` of the test,
  and a stdio child process. They need no network.
