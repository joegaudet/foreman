// `foreman eval <module>`: runs the eval cases of a module with `runEval` of @foreman-ts/evals
// (ADR 0116, ADR 0173). The module is JavaScript, because a config has provider objects. Its
// default export is the config, or a function that gives it.
import type { Command } from 'commander'
import { formatReport, runEval } from '@foreman-ts/evals'
import type { EvalConfig } from '@foreman-ts/evals'
import { isObject } from './api'
import { CliError, CliExit } from './io'
import type { Context } from './io'

/**
 * True when the value has the shape of an eval config. The CLI cannot check the types of the
 * provider or the agent of a JavaScript module; `runEval` checks each case and check spec.
 */
function isEvalConfig(value: unknown): value is EvalConfig {
  if (!isObject(value) || !Array.isArray(value['cases'])) return false
  if (value['agent'] !== undefined) return true
  return isObject(value['provider']) && typeof value['model'] === 'string'
}

/** Adds `eval` to the program. */
export function evalCommand(context: Context, program: Command): void {
  program
    .command('eval')
    .description(
      'Run the eval cases of a module and show the report. The exit code is 1 when a check fails.',
    )
    .argument('<module>', 'A module whose default export gives the eval config of runEval.')
    .action(async (file: string) => {
      const path = context.path(file)
      const config = await context.loadModule(path)
      if (!isEvalConfig(config))
        throw new CliError(
          `The module ${path} must give an eval config: cases, and an agent or a provider and a model.`,
        )
      const report = await runEval(config)
      context.out(formatReport(report))
      if (!report.pass) throw new CliExit(1)
    })
}
