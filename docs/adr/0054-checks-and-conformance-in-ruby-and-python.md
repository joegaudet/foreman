# 0054: The checks and the conformance runs in Ruby and Python

Status: accepted, 2026-12-04. Milestone M8.

## Context

The registry checks each body with Ajv and the OpenAPI document of `@foreman-ts/protocol`.
The Ruby and Python servers must give the same errors at the same pointers. The gate must run
the conformance cases against the Rails engine and the FastAPI app (ADR 0014), with no network.

## Decision

- **A copy of the schemas.** `data/schemas.json` (gem) and `foreman_fastapi/schemas.json`
  (package) hold the OpenAPI `components.schemas` and the livery JSON Schema. A test in each
  language fails when the copy is not the same as `packages/protocol/json/`.
- **A small checker.** Each language has a checker for the keywords that the schemas use, in
  the order of Ajv, so the first problem and its pointer are the same as in the Node server.
  A pattern matches the whole text, as a JavaScript `RegExp` does. A test fails when the
  schemas use a keyword that the checker does not know.
- **The runners.** `packages/conformance/ruby/lib/foreman_conformance/runner.rb` and
  `packages/conformance/python/foreman_conformance/runner.py` run a case with the rules of the
  TypeScript runner. `rack_call(app)` and `client_call(client)` connect them to a Rack app and
  to a TestClient.
- **In process.** The Rails run sends the requests to the Rails app with `Rack::MockRequest`,
  on SQLite in memory. The FastAPI run uses the TestClient and `SqlStore` on SQLite in memory.
  Each case runs on a new server, and then all cases run on one server.
- **The gate.** The `ruby` step adds the runner test and the specs of the two gems. The
  `python` step adds the tests of the package. The `conformance` step adds the Rails run and
  the FastAPI run.

## Consequences

A change to the OpenAPI document needs a new copy of the schemas in the gem and the package.
