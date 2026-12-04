# The protocol

The Node server, the Rails engine, the FastAPI package and the clients use one protocol. The
source is `@foreman-ts/protocol`. The full text is
[docs/protocol.md](https://github.com/joegaudet/foreman/blob/main/docs/protocol.md).

## Two channels

- **HTTP.** JSON:API resources under `/foreman`, with the media type
  `application/vnd.api+json`. `openapiDocument()` gives the OpenAPI 3.1 document.
- **Dovetail.** The session events, in the room `session:<id>`.

## The resources

`session`, `turn`, `message`, `tool-call`, `tool`, `rule`, `skill`, `agent`, `provider`,
`mcp-server`, `hook`, `livery`, `approval` and `budget`. Some attributes are read-only: only the
server sets them, and a create or an update that sets one gets 422.

## The session events

Each event has `v` (1), `session`, `seq` and `at`, and a `type`:

| Type           | Sender | What it is                                          |
| -------------- | ------ | --------------------------------------------------- |
| `token.delta`  | server | Text that the model streams into a message.         |
| `machine`      | server | An event of the session, turn or tool-call machine. |
| `tool.call`    | server | The server asks a client to run a tool.             |
| `tool.result`  | client | The result of a client tool.                        |
| `presence`     | server | The members and the holder of the turn.             |
| `notification` | server | `run-done`, `approval-needed` or `error`.           |
| `error`        | server | An error of the stream.                             |

`parseEvent(input, { from })` is the trust boundary. Each server, client and transport calls it
on each event that arrives.

## Versions and errors

A client sends the versions that it supports in `Foreman-Version`. `GET /foreman/version` gives
`{ "versions": [1] }` and needs no token. Each error is a JSON:API error document with a `code`:
`bad-request`, `unsupported-version`, `unauthenticated`, `forbidden`, `not-found`, `conflict`,
`unsupported-media-type`, `invalid`, `rate-limited` or `budget-exceeded`.

## The conformance suite

`@foreman-ts/conformance` has the cases as JSON files: HTTP requests with matchers. The Node,
Ruby and Python runners read the same files. Run them against your server:

```bash
pnpm test:live:conformance http://localhost:4000
```

The server under test accepts the token `conformance`, refuses `conformance-invalid`, and gives
429 to each request with the token `conformance-limited`.
