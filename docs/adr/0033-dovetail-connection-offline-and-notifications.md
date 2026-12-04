# 0033: The Dovetail connection, the offline queue and the notifications

Status: accepted, 2026-12-04. Milestone M4.

## Context

ADR 0010 and decision 22 say that the token stream, the turn state, presence, the offline
queue and the notifications go over Dovetail. ADR 0026 gives the room and the
`foreman-event` resources. ADR 0027 gives the HTTP routes of turns, messages and approvals.
`@foreman-ts/ember` depends on `@dovetail-ts/ember` and `@dovetail-ts/notifications`, but not on
`@dovetail-ts/core`, and `@dovetail-ts/ember` has no exports yet.

## Decision

- **The feed.** `ForemanFeed.sink(inner)` is the StoreSink for the Dovetail `SyncClient`. It
  gives each `foreman-event` to the session of the event, each session, turn, message,
  tool-call and approval resource to its session, and each op to `inner` (for example
  `storeSink(store)` of `@dovetail-ts/warp-drive`). A resource of a turn that the feed did not
  see yet waits for that turn.
- **The connection.** `feed.connection({ session, user, client, fetch, baseUrl, getToken })`
  subscribes to `session:<id>`. The connection is open when the SyncClient state is `online`
  and its connection is not `offline`, `reconnecting` or `closed`.
- **Commands.** A message or an edit is a POST of a user turn, a POST of its message (text and
  file parts), and a POST of an agent turn for the first agent (ADR 0027). Regenerate is a POST
  of an agent turn. An answer is a PATCH of the approval. A mode is a PATCH of the session. A
  skill toggle is a PATCH of the skill. A tool result is a Dovetail write of a `foreman-event`
  (ADR 0026).
- **The shape of the SyncClient.** The file uses `SyncClientLike` (state, `onChange`,
  `subscribe`, `write`), so the package needs no new dependency.
- **The offline queue.** User messages go over HTTP, not through the Dovetail write queue. So
  the `OutboxMachine` (ADR 0030) keeps them while the connection is closed, and sends them in
  order when it opens.
- **Notifications.** `Chat` gives each `notification` event to a `ToastSink` (the type of
  `@dovetail-ts/notifications`): `run-done` is a success, `approval-needed` a warning, `error`
  an error. The default sink is the Joinery toaster (`toastsFor(owner)`). With `@syncClient`,
  `Chat` also renders the Dovetail `ToastBridge`, which shows the sync events (offline, back
  online, refused writes).

## Consequences

These items need a change to the protocol or to the server: an HTTP route to stop a turn (now
the stop command fails with a clear message), a way to start a multi-agent reply over HTTP (now
only the first agent of a round robin gets a turn; the session machine and the UI support the
full queue), a skill toggle for one session (now the PATCH changes the skill of the registry),
and an upload route for attachments (now a file part has the URL that the host gives).
