# The CLI

`@foreman-ts/cli` is the `foreman` binary. It registers and manages the resources of the
registry, applies a config file, chats with an agent in the terminal, runs a local dev server,
and runs a tool bridge on a developer machine. It is also a plugin of the `workbench` CLI.

```bash
npm install --global @foreman-ts/cli
```

## The server and the token

| Flag             | Environment     | Default                 |
| ---------------- | --------------- | ----------------------- |
| `--server <url>` | `FOREMAN_URL`   | `http://localhost:4000` |
| `--token <tok>`  | `FOREMAN_TOKEN` | none                    |

The flags come first.

## The registry

Each kind has `add`, `list`, `show` and `remove`: `tool`, `rule`, `skill`, `agent`, `provider`,
`mcp`, `hook` and `livery`.

```bash
foreman provider add anthropic --kind anthropic --credential-ref vault:anthropic
foreman tool add read_file --execution bridge --approval auto --input-schema @schema.json
foreman agent add Helper --kind loop --model claude-sonnet-4-5 --provider anthropic --tools read_file
foreman skill add --file skills/release-notes/SKILL.md
foreman tool list
foreman agent show Helper --yaml
foreman rule remove style
```

The flags of `add` come from the protocol: `foreman <kind> add --help` shows them. `@<path>`
reads a value from a file. A relationship takes a name or an id.

## Apply a config file

`foreman apply -f foreman.config.ts` registers many resources from one file. The file can be
`.ts`, `.js`, `.mjs`, `.json`, `.yaml` or `.yml`.

```ts
import type { ForemanConfig } from '@foreman-ts/cli'

export default {
  providers: [{ name: 'local', kind: 'ollama', baseUrl: 'http://localhost:11434' }],
  tools: [{ name: 'read_file', execution: 'bridge', approval: 'auto' }],
  skills: [{ file: 'skills/release-notes/SKILL.md' }],
  agents: [
    { name: 'Helper', kind: 'loop', model: 'llama3', provider: 'local', tools: ['read_file'] },
  ],
} satisfies ForemanConfig
```

A resource is the same resource when it has the same kind and name. Apply creates, updates, or
does not touch each one. It does not delete resources that the file does not have. A second run
with the same file changes nothing.

## Chat

```bash
FOREMAN_USER=joe foreman chat --agent Helper
foreman chat --user joe --message "Write the release notes."
```

The chat streams the agent turn and asks you to approve or deny each tool call that needs an
approval. Type `/exit` to stop. The chat shows text only, and has no stop.

## The dev server

```bash
foreman dev --port 4000 -f foreman.config.ts --module foreman.server.mjs
```

The dev server keeps the resources in memory and accepts one token (`--token`, then
`FOREMAN_TOKEN`, then `dev`). With no module, an echo agent answers each turn. The module gives
more options of the server, for example `agents`.

## The tool bridge

```bash
foreman bridge --module tools.mjs --register
```

A tool with `execution: 'bridge'` runs on the machine of the developer. See
[tool execution](../features/tool-execution.md).

## In code

`runCli(argv, io)` runs one command line and gives the exit code. `io` can hold `fetch`,
`stdout`, `stderr`, `stdin`, `env` and `cwd`, so a test can run the CLI in process.
`@foreman-ts/cli/workbench` is the plugin of the `workbench` CLI (contract version 1). The plugin
shape is a proposal until the `workbench` CLI agrees it.
