# 0194: The page size error and the webhook body in Ruby and Python

Status: accepted, 2026-12-04. Wave 7d, server2. It adds to ADR 0131 and ADR 0132. Amended by
ADR 0196: the Node server has the page parameters, and the case is not pending.

## Context

An invalid `page[size]` got the source `{ "parameter": "/page[size]" }` in Ruby and
`{ "parameter": "page[size]" }` in Python, with two different messages. The Node server sends
`session` in the body of a webhook tool. Ruby and Python did not.

## Decision

- The source is `{ "parameter": "page[size]" }`: JSON:API names the query parameter in
  `source.parameter`. The message in both languages is `page[size] must be a whole number from
1 to 1000.`
- The conformance case `list-page-size` checks a page with `links.next` and the 400 answer. The
  Node server has no page parameters yet (ADR 0132), so the case is pending for `node`.
- A webhook tool gets `{ session, turn, toolCall, name, arguments }` in the three servers.
- The conformance suite sends requests to a server and cannot see the webhooks that the server
  sends. So the webhook body has a unit test in Ruby and in Python, and no conformance case.

## Consequences

When the Node server gets the page parameters, remove `list-page-size` from its pending list.
