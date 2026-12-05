# 0052: The FastAPI package

Status: accepted, 2026-12-04. Milestone M8.

## Context

The plan names the PyPI package `foreman-fastapi`: FastAPI, SQLAlchemy, SSE and WebSocket
through Dovetail, and a policy hook. CI uses Python 3.11.

## Decision

- **The same parts as the Ruby core.** `foreman_fastapi` has the protocol constants,
  `parse_event`, the checks (ADR 0054), the resource service, the rate limiter, `Api` (the HTTP
  API with no web framework), `Bridge` and a small Dovetail server (ADR 0053). The rules are
  the same as in the Node server and the gems.
- **One router.** `Foreman(...)` makes the parts and gives `foreman.router`, a FastAPI
  `APIRouter`: the Dovetail routes under `/foreman/dovetail` first, then one route for each
  path under `/foreman`. That route gives the raw path, the query, the headers and the body
  to `Api.handle`. `foreman.app()` gives a FastAPI app with only these routes.
- **Hooks are plain functions.** `authenticate`, `authorize` (the policy hook), `run_turn`,
  `on_answer` and `on_error` are synchronous. The route calls `Api.handle` in the thread pool,
  so a hook and the SQLAlchemy store can block.
- **Dependencies.** `fastapi>=0.115,<1` and `sqlalchemy>=2.0,<3`. The extra `test` adds
  `httpx>=0.27,<1` for the TestClient. The tests use `unittest`, as the reader tests do.

## Consequences

The package has no async hooks and no async database driver. The `python` step needs
`pip install -e 'python/foreman-fastapi[test]'` before the gate.
