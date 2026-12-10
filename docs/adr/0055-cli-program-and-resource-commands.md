# 0055: The CLI program and the resource commands

Status: accepted, 2026-12-04. Milestone M9. Decisions 18, 20 and 21.

## Context

ADR 0008 says that `foreman` has resource commands for the eight registry kinds, and that the
commands talk to a server over the JSON:API. The plan does not say how a command finds the
server, how a user gives the fields of a resource, or how the tests run the program.

## Decision

- **One function.** `runCli(argv, io)` builds the commander program, runs one command line,
  and gives the exit code. It never calls `process.exit`. `io` (`CliIo`) holds the `fetch`, the
  stdout and stderr writers, stdin, the environment, the folder of relative paths, the `listen`
  of `dev`, a `stopped()` promise for the long commands, and the module loader. Each one has a
  default on the process. The binary (`dist/bin.js`) is `process.exitCode = await runCli(argv)`.
  The tests run the program in process against the real `createForemanServer` (its `fetch`, no
  port).
- **The server and the token.** The global flags `--server <url>` and `--token <token>` come
  first, then `FOREMAN_URL` and `FOREMAN_TOKEN`. The default URL is `http://localhost:4000`, the
  port of `foreman dev`. The flag is `--server`, not `--url`, because a hook and an MCP server
  have a `url` attribute, and commander gives a global option the value of a subcommand option
  with the same name. Each request has `Authorization: Bearer`, `Foreman-Version: 1` and the
  JSON:API media type.
- **The client.** `ForemanApi` does `list`, `get`, `find`, `create`, `update` and `remove`. A
  non-2xx answer throws `ApiError` with the status, the code and the JSON:API errors; the CLI
  shows `foreman: <status> <code>: <detail> (<pointer>)` and exits with 1. `find(type, ref)`
  reads the id first, then the name, so each command takes a name or an id.
- **The commands.** `foreman <kind> add|list|show|remove` for `tool`, `rule`, `skill`, `agent`,
  `provider`, `mcp` (`mcp-server`), `hook` and `livery`. `remove` has the alias `rm`.
- **Flags from the protocol.** The flags of `add` come from the JSON Schema of each writable
  attribute in `RESOURCES` (`@foreman-ts/protocol`): a string is `--<attr> <value>` (with the
  enum as choices), a boolean is `--<attr>` and `--no-<attr>`, a list of strings is a flag that
  a user gives again for each value, a list of objects takes JSON for each item, and an object
  takes JSON. The name is the first argument. `@<path>` reads a string from a file, or JSON or
  YAML for a JSON value. Each writable relationship is a flag that takes a name or an id
  (`--provider local`, `--skills a --skills b`). A new attribute in the protocol gets a flag
  with no change to the CLI.
- **Entries.** An entry is a resource as a user writes it: the attributes, and each
  relationship as a name or an id. `add --file` reads an entry from JSON or YAML, a skill from a
  `SKILL.md` file (the codec of `@foreman-ts/skills`), and a livery from a livery file (a file
  with no `document` field is the document). An entry with `file` reads its other fields from
  that file. An unknown field is an error.
- **Output.** `list` writes a table (name, id, and some attributes of the kind) or `--json`.
  `show` writes JSON, or YAML with `--yaml`.

## Consequences

A change to a resource in the protocol changes the flags of `add` at once. The CLI has no
`update` command: `apply` changes a resource. The chat needs the id of the user (see ADR 0057),
because the protocol has no route that gives the principal of a token.
