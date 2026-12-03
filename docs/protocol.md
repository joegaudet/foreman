# The Foreman protocol

M0 writes this file from `@foreman-ts/protocol`. It must describe:

1. The JSON:API resources: `session`, `turn`, `message`, `tool-call`, `tool`, `rule`, `skill`,
   `agent`, `provider`, `mcp-server`, `hook`, `livery`, `approval`, `budget`.
2. The session events over Dovetail: token deltas, machine events of the session, turn and
   tool-call machines (ADR 0003), tool calls to clients and their results, presence, and
   notifications.
3. Version negotiation and errors (JSON:API error objects; 429 with `Retry-After`).
4. Auth: the token on each request and connection, and the `authorize` hook.
5. The conformance cases that cover each part.
