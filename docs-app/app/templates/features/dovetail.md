# Dovetail realtime

Dovetail carries all the realtime traffic of Foreman (decision 22): the token stream, the
machine events, presence, notifications, client tool results and the offline queue.

## The room of a session

Each session has the room `session:<id>` (ADR 0026). A server event is a resource of the type
`foreman-event` in the store feed of the room. Its attribute `event` is the session event.
The changed sessions, turns, messages, tool calls and approvals go in the same feed, so
WarpDrive gets them too.

A client sends a `tool.result` as a Dovetail write of a `foreman-event` resource. The server
checks it with `parseEvent` and refuses an event that is not a `tool.result` of the session of
the room, or that no tool call waits for.

## On the server

The Node server serves the Dovetail routes under `/foreman/dovetail` (`/ws` and `/sse`). The
`authorize` hook decides each join (`join`) and each write (`send`).

```ts
import { WebSocketServer } from 'ws'

await listen(server, { port: 4000, websocket: new WebSocketServer({ noServer: true }) })
```

With no `websocket`, clients use SSE. `ws` is not a dependency of Foreman: the host gives it.
`server.bridge.onEvent(listener)` gets each session event, for example for a recorder.

The Rails engine uses the Dovetail server of `dovetail-rails` over ActionCable. The FastAPI
package has a small Dovetail server with SSE and WebSocket routes and no notifications.

## In the client

`ForemanFeed` is the StoreSink of the Dovetail `SyncClient`. It gives each event and each chat
resource to the chat sessions. `feed.connection(options)` is the `ChatConnection` of one
session: Dovetail for the feed, and the JSON:API for the commands.

```ts
import { ForemanFeed } from '@foreman-ts/ember'

const feed = new ForemanFeed()
const sink = feed.sink(storeSink(store)) // give this to the SyncClient
const connection = feed.connection({ session: id, user: userId, client: syncClient, getToken })
```

The state of the SyncClient opens and closes the offline queue of the composer.

## Presence

The server sends `presence` events with the members (`user` or `agent`) and the holder of the
turn. `<Presence>` shows them. Dovetail does not report a leave yet, so a member stays in the
list until the next presence event.

## Dovetail is not on npm yet

The repository builds Dovetail from a pinned commit into `.vendor/` (`node
scripts/vendor-link.mjs`). The CLI has its own small SSE client.
