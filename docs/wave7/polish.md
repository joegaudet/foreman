# Wave 7b: polish

- The Ruby loop uses the pairing rule of `modelHistory` (ADR 0105, ADR 0113): a call with no
  result, a result with no call, and thinking with no signature are left out. No new ADR.
- The Node server history breaks a tie of `createdAt` with the parent of a turn and the
  sequence of the core message id (`<turn>-m<n>`). Ruby and Python list in the order of the
  store rows (`order(:id)`, `order_by(records.c.id)`), so they have no tie. No new ADR.
- The Ruby and Python `Hooks` keep the hook records in a cache, and clear it when a hook
  changes. A token stream does not list the hooks for each token.
- [ADR 0107](../adr/0107-memory-tool-names.md): a registry tool `recall` or `remember` wins
  over the memory tool with that name, and the server reports it to `onError`.
- [ADR 0108](../adr/0108-webhook-address-check.md): a webhook host that resolves to a private,
  loopback or link-local address is refused in Node, Ruby and Python, with an injectable
  resolver and `allowPrivate` for local development.
- [ADR 0109](../adr/0109-form-step-resume-and-user-budgets.md): the form human step in the
  Node server (an approval of the kind `form`); the resume of an approved tool call after a
  restart in Ruby and Python; user budgets wait for a protocol link; the hook cache is per
  process.
