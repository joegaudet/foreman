import { describe, expect, it } from 'vitest'
import { FakeProvider } from '@foreman-ts/test-support'
import { run, testServer } from './helpers.ts'

const finish = {
  type: 'finish',
  reason: 'stop',
  usage: { inputTokens: 10, outputTokens: 5 },
} as const

/** An eval config of one case on a scripted provider that answers `text`. */
function config(text: string) {
  return {
    provider: new FakeProvider([[{ type: 'text-delta', text }, finish]]),
    model: 'fake-model',
    cases: [
      {
        name: 'greets',
        input: 'Say hello.',
        checks: [{ type: 'textContains', text: 'Hello' }],
      },
    ],
  }
}

/** Runs `foreman eval` with a module loader that gives `value` as the default export. */
async function evalWith(value: unknown, args: string[] = []) {
  const urls: string[] = []
  const result = await run(testServer(), ['eval', 'evals.mjs', ...args], {
    cwd: '/work',
    importModule: async url => {
      urls.push(url)
      return { default: value }
    },
  })
  return { ...result, urls }
}

describe('foreman eval', () => {
  it('runs the cases of the module with runEval, and shows the report', async () => {
    const result = await evalWith(config('Hello there.'))
    expect(result.urls).toEqual(['file:///work/evals.mjs'])
    expect(result.stderr).toBe('')
    expect(result.stdout).toContain('PASS greets')
    expect(result.code).toBe(0)
  })

  it('gives the exit code 1 when a check fails', async () => {
    const result = await evalWith(() => config('Goodbye.'))
    expect(result.stdout).toContain('FAIL greets')
    expect(result.code).toBe(1)
  })

  it('refuses a module with no cases', async () => {
    const result = await evalWith({ model: 'fake-model' })
    expect(result.code).toBe(1)
    expect(result.stderr).toContain('cases')
  })
})
