# FastAPI

`foreman-fastapi` is the FastAPI package of Foreman. It has the JSON:API on SQLAlchemy, the
session events over SSE and WebSocket through a small Dovetail server, a policy hook, and an
agent runtime. It needs Python 3.11 or later. It is on PyPI: `pip install foreman-fastapi`.

```python
from fastapi import FastAPI
from sqlalchemy import create_engine

from foreman_fastapi import Foreman, Vault, Webhooks
from foreman_fastapi.sql_store import SqlStore

store = SqlStore(create_engine("postgresql+psycopg://localhost/app"))
store.create_tables()

foreman = Foreman(
    authenticate=lambda token: users.get(token),  # the principal, or None
    authorize=lambda principal, action, resource: True,
    store=store,
    vault=Vault(key=host_key),  # 32 bytes
    webhooks=Webhooks(["tools.example.com"], webhook_secret),
    tools={"add": lambda arguments: arguments["a"] + arguments["b"]},
)
app = FastAPI()
app.include_router(foreman.router)
```

The router has the HTTP API under `/foreman` and the Dovetail routes under
`/foreman/dovetail`: `ws` (WebSocket), `sse` with `POST sse/{connection}`, and `notifications`
with `POST notifications/read-all`. `SqlStore.create_tables()` makes the records table and the
`foreman_links` table (one row for each related id, for the filters of the lists).

## The options

| Option                 | What it does                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `authenticate`         | `authenticate(token)` gives the principal, or None.                                           |
| `authorize`            | `authorize(principal, action, resource)` gives True to allow the request.                     |
| `provider_for`         | `provider_for(agent, provider_record)` gives the provider of an agent for the runtime.        |
| `vault`                | A `Vault`. With no `provider_for`, the provider record and its `credentialRef` choose.        |
| `tools`                | `{name: callable(arguments)}` for the tools with `execution: server`.                         |
| `webhooks`             | A `Webhooks` client for the webhook tools and the hooks of the registry.                      |
| `prices`               | `{model: {"input", "output", "cacheRead", "cacheWrite"}}`, in USD for each million tokens.    |
| `max_steps`            | The most model calls in one turn. Default 20.                                                 |
| `content_store`        | The store of the attachment bytes (`get`, `put`, `delete`). Default: memory, for one process. |
| `max_attachment_bytes` | The largest attachment. Default 10 MiB.                                                       |
| `dovetail`             | More options of the Dovetail server, as `limits` and `broker`.                                |
| `run_turn`             | `run_turn(turn, session_id)` replaces the runtime.                                            |
| `on_answer`            | `on_answer(approval, approved)` gets each answer of an approval.                              |
| `on_error`             | `on_error(error)` gets each error that the API does not send to the client.                   |
| `tracer`               | An OpenTelemetry tracer, as `opentelemetry.trace.get_tracer("foreman-fastapi")`.              |

The hooks are plain functions, and the routes call them in the thread pool.
`foreman.bridge.emit(session_id, event)` sends an event to the room of a session.

## The runtime

With no `run_turn` hook, and with `provider_for` or `vault`, the runtime runs the agent turns in
the background. It has the session, turn and tool-call machines and the model loop. It has the
same rules as the [Node server](node.md): stop, `session-busy` (409), multi-agent turns,
approvals with `tool.resume`, and the budgets of the session (429 `budget-exceeded`). The model
loop gives the model the full history of the session.

`AnthropicProvider` (the Messages API) and `OpenAIProvider` (Chat Completions, also for
OpenAI-compatible servers and Ollama) speak HTTP. Each takes `api_key` and `base_url`. A provider
of your own has `chat(request, cancel, on_text)`. It gives `{"parts", "stopReason", "usage"}`.

The tracer gets the spans `invoke_agent <agent>`, `chat <model>` and `execute_tool <tool>`.

## The vault, webhooks and hooks

The vault seals and opens the same secrets as the vault of the Node server. `resolve` takes
`vault:` and `env:` references. A webhook call is a signed POST (`Foreman-Signature`) to a host
on the allow list. A `hook` resource gets `{ hook, event }` for each session event of its type.
See [tool execution](../features/tool-execution.md) and [safety](../features/safety.md).

## Lists and attachments

A list takes `page[size]` (1 to 1000) and `page[after]`. When more records exist, the answer has
`links.next`. A list with no page parameters gives each record. The filters run in SQL on the
`foreman_links` table.

`POST /foreman/attachments/{id}/content` takes the bytes of an attachment. Give a
`content_store` on your file storage for more than one process.

## More than one process

The Dovetail server keeps the notifications of each user. For servers in more than one process,
give a broker. `PostgresBroker` sends the room messages to the other processes with `LISTEN` and
`NOTIFY`:

```python
import psycopg

from foreman_fastapi.dovetail import PostgresBroker

broker = PostgresBroker(lambda: psycopg.connect(url, autocommit=True))
foreman = Foreman(authenticate=authenticate, store=store, dovetail={"broker": broker})
```

Postgres refuses a `NOTIFY` payload of 8000 bytes or more, so a large room message does not get
to the other processes.

## Not done

After a restart, a turn that waited for an approval does not go on: the resources keep their
states.

The package passes the conformance suite in process. See [the protocol](protocol.md).
