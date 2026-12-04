# Tool execution

A tool runs in one of four places. The `execution` attribute of the tool resource chooses it:
`server`, `webhook`, `client` or `bridge` (decision 19).

| Execution | Where it runs                 | How                                                |
| --------- | ----------------------------- | -------------------------------------------------- |
| `server`  | In the server process         | A handler in the `tools` option of the Node server |
| `webhook` | At a URL of your service      | A signed POST (`Foreman-Signature`)                |
| `client`  | In the browser of the user    | A `ClientTool` of the `ChatSession`, over Dovetail |
| `bridge`  | On the machine of a developer | `foreman bridge` of the CLI                        |

Each call goes through two checks before it runs:

1. The arguments must match the `inputSchema` of the tool (JSON Schema, draft 2020-12). A call
   with bad arguments fails, and nobody is asked to approve it. The model gets an error that
   names each problem, and can call the tool again in the next step.
2. The approval policy of the tool: `auto`, `ask` or `deny`, with argument rules. See
   [safety](safety.md).

An `ask` call waits for the answer of a person (`PATCH /foreman/approvals/{id}`). The server
then sends the session event `tool.resume`, and the run that waits for the answer runs or
denies the call. After a restart of the Node server, the answer runs the call, and the turn
ends. See [the Node server](../servers/node.md).

## In the server

```ts
import { createForemanServer } from '@foreman-ts/server'

const server = createForemanServer({
  authenticate,
  tools: {
    add: ({ a, b }) => Number(a) + Number(b),
    lookup: async ({ id }, { signal }) => orders.find(String(id), { signal }),
  },
})
```

A handler gets the arguments and a context: `session`, `turn`, `toolCall` and `signal`.

## By webhook

```ts
const server = createForemanServer({
  authenticate,
  vault,
  webhooks: { allow: ['tools.example.com'], secretRef: 'vault:webhook-secret' },
})
```

The tool resource has a `webhookUrl`. The body of the POST is
`{ session, turn, toolCall, name, arguments }`. The result is the `result` field of the JSON
answer, or the whole answer when it has no `result`. `callWebhook`
sends the POST with
`Foreman-Signature: t=<seconds>,v1=<HMAC-SHA256>`. It sends no request to a host that is not on
the allow list, needs `https:`, does not follow a redirect, and limits the size of the answer.
The receiver checks the signature with `verifyWebhookSignature(secret, header, body)`. The Rails
engine and the FastAPI package take a `Webhooks` client with the same rules. See
[Rails](../servers/rails.md) and [FastAPI](../servers/fastapi.md).

## In the client

The server sends a `tool.call` event. The `ChatSession` runs the tool of that name, and sends
the result as a `tool.result` event (a Dovetail write).

```ts
const session = ChatSession.for(this, {
  id,
  user,
  connection,
  tools: { current_route: () => this.router.currentRouteName ?? '' },
})
```

The server waits for the result for 60 s (`clientToolTimeoutMs`). The bridge refuses a
`tool.result` that no tool call waits for.

## On a developer machine

```ts
// tools.mts
import { readFile } from 'node:fs/promises'
import type { BridgeModule } from '@foreman-ts/cli'

export default {
  tools: {
    read_file: {
      description: 'Reads a file on the machine of the developer.',
      inputSchema: { type: 'object', properties: { path: { type: 'string' } } },
      run: ({ path }) => readFile(String(path), 'utf8'),
    },
  },
} satisfies BridgeModule
```

```bash
foreman bridge --module tools.mts --register
```

The bridge connects out to the server, joins the room of each session, runs each `bridge` call
that is still `running`, and sends the result.

## MCP tools

`connectMcp(...).toolHandlers()` of `@foreman-ts/agent-mcp` gives a server handler for each
tool of an MCP server. See [MCP](../agents/mcp.md).

## Long output

`LoopAgent` with `trim: { limit, store }` cuts a long tool output. The model gets the start, a
handle, and the `fetch_output` tool to read more. See [token economy](token-economy.md).

## Not done

Only the core turn runner (`LoopAgent` and `AgentTurn`) checks the arguments against the
`inputSchema`. The `runTurn` seam of the Node server and the runtimes of Rails and FastAPI do not
check them.
