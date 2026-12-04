# CLI agents

`@foreman-ts/agent-acp` runs CLI agents, as Claude Code, Codex and Gemini CLI, as Foreman
agents. It is for Node only.

```ts
import { AcpAgent, StdioAgent } from '@foreman-ts/agent-acp'

// Over the Agent Client Protocol (ACP). The command is the ACP command of the CLI agent.
const agent = new AcpAgent({ name: 'coder', command: 'my-acp-agent', cwd: '/repo' })

// Over plain stdio: the prompt goes in, the answer comes out.
const claude = new StdioAgent({
  name: 'claude',
  command: 'claude',
  promptArgs: prompt => ['-p', prompt],
})
```

Each turn starts the process. A CLI agent takes one prompt, so the earlier history goes in
front of the last message as a transcript. ACP sessions do not stay open between turns yet.

## ACP

- The adapter sends `initialize`, `session/new` and `session/prompt`, and reads the session
  updates. `agent_message_chunk` gives text. `tool_call` and `tool_call_update` give each
  tool call and its result.
- A `session/request_permission` request goes to the `approve` function of the run. The turn
  goes to `awaitingHuman`, and the chat shows an approval. With no `approve` function, the
  adapter rejects the request.
- The signal sends `session/cancel`. The process stops after `cancelGraceMs` (default 2000 ms).

## Plain stdio

The prompt goes to stdin, or to the arguments of `promptArgs`. Each piece of stdout is text. A
process that stops with a code that is not 0 fails the turn. Plain stdio has no tool calls.

## Run a CLI agent from the chat

Register the agent with the kind `acp` or `stdio`, and give the Node server an `agents`
factory that makes an `AcpAgent` or a `StdioAgent` for it. The tests use fake CLI agents in
child processes. They do not start a real Claude Code, Codex or Gemini CLI.
