// `foreman dev`: a local Foreman dev server from @foreman-ts/server. It keeps the resources in
// memory, accepts one token, and runs until SIGINT or SIGTERM. With no module, an echo agent
// runs each agent turn, so a person can try the CLI and the chat with no model and no key.
import { pathToFileURL } from 'node:url'
import type { Command } from 'commander'
import { Vault, createForemanServer, listen } from '@foreman-ts/server'
import type {
  AgentFactory,
  Authorize,
  ForemanServerOptions,
  RunTurn,
  ServerTool,
} from '@foreman-ts/server'
import { ForemanApi, isObject } from './api'
import { applyConfig, loadConfig } from './apply'
import { dirname } from 'node:path'
import { messageOf } from './entries'
import { CliError } from './io'
import type { Context, ServerSettings } from './io'

/** The options that a `--module` can give to the dev server. */
export type DevModuleOptions = Pick<
  ForemanServerOptions,
  'agents' | 'runTurn' | 'tools' | 'authorize' | 'vault' | 'webhooks' | 'clientToolTimeoutMs'
>

/** The echo agent: it answers with the text of the last user message. */
export const echoTurn: RunTurn = async run => {
  const last = [...run.history].reverse().find(message => message.attributes.role === 'user')
  const text = (last?.attributes.parts ?? [])
    .flatMap(part => (part.type === 'text' ? [part.text] : []))
    .join('\n')
  await run.text(`Echo: ${text}`)
}

/**
 * True when the value is a function. A module is JavaScript: the CLI can check that a value is a
 * function, but not its signature. The type of `T` is the contract of the module (ADR 0057).
 */
function functionOf<T extends (...args: never[]) => unknown>(value: unknown): value is T {
  return typeof value === 'function'
}

/**
 * The server options of a module. The default export is an object, or a function that gives
 * one. The CLI checks the shape of each known key.
 */
export function devModuleOptions(value: unknown, path: string): DevModuleOptions {
  if (!isObject(value)) throw new CliError(`The module ${path} must export an object of options.`)
  const options: DevModuleOptions = {}
  const fail = (key: string, what: string) =>
    new CliError(`The ${key} of the module ${path} must be ${what}.`)
  const { agents, runTurn, tools, authorize, vault, webhooks, clientToolTimeoutMs } = value
  if (agents !== undefined) {
    if (!functionOf<AgentFactory>(agents)) throw fail('agents', 'a function')
    options.agents = agents
  }
  if (runTurn !== undefined) {
    if (!functionOf<RunTurn>(runTurn)) throw fail('runTurn', 'a function')
    options.runTurn = runTurn
  }
  if (authorize !== undefined) {
    if (!functionOf<Authorize>(authorize)) throw fail('authorize', 'a function')
    options.authorize = authorize
  }
  if (tools !== undefined) {
    if (!isObject(tools)) throw fail('tools', 'an object of functions')
    const handlers: Record<string, ServerTool> = {}
    for (const [name, handler] of Object.entries(tools)) {
      if (!functionOf<ServerTool>(handler)) throw fail(`tools.${name}`, 'a function')
      handlers[name] = handler
    }
    options.tools = handlers
  }
  if (vault !== undefined) {
    if (!(vault instanceof Vault)) throw fail('vault', 'a Vault of @foreman-ts/server')
    options.vault = vault
  }
  if (webhooks !== undefined) {
    if (
      !isObject(webhooks) ||
      !Array.isArray(webhooks['allow']) ||
      typeof webhooks['secretRef'] !== 'string'
    )
      throw fail('webhooks', 'an object with allow and secretRef')
    const allow = webhooks['allow'].filter((host): host is string => typeof host === 'string')
    const timeoutMs = webhooks['timeoutMs']
    options.webhooks = {
      allow,
      secretRef: webhooks['secretRef'],
      allowHttp: webhooks['allowHttp'] === true,
      ...(typeof timeoutMs === 'number' ? { timeoutMs } : {}),
    }
  }
  if (clientToolTimeoutMs !== undefined) {
    if (typeof clientToolTimeoutMs !== 'number') throw fail('clientToolTimeoutMs', 'a number')
    options.clientToolTimeoutMs = clientToolTimeoutMs
  }
  return options
}

export interface DevOptions extends ServerSettings {
  port: string
  host?: string
  user: string
  file?: string
  module?: string
}

/** Adds `dev` to the program. */
export function devCommand(context: Context, program: Command): void {
  program
    .command('dev')
    .description(
      'Run a local Foreman dev server. It keeps the resources in memory and stops on Ctrl+C.',
    )
    .option('-p, --port <port>', 'The port. 0 takes a free port.', '4000')
    .option('--host <name>', 'The host name to listen on. Default: localhost.')
    .option('--user <id>', 'The id of the user of the token.', 'dev')
    .option('-f, --file <path>', 'Apply this config file at the start.')
    .option(
      '--module <path>',
      'A module whose default export gives more server options: agents, runTurn, tools, authorize, vault, webhooks.',
    )
    .action(async (_options: unknown, cmd: Command) => {
      const options: DevOptions = cmd.optsWithGlobals()
      const port = Number(options.port)
      if (!Number.isInteger(port) || port < 0 || port > 65535)
        throw new CliError(`The port must be a whole number from 0 to 65535: ${options.port}`)
      const token = options.token ?? context.env['FOREMAN_TOKEN'] ?? 'dev'
      let extra: DevModuleOptions = {}
      if (options.module !== undefined) {
        const path = context.path(options.module)
        let loaded: unknown
        try {
          loaded = await context.importModule(pathToFileURL(path).href)
        } catch (error) {
          throw new CliError(`The CLI cannot load ${path}: ${messageOf(error)}`)
        }
        let value = isObject(loaded) && 'default' in loaded ? loaded['default'] : loaded
        if (typeof value === 'function') value = await value()
        extra = devModuleOptions(value, path)
      }
      const server = createForemanServer({
        authenticate: candidate => (candidate === token ? { id: options.user } : null),
        ...(extra.agents === undefined && extra.runTurn === undefined ? { runTurn: echoTurn } : {}),
        ...extra,
      })
      const serve = context.io.listen ?? listen
      const listening = await serve(server, {
        port,
        ...(options.host === undefined ? {} : { hostname: options.host }),
      })
      try {
        context.out(
          `Foreman dev server at ${listening.url}. Token: ${token}. Press Ctrl+C to stop.\n`,
        )
        if (options.file !== undefined) {
          const path = context.path(options.file)
          const config = await loadConfig(context, path)
          const api = new ForemanApi({
            baseUrl: listening.url,
            token,
            fetch: (input, init) => server.fetch(new Request(input, init)),
          })
          const changes = await applyConfig(api, config, dirname(path))
          const created = changes.filter(change => change.action === 'created').length
          context.out(`Applied ${options.file}: ${created} created.\n`)
        }
        await context.stopped()
      } finally {
        await listening.close()
      }
      context.out('The dev server stopped.\n')
    })
}
