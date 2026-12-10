# @foreman-ts/agent-acp

Foreman agents on CLI agents (ADR 0004, ADR 0045): Claude Code, Codex, Gemini CLI and other
agents that you run as a command. Node only.

```ts
import { AcpAgent, StdioAgent } from '@foreman-ts/agent-acp'

// Over the Agent Client Protocol (ACP), with @agentclientprotocol/sdk. The command is the ACP
// command of the CLI agent: see the documentation of that agent.
const agent = new AcpAgent({ name: 'coder', command: 'my-acp-agent', cwd: '/repo' })

// Over plain stdio: the prompt goes in, the answer comes out.
const claude = new StdioAgent({
  name: 'claude',
  command: 'claude',
  promptArgs: prompt => ['-p', prompt],
})
```

Each turn starts the process. A CLI agent takes one prompt, so the earlier history goes in
front of the last message as a transcript. With `keepSession: true`, `AcpAgent` keeps its
process and session open between turns (ADR 0153, ADR 0157).

## ACP

- The adapter sends `initialize`, `session/new` (with `cwd` and `mcpServers`) and
  `session/prompt`, and reads the session updates: `agent_message_chunk` gives text,
  `tool_call` and `tool_call_update` give each tool call and its result.
- **Permissions.** A `session/request_permission` request goes to the `approve` function of
  the run. The turn goes to `awaitingHuman`, and the answer selects an allow option or a reject
  option. With no `approve` function, the adapter rejects.
- **Session.** By default, each turn starts the process, makes a session, and stops the
  process after the turn. With `keepSession: true`, the next turns use the same session and
  send only the last user message. Then make one `AcpAgent` for each Foreman session, and call
  `agent.close()` when that session ends. One `AcpAgent` has one session and runs one turn at a
  time. `perSession` is true with `keepSession`, so the Node server does this for you: it
  keeps one agent for each session and closes it with the session (ADR 0195).
- **Stop.** The signal sends `session/cancel` and closes the session. The process stops after
  `cancelGraceMs` (default 2000 ms). An error also closes the session. The next turn then
  starts a new process.
- **Errors.** An error of the prompt request, a `refusal`, and a process that stops fail the
  turn, with the end of stderr.

## Plain stdio

The prompt goes to stdin, or to the arguments of `promptArgs`. Each piece of stdout is text. A
process that stops with a code that is not 0 fails the turn with the end of its stderr. The
signal stops the process. Plain stdio has no tool calls.

The tests run fake CLI agents in child processes (`tests/fixtures/`): an ACP agent on the agent
side of the same SDK, and a plain stdio agent. They do not start a real Claude Code, Codex or
Gemini CLI.
