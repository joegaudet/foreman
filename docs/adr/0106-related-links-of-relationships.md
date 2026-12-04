# 0106: The related links of the relationships

Status: accepted, 2026-12-04. Wave 7b, integrate. It closes the open item of ADR 0142.

## Context

The WarpDrive schemas of `@foreman-ts/ember` use links mode (ADR 0142). WarpDrive then needs a
`links.related` on each relationship, or the related resource in `included`. The Foreman
servers gave only `data`, so a host that put their documents in a WarpDrive store got errors in
development builds.

## Decision

- Each relationship of a resource in an answer of the Node, Rails and FastAPI servers has
  `links.related`: `/foreman/<plural>/{id}/<relationship>`. The link is on each relationship
  that the record has.
- `GET /foreman/<plural>/{id}/<relationship>` gives the related resource (or null) of a to-one
  relationship, and the list of a to-many relationship. The server asks the `authorize` hook to
  read the resource and each related resource. A name that the type does not have gets 404.
- The OpenAPI document has a path for each relationship, and the relationship schemas have
  `links.related`. `RelationshipLinks` is the type of the links. The Ruby and Python copies of
  the schemas are current.
- The conformance case `relationship-links` checks a to-one and a to-many link and their
  paths. All three servers pass it, so `pending.json` does not list it.

## Consequences

A host can put the documents of each server in a WarpDrive store with no `included`. The
read-only relationships that a server does not keep in the record (`session.turns`,
`turn.messages`, `turn.toolCalls`) are not in the documents, so they have no link.
