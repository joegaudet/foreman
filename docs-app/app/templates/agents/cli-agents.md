# CLI agents

`@foreman-ts/agent-acp` runs CLI agents, as Claude Code, Codex and Gemini CLI, as Foreman
agents. `AcpAgent` talks the Agent Client Protocol (ACP). `StdioAgent` sends a prompt to a
plain command and reads its output. Both start a process, so they run in Node. Both pass the
agent contract suite.

```ts
import { AcpAgent, StdioAgent } from '@foreman-ts/agent-acp'

const agent = new AcpAgent({
  name: 'claude-code',
  command: 'npx',
  args: ['-y', '@zed-industries/claude-code-acp'],
  cwd: '/repo',
  keepSession: true,
})
// When the Foreman session ends:
agent.close()

const claude = new StdioAgent({
  name: 'claude',
  command: 'claude',
  promptArgs: prompt => ['-p', prompt],
})
```

The command of an ACP agent is in the documentation of that agent. For example, Gemini CLI
runs ACP with `gemini --experimental-acp`.

| Option                          | Agent | Default | What it does                                                         |
| ------------------------------- | ----- | ------- | -------------------------------------------------------------------- |
| `command`, `args`, `env`, `cwd` | Both  | None    | The process.                                                         |
| `stderr`                        | Both  | None    | Gets each piece of stderr.                                           |
| `mcpServers`                    | ACP   | `[]`    | The MCP servers of the session.                                      |
| `keepSession`                   | ACP   | `false` | Keeps the process and the session open between turns.                |
| `cancelGraceMs`                 | ACP   | 2000    | The wait after `session/cancel` before the process stops.            |
| `promptArgs`                    | Stdio | None    | Gives the prompt as arguments. Without it, the prompt goes to stdin. |

A CLI agent takes one prompt. So a new session gets the earlier history in front of the last
message, as a transcript.

## ACP

- The adapter sends `initialize`, `session/new` (with `cwd` and `mcpServers`) and
  `session/prompt`. `agent_message_chunk` gives text. `tool_call` and `tool_call_update` give
  each tool call and its result.
- A `session/request_permission` request goes to the `approve` function of the run. The turn
  goes to `awaitingHuman`, and the chat shows an approval. The answer selects an allow option
  or a reject option. With no `approve` function, the adapter rejects the request.
- The signal sends `session/cancel` and closes the session.
- An error of the prompt request, a `refusal`, and a process that stops fail the turn, with
  the end of stderr. They also close the session.

## Sessions

By default, each turn starts the process, makes a session with the transcript, and stops the
process after the turn.

With `keepSession: true`, the process and the session stay open after a turn that ends well.
The next turn sends only the last user message on the same session, so the CLI agent keeps
its own state. One `AcpAgent` has one session and runs one turn at a time. So make one
`AcpAgent` for each Foreman session, and call `close()` when that session ends. A stop or an
error closes the session, and the next turn starts a new process.

## Plain stdio

Each piece of stdout is text. A process that stops with a code that is not 0 fails the turn
with the end of its stderr. The signal stops the process. Plain stdio has no tool calls.

## Run a CLI agent from the chat

Register the agent with the kind `acp` or `stdio`. Give the `agents` factory of the
[Node server](../servers/node.md) a function that makes an `AcpAgent` or a `StdioAgent` for
it.
