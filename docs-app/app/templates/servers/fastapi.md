# FastAPI

`foreman-fastapi` is the FastAPI package of Foreman. It has the JSON:API on SQLAlchemy, the
session events over SSE and WebSocket through a small Dovetail server, and a policy hook. It
needs Python 3.11 or later. It is not on PyPI yet.

```python
from fastapi import FastAPI
from sqlalchemy import create_engine

from foreman_fastapi import Foreman
from foreman_fastapi.sql_store import SqlStore

store = SqlStore(create_engine("postgresql+psycopg://localhost/app"))
store.create_tables()

foreman = Foreman(
    authenticate=lambda token: users.get(token),  # the principal, or None
    authorize=lambda principal, action, resource: True,
    store=store,
)
app = FastAPI()
app.include_router(foreman.router)
```

The router has the HTTP API under `/foreman` and the Dovetail routes under
`/foreman/dovetail`: `ws` (WebSocket), and `sse` with `POST sse/{connection}`.

| Hook           | What it does                                                                     |
| -------------- | -------------------------------------------------------------------------------- |
| `authenticate` | `authenticate(token)` gives the principal, or None.                              |
| `authorize`    | `authorize(principal, action, resource)` gives True to allow the request.        |
| `run_turn`     | `run_turn(turn, session_id)` starts an agent turn. With no hook, it fails.       |
| `on_answer`    | `on_answer(approval, approved)` gets each answer of an approval.                 |
| `on_error`     | `on_error(error)` gets each error that the API does not send to the client.      |
| `tracer`       | An OpenTelemetry tracer, as `opentelemetry.trace.get_tracer("foreman-fastapi")`. |

The hooks are plain functions, and the routes call them in the thread pool.
`foreman.bridge.emit(session_id, event)` sends an event to the room of a session.

## Not done

Python has no agent loop: `run_turn` is a host hook. The Dovetail server has no notifications
and runs in one process. There are no machines, no stop, no webhook tools, no hooks, no vault
and no budgets.

The package passes the conformance suite in process. See [the protocol](protocol.md).
