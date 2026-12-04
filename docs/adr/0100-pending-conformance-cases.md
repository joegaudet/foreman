# 0100: Pending conformance cases and poll steps

Status: accepted, 2026-12-04. Wave 7a.

## Context

Wave 7a adds the contract of the remaining features to the protocol, and a conformance case
for each one. The servers (Node, Rails, FastAPI) do not implement the features yet. Other
agents implement them in wave 7b. The gate step `conformance` runs every case against each
server, so the new cases make the gate fail.

The runner has no way for a server to say which cases it supports. The Rails and FastAPI
conformance tests call the reader with no arguments (`ForemanConformance.cases`,
`foreman_conformance.cases()`), and the 7a agent does not change those tests.

Some new cases need work that the server does after its answer: an agent turn runs after
`POST /foreman/turns` gives 201. A case cannot know when that work is done.

## Decision

- **`pending.json`** in `packages/conformance` has one list of case ids for each server:
  `node`, `rails` and `fastapi`. A server does not run the cases of its list. The list is not
  a skip in a test suite: each pending case is in the suite, and the structural check runs on
  it.
- The three readers have the same functions:
  - `loadAllCases` / `all_cases`: every case. The structural checks use it.
  - `casesFor(server)` / `cases_for(server)`: every case that is not in the list of `server`.
    The Node suite uses it.
  - `loadCases` / `cases`: every case that no server has in its list. The Rails and FastAPI
    tests use it until their agents change them to `cases_for`.
- A unit test in each language checks that each pending id is the id of a case.
- When an agent makes a server pass a case, it removes the id from the list of that server in
  the same commit. When all lists are empty, the file stays, with empty lists.
- **`fixtures/events-next.json`** has the event rows that the Ruby and Python `parse_event`
  do not know yet (`tool.resume`, and an event with no `at`). The TypeScript suite checks it.
  The polyglot agent moves its rows into `fixtures/events.json` when Ruby and Python accept
  them.
- **Poll steps.** A step can have `"poll": true`. The runner sends it again, with a pause of
  50 ms, until the status, the body and the headers match, 100 times at most (5 s). It
  reports the last failure.
- **The server under test runs scripted agents.** An agent with `config.conformance` runs a
  script, not a model (README of the package): `wait`, `reply` or `ask`.

## Consequences

The gate stays green while the servers catch up, and each server agent has an exact list of
the cases to make pass. A case that passes on a server, but stays in the list of that server,
is not noticed. The server agents must remove the ids.
