# 0014: The conformance suite and the gate before the servers

Status: accepted, 2026-12-03. Milestone M0.

## Context

The gate has the steps `ruby`, `python` and `conformance`, but the Rails gem and the FastAPI
package come in wave 4, and the Node server in wave 2. No step can be a no-op.

## Decision

- **The case format.** A case is a JSON file: an id, a title, the parts of the protocol that it
  covers, and steps. A step is an HTTP request and an expectation (status, headers, body). The
  matcher compares a subset, with placeholders (`$string`, `$time`, `$absent`,
  `$capture:<name>` and others) and `${name}` for a captured value.
- **The server under test.** The cases use three fixed tokens: `conformance` (valid),
  `conformance-invalid` (refused) and `conformance-limited` (always 429). Each server must
  have a test setup with these tokens.
- **The session events.** Events go over Dovetail, not HTTP. `fixtures/events.json` has valid
  and invalid events with the path of each problem. The `parseEvent` of each language must
  pass it.
- **One matcher, three languages.** `packages/conformance` has the TypeScript runner and a Ruby
  reader (`ruby/`) and a Python reader (`python/`) of the cases, with the same matcher.
  `fixtures/matcher.json` checks the three matchers. Wave 4 uses the readers in the gem and
  the FastAPI package.
- **The steps until the servers exist.** The `ruby` step runs the Ruby reader tests (Minitest,
  no gems), and the `python` step runs the Python reader tests (`unittest`, no packages). The
  `conformance` step checks that each request of each case is an operation of the OpenAPI
  document with that status, that each error body has the status of its code, that
  `parseEvent` passes the event fixture, and that the matcher passes the matcher fixture.
  Waves 2 and 4 add the runs against the servers.
- **The live run.** `pnpm test:live:conformance <url>` runs the cases against a server that
  runs. The gate does not run it.

## Consequences

The cases and the fixtures are the contract of the servers. A server agent adds cases when it
adds behavior to the protocol.
