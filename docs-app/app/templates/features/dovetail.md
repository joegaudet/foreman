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
`authorize` hook decides each join (`join`) and each write (`send`). `listen()` makes its own
`ws` server for the `/ws` route, and closes it at `close()` (ADR 0127). See
[the Node server](../servers/node.md). `server.bridge.onEvent(listener)` gets each session
event, for example for a recorder.

The Rails engine uses the Dovetail server of `dovetail-rails` over ActionCable. The FastAPI
package has a small Dovetail server with SSE and WebSocket routes, the notifications, and a
broker for more than one process (ADR 0133).

## In the client

`ForemanFeed` is the StoreSink of the Dovetail `SyncClient`. It gives each event and each chat
resource to the chat sessions. `feed.connection(options)` is the `ChatConnection` of one
session: Dovetail for the feed, and the JSON:API for the commands.

```ts
import { ForemanFeed } from '@foreman-ts/ember'

const feed = new ForemanFeed()
const sink = feed.sink(storeSink(store)) // the sink of the SyncClient
const connection = feed.connection({ session: 's1', user: 'ana', client: syncClient, getToken })
```

`storeSink(store)` of `@dovetail-ts/warp-drive` keeps the resources in WarpDrive too. The state
of the SyncClient opens and closes the offline queue of the composer.

The CLI uses the `Connection` of `@dovetail-ts/core` on the SSE transport (ADR 0170). It
connects again after a drop, and joins each room again from its last cursor.

## Presence

The server sends a `presence` event with the members and the holder of the turn when the users
of a room change (ADR 0126). `<Presence>` shows them. A user leaves the room on a `leave`, on a
close of the connection, or after no frame for `presenceTimeoutMs` (default 60 s). After the
timeout, the server also closes the connection.

## The Dovetail packages

`@foreman-ts/server`, `@foreman-ts/ember` and `@foreman-ts/cli` install the Dovetail packages
from npm. The gems `foreman-harness` and `foreman-rails` install `dovetail` and `dovetail-rails`
from RubyGems.org.
