# 0108: The address check of webhook calls

Status: accepted, 2026-12-04. Wave 7b, polish. It adds to ADR 0009 and ADR 0029.

## Context

The webhook clients of Node, Ruby and Python check only the host name against the allow list.
A name on the list can resolve to a private, loopback or link-local address, for example after
a change of its DNS record. Then a webhook tool or a hook can call a service inside the
network of the server (SSRF), as the metadata service at `169.254.169.254`.

## Decision

- Before each call, the client resolves the host of the URL and refuses the call when one of
  the addresses is in these ranges: `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`,
  `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`, `::/128`, `::1/128`,
  `fc00::/7` and `fe80::/10`. An IPv4-mapped IPv6 address counts as its IPv4 address. An IP
  address in the URL gets the same check.
- A host that does not resolve is refused too (`The host <host> does not resolve.`).
- The resolver is an option, so the tests give a fake one: `lookup` (Node, in `WebhookCall`
  and `WebhookSettings`), `resolver:` (Ruby) and `resolver=` (Python). The default uses the
  DNS of the system.
- `allowPrivate` (Node) and `allow_private` (Ruby, Python), default false, turn the check off
  for local development, as a webhook on `localhost`.
- Node exports `isPrivateAddress` and the type `WebhookLookup`.

## Consequences

The check resolves the host, and the transport resolves it again. A DNS answer that changes
between the two (DNS rebinding) is not seen. To close that gap, a later change can connect to
the checked address (Ruby `Net::HTTP#ipaddr=`, a `lookup` of an undici agent in Node). The
code marks it with a `shortcut:` comment.

The `foreman dev` config of the CLI does not pass `allowPrivate` yet. With a webhook on
`localhost`, that config gets an error until the CLI adds the field.
