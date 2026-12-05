# 0171: `foreman whoami` and the user of the chat

Status: accepted, 2026-12-04. Wave 7b, cli. Changes ADR 0057.

## Context

A user turn needs `authorId` equal to the principal (ADR 0027). ADR 0057 asked for `--user`
or `FOREMAN_USER`, because the protocol had no route that gives the principal of a token.
ADR 0101 adds `GET /foreman/whoami`.

## Decision

- `ForemanApi.whoami()` sends `GET /foreman/whoami` and gives the `id` of the principal.
- `foreman whoami` writes that id.
- The user of `foreman chat` is `--user`, then `FOREMAN_USER`, then `whoami`. `--user` is not
  necessary now.

## Consequences

A token is enough to chat. `--user` and `FOREMAN_USER` stay for a server that has no `whoami`
route.
