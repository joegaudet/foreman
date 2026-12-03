# @foreman-ts/conformance

The server conformance suite of Foreman. The cases are HTTP requests and JSON fixtures, so the
Node, Ruby and Python servers run the same cases.

- `cases/*.json`: one case for each file.
- `fixtures/events.json`: valid and invalid session events. The `parseEvent` of each language
  must accept each valid event as it is, and refuse each invalid input at its path.
- `fixtures/matcher.json`: the rules of the matcher, for the three runners.
- `src/`: the TypeScript runner. `ruby/` and `python/`: the readers of the cases and the
  matchers for the Rails gem and the FastAPI package.

## Run it against a server

```bash
pnpm test:live:conformance http://localhost:4000
```

### The server under test

The server must:

- accept the token `conformance` (the cases send `Authorization: Bearer conformance`);
- refuse the token `conformance-invalid` with 401;
- answer each request with the token `conformance-limited` with 429 and `Retry-After`;
- start with no session that has the id `conformance-missing`.

## The format of a case

```json
{
  "id": "session-create",
  "title": "A new session is idle, and a client can read it",
  "covers": ["resources"],
  "steps": [
    {
      "request": {
        "method": "POST",
        "path": "/foreman/sessions",
        "body": { "data": { "type": "session", "attributes": { "mode": "strict" } } }
      },
      "expect": { "status": 201, "body": { "data": { "id": "$capture:session" } } }
    },
    {
      "request": { "method": "GET", "path": "/foreman/sessions/${session}" },
      "expect": { "status": 200, "body": { "data": { "id": "${session}" } } }
    }
  ]
}
```

- `covers`: one or more of `version`, `auth`, `errors`, `rate-limits`, `resources`.
- `request.auth`: `valid` (the default), `none`, `invalid` or `limited`.
- The runner sends `Accept` and `Content-Type: application/vnd.api+json` and
  `Foreman-Version: 1`. `request.headers` replaces them.

## The matcher

- An object matches when each field of the expectation matches. The answer can have more.
- A list matches when it has the same length and each item matches.
- Other values must be equal, and of the same kind (`true` is not `1`).
- `$any`, `$string`, `$number`, `$digits`, `$time` (ISO 8601) and `$prefix:<text>` match a
  kind of value. `$absent` says that the field must not be there.
- `$capture:<name>` matches a string or a number, and keeps it. `${name}` in a later string is
  the kept value. `$$` is a literal `$`.
