# foreman-fastapi

The FastAPI package of [Foreman](https://joegaudet.com/foreman/): the JSON:API of the protocol
on SQLAlchemy, the session events over SSE and WebSocket through Dovetail, and a policy hook.
Not released yet. It needs Python 3.11 or later.

```python
from fastapi import FastAPI
from sqlalchemy import create_engine

from foreman_fastapi import Foreman
from foreman_fastapi.sql_store import SqlStore

store = SqlStore(create_engine("postgresql+psycopg://localhost/app"))
store.create_tables()

foreman = Foreman(
    authenticate=lambda token: users.get(token),  # the principal, or None
    authorize=lambda principal, action, resource: True,  # the policy hook
    store=store,
)
app = FastAPI()
app.include_router(foreman.router)
```

The router has the HTTP API under `/foreman` and the Dovetail routes under
`/foreman/dovetail`: `ws` (WebSocket), and `sse` with `POST sse/{connection}`.

| Hook           |                                                                             |
| -------------- | --------------------------------------------------------------------------- |
| `authenticate` | `authenticate(token)` gives the principal, or None.                         |
| `authorize`    | `authorize(principal, action, resource)` gives True to allow the request.   |
| `run_turn`     | `run_turn(turn, session_id)` starts an agent turn. With no hook, it fails.  |
| `on_answer`    | `on_answer(approval, approved)` gets each answer of an approval.            |
| `on_error`     | `on_error(error)` gets each error that the API does not send to the client. |

The hooks are plain functions. The routes call them in the thread pool.
`foreman.bridge.emit(session_id, event)` sends an event to the room of a session (ADR 0026).
The Dovetail server is a small port of the Dovetail Ruby server (ADR 0053).

## Tests

```bash
pip install -e 'python/foreman-fastapi[test]'
python3 -m unittest discover -s python/foreman-fastapi/tests -t python/foreman-fastapi/tests
PYTHONPATH=packages/conformance/python python3 -m unittest discover -s python/foreman-fastapi/conformance
```

`foreman_fastapi/schemas.json` is a copy of the schemas of `packages/protocol/json`. The README
of `ruby/foreman-harness` shows how to copy it again.
