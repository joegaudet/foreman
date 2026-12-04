# 0131: The vault, webhooks and hooks in Ruby and Python

Status: accepted, 2026-12-04. Wave 7b (polyglot). Amended by ADR 0194: a webhook tool gets
`{ session, turn, toolCall, name, arguments }`, as in the Node server.

## Context

ADR 0029 gives the Node server a vault, signed webhooks and hooks. The Ruby gem and the Python
package had none (ADR 0050).

## Decision

- **Vault.** `Vault` has the format of the Node vault: a random data key for each secret,
  AES-256-GCM with a 12-byte IV and the additional data `foreman-vault:v1:<name>`, the data key
  wrapped by the host key (additional data `foreman-vault:data-key`) or by a KMS hook (`wrap`,
  `unwrap`), and the sealed JSON `v`, `alg`, `key`, `iv`, `tag`, `data` in standard base64.
  `resolve` takes `vault:` and `env:` references. A test in each language opens a secret that
  the Node vault sealed (`test/fixtures/vault.json`). Ruby uses OpenSSL. Python adds the
  dependency `cryptography`, because the standard library has no AES.
- **Webhooks.** `Webhooks(allow, secret, allow_http, transport, clock)` sends a POST of JSON
  with `Foreman-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "<t>.<body>">`. It calls only a
  host on the allow list (a name, or `*.` and a domain), only `https:` unless `allow_http`,
  never a URL with user info, and never follows a redirect. The answer must be 2xx JSON of
  1 MiB or less. `verify` refuses a signature older than 300 seconds. The secret is a string;
  the host gets it from the vault. A webhook tool gets `{ toolCall, turn, name, arguments }`.
- **Hooks.** `Hooks` listens to the events of the bridge and sends `{ hook, event }` to each
  enabled hook whose `event` is the event type, `notification.<kind>` or `*`, in the
  background. Errors go to `on_error`.
- **Providers from the vault.** With no `provider_for`, the `provider` resource chooses the
  provider (`anthropic`, `openai`, `openai-compatible`, `ollama`) and the vault resolves its
  `credentialRef`.

## Consequences

The three servers seal and open the same secrets. The allow list stops SSRF by host name only;
a host on the list that resolves to a private address is not refused.
