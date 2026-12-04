# Tool execution

A tool runs in one of four places. The `execution` attribute of the tool resource chooses it:
`server`, `webhook`, `client` or `bridge` (decision 19).

| Execution | Where it runs                 | How                                                |
| --------- | ----------------------------- | -------------------------------------------------- |
| `server`  | In the server process         | A handler in the `tools` option of the Node server |
| `webhook` | At a URL of your service      | A signed POST (`Foreman-Signature`)                |
| `client`  | In the browser of the user    | A `ClientTool` of the `ChatSession`, over Dovetail |
| `bridge`  | On the machine of a developer | `foreman bridge` of the CLI                        |

Each call goes through the approval policy of the tool first: `auto`, `ask` or `deny`, with
argument rules. See [safety](safety.md).

## In the server

```ts
import { createForemanServer } from '@foreman-ts/server'

const server = createForemanServer({
  authenticate,
  tools: {
    add: ({ a, b }) => Number(a) + Number(b),
    lookup: async ({ id }, { session, signal }) => orders.find(String(id), { signal }),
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

The tool resource has a `webhookUrl`. `callWebhook` sends a POST with
`Foreman-Signature: t=<seconds>,v1=<HMAC-SHA256>`. It sends no request to a host that is not on
the allow list, needs `https:`, does not follow a redirect, and limits the size of the answer.
The receiver checks the signature with `verifyWebhookSignature(secret, header, body)`.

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

```js
// tools.mjs
import { readFile } from 'node:fs/promises'

export default {
  tools: {
    read_file: {
      description: 'Reads a file on the machine of the developer.',
      inputSchema: { type: 'object', properties: { path: { type: 'string' } } },
      run: ({ path }) => readFile(path, 'utf8'),
    },
  },
}
```

```bash
foreman bridge --module tools.mjs --register
```

The bridge connects out to the server, joins the room of each session, runs each `bridge` call
that is still `running`, and sends the result.

## MCP tools

`connectMcp(...).toolHandlers()` of `@foreman-ts/agent-mcp` gives a server handler for each
tool of an MCP server. See [agent protocols](agent-protocols.md).

## Long output

`LoopAgent` with `trim: { limit, store }` cuts a long tool output. The model gets the start, a
handle, and the `fetch_output` tool to read more. See [token economy](token-economy.md).

## Not done

The Rails and FastAPI servers have no webhook tools. Tool results are not in the model history
as their own message part yet. The arguments of a call are not checked against the JSON Schema
of the tool yet.
