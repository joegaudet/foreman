// Helpers of the CLI tests: a real Foreman server in process (its `fetch`, no port), and a run
// of the CLI with captured output.
import { PassThrough } from 'node:stream'
import { createForemanServer } from '@foreman-ts/server'
import type { ForemanServerOptions } from '@foreman-ts/server'
import { runCli } from '../src/index.ts'
import type { CliIo } from '../src/index.ts'

/** The token of the test user `joe`. */
export const TOKEN = 'secret'
export const BASE_URL = 'http://foreman.test'

export function testServer(options: Partial<ForemanServerOptions> = {}) {
  return createForemanServer({
    authenticate: token => (token === TOKEN ? { id: 'joe' } : null),
    ...options,
  })
}

export type TestServer = ReturnType<typeof testServer>

/** A `fetch` that sends each request to the server in process. */
export function fetchOf(server: TestServer): typeof fetch {
  return async (input, init) => server.fetch(new Request(input, init))
}

export interface Run {
  code: number
  stdout: string
  stderr: string
}

/** Runs the CLI with `args` against `server`, with FOREMAN_URL and FOREMAN_TOKEN set. */
export async function run(
  server: TestServer,
  args: string[],
  io: Partial<CliIo> = {},
): Promise<Run> {
  let stdout = ''
  let stderr = ''
  const code = await runCli(args, {
    fetch: fetchOf(server),
    stdout: text => {
      stdout += text
    },
    stderr: text => {
      stderr += text
    },
    stdin: new PassThrough(),
    env: { FOREMAN_URL: BASE_URL, FOREMAN_TOKEN: TOKEN },
    cwd: process.cwd(),
    ...io,
  })
  return { code, stdout, stderr }
}

/** Waits until `check` is true, or fails after `ms`. */
export async function until(check: () => boolean, ms = 2000): Promise<void> {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('until: the condition did not come true')
    await new Promise(resolve => setTimeout(resolve, 2))
  }
}
