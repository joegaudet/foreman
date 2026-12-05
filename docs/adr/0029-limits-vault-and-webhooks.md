# 0029: Rate limits, the vault and webhooks

Status: accepted, 2026-12-04. Milestone M3. It applies ADR 0009 to the Node server.

## Decision

- **Rate limits.** Token buckets: one for each user (120, then 2 each second), one for each
  API key (600, then 10 each second), and one for the registry writes of each user (20, then
  1 each 5 seconds). A request takes one token from each of its buckets. An empty bucket gives
  429 with `Retry-After` in whole seconds, 1 to 86400. `limitsFor(principal)` gives other
  limits to one principal (for example a plan). `RateLimitStore.take(key, rule, now)` is the
  store interface; a Redis or Postgres store must make it atomic.
- **The conformance setup.** The principal of the token `conformance-limited` has an empty
  bucket that gets one token each minute, so each request gets 429.
- **The vault.** Each secret has its own random data key. AES-256-GCM encrypts the secret, with
  a random 12-byte IV and the additional data `foreman-vault:v1:<name>`. The host key (32
  bytes, AES-256-GCM) or the KMS hook of the host (`wrap`, `unwrap`) wraps the data key. A
  sealed value is JSON: `v`, `alg`, `key`, `iv`, `tag`, `data`. `resolve` gives the secret of a
  `vault:` or `env:` reference.
- **Webhooks.** A call is a POST of JSON with the header
  `Foreman-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">`. A receiver
  refuses a signature that is more than 300 seconds old. The server calls only a host on the
  allow list (a name, or `*.` and a domain), only `https:` unless the host allows `http:`,
  never a URL with a user name or a password, and never follows a redirect. An answer must be
  2xx JSON of 1 MiB or less. The secret of the signature is a credential reference in the
  vault.
- **Hooks.** A `hook` resource names a session event: its type, its type and kind
  (`notification.run-done`), or `*`. The server sends `{ hook, event }` to the URL of each
  enabled hook that names the event, with the same signature and allow list.
