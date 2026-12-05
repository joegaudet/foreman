// The plugin entry for the `workbench` CLI (decision 21, ADR 0058). The workbench CLI loads
// `@foreman-ts/cli/workbench`, reads its default export, and gives `workbench foreman <args>`
// to `run`. The plugin has no dependency on the workbench CLI: the shape below is the contract.
import { Context } from './io'
import type { CliIo } from './io'
import { VERSION, createProgram, runCli } from './program'

/** The version of the plugin contract. A change that breaks the contract adds 1. */
export const WORKBENCH_PLUGIN_VERSION = 1

/** A command of the plugin, for the help of the workbench CLI. */
export interface WorkbenchCommand {
  name: string
  summary: string
}

/** The contract of a workbench plugin, version 1. */
export interface WorkbenchPlugin {
  /** The version of the contract. */
  apiVersion: typeof WORKBENCH_PLUGIN_VERSION
  /** The name of the command in the workbench CLI: `workbench <name>`. */
  name: string
  /** The version of the package. */
  version: string
  /** One sentence for the list of the plugins. */
  summary: string
  /** The commands under `workbench <name>`. */
  commands(): WorkbenchCommand[]
  /**
   * Runs the arguments after `workbench <name>`. It gives the exit code and does not call
   * `process.exit`. Without `io`, it uses the process.
   */
  run(argv: readonly string[], io?: CliIo): Promise<number>
}

export const workbenchPlugin: WorkbenchPlugin = {
  apiVersion: WORKBENCH_PLUGIN_VERSION,
  name: 'foreman',
  version: VERSION,
  summary:
    'Foreman: manage the agent registry, chat with an agent, run evals, and run a dev server or a tool bridge.',
  commands() {
    const program = createProgram(new Context({}))
    return program.commands.map(command => ({
      name: command.name(),
      summary: command.description(),
    }))
  },
  run: (argv, io = {}) => runCli(argv, io),
}

export default workbenchPlugin
