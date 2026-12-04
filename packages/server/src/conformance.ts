// The scripted agents of the server under test (packages/conformance/README.md). An agent with
// `config.conformance` runs a script, not a model: `wait`, `reply` or `ask`. A host that runs
// the conformance suite gives `conformanceTurn` as `runTurn`, and `CONFORMANCE_TOOLS` as `tools`.
import type { JsonValue } from '@foreman-ts/protocol'
import type { RunTurn, ServerTool } from './runtime'

/** The tool that the `ask` script calls. With an approval, it gives `"ok"`. */
export const CONFORMANCE_TOOLS: Readonly<Record<string, ServerTool>> = Object.freeze({
  'conformance-ask': () => 'ok',
})

/** Runs the script of `config.conformance`. An agent with no script fails its turn. */
export const conformanceTurn: RunTurn = async run => {
  const script: JsonValue | undefined = run.agent.attributes.config['conformance']
  switch (script) {
    case 'wait':
      await new Promise<void>(resolve => {
        if (run.signal.aborted) resolve()
        run.signal.addEventListener('abort', () => resolve(), { once: true })
      })
      return
    case 'reply':
      await run.thinking('conformance', 'conformance')
      await run.text('ok')
      return
    case 'ask': {
      const outcome = await run.callTool({ name: 'conformance-ask', arguments: {} })
      if (!outcome.ok) throw new Error(outcome.error)
      return
    }
    default:
      throw new Error(`The agent ${run.agent.attributes.name} has no conformance script.`)
  }
}
