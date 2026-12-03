# 0010: Realtime, persistence and observability

Status: accepted, 2026-12-03. Decisions 22, 23 and 25.

## Decision

- Dovetail carries token deltas, machine events, tool calls, presence (who holds the turn),
  the offline queue of user messages and notifications (run done, approval needed).
- Dovetail is not on npm yet. The vendor link in M0 builds it from a pinned commit.
- Sessions, turns and messages are JSON:API resources in WarpDrive. Servers keep them in
  Postgres or SQLite.
- Observability: the inspector panel; OpenTelemetry GenAI spans in all servers; a recorder,
  a replay provider and an eval runner; token and cost totals per turn, session and agent.
