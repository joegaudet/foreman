# 0061: The inspector reads a session and a trace

Status: accepted, 2026-12-04. Milestone M10. Decision 25.

## Context

Decision 25 asks for an inspector panel: turns, prompts, cache hits, tool calls, tokens, cost,
latency and machine state. `<Inspector>` is in `@foreman-ts/inspector` and reads a
`ChatSession` (ADR 0031). The session has the turns, the messages, the tool calls, the usage and
the cost, and the state of each machine. It does not keep the `at` time of the session events,
so it cannot give a latency. The client also does not get the full prompt of a turn: the server
makes it from the system prompt, the skills, the tools and the history (ADR 0009, ADR 0017).
`@foreman-ts/inspector` must not change `@foreman-ts/ember`.

## Decision

- **The trace.** `InspectorTrace` sits between the connection and the session:
  `trace.wrap(connection)` gives a `ChatConnection` that gives each event and each resource to
  the trace first, then to the session with no change. The trace checks each event with
  `parseEvent` and keeps only valid events. The session keeps the refused events.
- **The timeline.** The trace gives each event to a `Timeline`. The timeline keeps a few times
  for each turn and each tool call, not the events, so a long stream of `token.delta` events
  does not make it large. The trace keeps only the last `limit` events (default 200) for the
  events tab.
- **The times.** A turn starts at the earlier of its `createdAt` (the turn resource) and its
  first event. It ends at the `finish`, `fail` or `cancel` event of the turn machine. The first
  token is the first `token.delta` of the turn. A tool call starts at its `run` or `approve`
  event (or its first event when it has neither) and ends at `succeed`, `fail`, `deny` or
  `cancel`. All times are the `at` times of the server. A turn with no end shows `Running`.
  A turn that ended before the trace saw it, or a panel with no trace, shows `Not known`.
- **The prompt.** The inspector shows the text of the nearest user turn (the turn or one of its
  parents) as the prompt, with a note that the server makes the full prompt.
- **The cache.** The cache hit rate is `cacheReadTokens / inputTokens`, because the input
  tokens include the cache reads and the cache writes (ADR 0015).
- **The inspector machine.** `InspectorMachine` (states `turns`, `turn`, `machines`, `events`)
  holds the tab and the selected turn, in `@foreman-ts/inspector`, as the launcher machine (ADR
  0038). It keeps the last turn that showed, so its button gets the focus after `All turns`.
- **No open or closed state.** The host puts the panel where it wants it, for example in the
  pane of the Joinery `Inspector` or in a `Launcher`. These components have their own open
  state.
- **The parts.** The package exports `Inspector` and its parts by name: `InspectorSummary`,
  `InspectorTurns`, `InspectorTurn`, `InspectorMachines` and `InspectorEvents`.

## Consequences

An app that wants the times wraps its connection with a trace. A session that loads its
history from the JSON:API has no events for the old turns, so their latency is `Not known`. If
the protocol adds the full prompt or the times of a turn to the turn resource, the inspector
can show them with no trace.
