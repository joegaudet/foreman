// A Foreman agent on a CLI agent with plain stdio (ADR 0045), as `claude -p`, `codex exec` or
// `gemini -p`. Each turn starts the process, gives the prompt on stdin (or as arguments), and
// streams stdout as the text of the answer. A process that stops with a code that is not 0
// fails the turn, with the end of its stderr. Node only.
import { runAgentTurn } from '@foreman-ts/core'
import type {
  Agent,
  AgentEvent,
  AgentTurn,
  RunOptions,
  TurnInput,
  TurnResult,
} from '@foreman-ts/core'
import type { CommandConfig } from './process'
import { startProcess } from './process'
import { promptOf } from './prompt'

export interface StdioAgentConfig extends CommandConfig {
  name: string
  /**
   * The arguments that give the prompt, after `args`. Without it, the prompt goes to stdin.
   * For example `prompt => ['-p', prompt]`.
   */
  promptArgs?: (prompt: string) => string[]
}

/** A Foreman agent on a CLI agent with plain stdio. */
export class StdioAgent implements Agent {
  readonly name: string
  readonly config: StdioAgentConfig

  constructor(config: StdioAgentConfig) {
    this.name = config.name
    this.config = config
  }

  run(input: TurnInput, options: RunOptions = {}): AsyncGenerator<AgentEvent, TurnResult> {
    const config = this.config
    return runAgentTurn(input, options, {}, async function* (turn: AgentTurn) {
      const prompt = promptOf(input.history)
      const args = [...(config.args ?? []), ...(config.promptArgs ? config.promptArgs(prompt) : [])]
      const { process: child, started } = startProcess({ ...config, args })
      const onAbort = () => child.kill()
      turn.signal.addEventListener('abort', onAbort, { once: true })
      try {
        await started
        if (config.promptArgs) child.child.stdin.end()
        else child.child.stdin.end(prompt)
        child.child.stdout.setEncoding('utf8')
        for await (const text of child.child.stdout) yield* turn.text(String(text))
        const code = await child.exited
        if (code !== 0) {
          const tail = child.stderrTail()
          throw new Error(`The command stopped with the code ${code}${tail ? `: ${tail}` : '.'}`)
        }
      } finally {
        turn.signal.removeEventListener('abort', onAbort)
        child.kill()
      }
    })
  }
}
