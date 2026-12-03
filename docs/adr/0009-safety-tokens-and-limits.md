# 0009: Safety, token economy and rate limits

Status: accepted, 2026-12-03. Decisions 24, 26 and 27. The user asked to "follow standard
practice security to rate limit and keep tokens down, use normal compression strategies."

## Decision

- **Approvals.** Each tool has a policy: auto, ask or deny, with argument rules. "Ask" makes a
  human-in-the-loop step.
- **Auth.** Host hooks: `getToken()` on the client and `authorize(principal, action, resource)`
  on the server. An optional Benchdog Authz adapter.
- **Budgets.** Token and cost budgets per session and per user, a maximum number of steps, and
  timeouts.
- **Vault.** Provider keys and tool secrets are encrypted at rest (AES-256-GCM with a host key,
  or a host KMS hook). The server never sends a secret to a client.
- **Input.** `parseEvent` checks every event at the boundary. Webhook calls are signed (HMAC)
  and have an allow list against SSRF. Tool results are data, not instructions, and the
  context builder marks them so.
- **Token economy.** A stable prefix order (system, rules, skill index, tools) with cache
  breakpoints; rolling summaries when the thread passes a threshold (the full history stays in
  the database); tool output above a limit is trimmed and keeps a handle that the agent can
  fetch; retrieval memory over pgvector, and Scribe when installed.
- **Rate limits.** Token buckets per user and per API key, with 429 and `Retry-After`; backoff
  on provider 429; stricter limits on registry writes; stores in memory, Redis or Postgres.
