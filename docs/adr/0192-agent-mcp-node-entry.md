# 0192: The Node entry of `@foreman-ts/agent-mcp`

Status: accepted, 2026-12-04. Wave 7d, server2. It changes ADR 0028.

## Context

The index of `@foreman-ts/agent-mcp` imported the stdio transport of the MCP SDK. That
transport loads `node:child_process` and `cross-spawn`, so a browser bundle of the package
failed. `McpAgent` over Streamable HTTP and the MCP client can run in a browser.

## Decision

- `src/client.ts` does not import the stdio transport. `createTransport` and `connectMcp` take
  an optional third argument, a `StdioTransportFactory`. Without it, a stdio config throws
  `McpError`, and the message names `@foreman-ts/agent-mcp/node`.
- The new entry `@foreman-ts/agent-mcp/node` (`src/node.ts`) exports all of the main entry,
  `stdioTransport`, and `createTransport` and `connectMcp` with stdio.
- The export `.` has a `node` condition that gives `dist/node.js`. So in Node, an old import of
  `@foreman-ts/agent-mcp` keeps stdio. A browser bundle gets `dist/index.js`.
- A test mocks the stdio module with a module that throws, and loads the main entry.

## Consequences

A browser app imports `@foreman-ts/agent-mcp` with no Node module. A bundler for Node that does
not set the `node` condition must import `@foreman-ts/agent-mcp/node` for stdio. The Vitest
alias of the repository maps `@foreman-ts/agent-mcp` to `src/index.ts`, so a repository test
that needs stdio imports `src/node.ts` or `@foreman-ts/agent-mcp/node`.
