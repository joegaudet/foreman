import { describe, expect, it } from 'vitest'
import type { ProviderMessage } from '@foreman-ts/protocol'
import { DATA_NOTE, buildRequest, countBreakpoints, estimateTokens } from '../src/index.ts'

const user = (text: string): ProviderMessage => ({
  role: 'user',
  content: [{ type: 'text', text }],
})
const assistant = (text: string): ProviderMessage => ({
  role: 'assistant',
  content: [{ type: 'text', text }],
})

describe('buildRequest', () => {
  it('puts the stable prefix first: system and rules, then the skill index, then the summary', () => {
    const request = buildRequest({
      model: 'm',
      instructions: 'You help with maps.',
      rules: [{ name: 'units', body: 'Use metric units.' }],
      skills: [
        { name: 'zoom', description: 'Zooms the map.' },
        { name: 'geocode', description: 'Finds a place.' },
      ],
      tools: [{ name: 'search', description: 'Searches.', inputSchema: { type: 'object' } }],
      summary: 'The user asked about Halifax.',
      history: [user('Hi'), assistant('Hello'), user('Where is it?')],
      maxTokens: 1000,
      temperature: 0.2,
    })
    expect(request.model).toBe('m')
    expect(request.maxTokens).toBe(1000)
    expect(request.temperature).toBe(0.2)
    expect(request.tools?.map(tool => tool.name)).toEqual(['search'])
    expect(request.system).toEqual([
      {
        text: `You help with maps.\n\n${DATA_NOTE}\n\n# Rules\n\n## units\n\nUse metric units.`,
      },
      {
        text: '# Skills\n\n- geocode: Finds a place.\n- zoom: Zooms the map.',
        cache: true,
      },
      {
        text: '# Summary of the earlier conversation\n\nThe user asked about Halifax.',
        cache: true,
      },
    ])
  })

  it('puts a cache breakpoint on the last message only', () => {
    const history = [{ ...user('Hi'), cache: true }, assistant('Hello'), user('More')]
    const request = buildRequest({ model: 'm', history })
    expect(request.messages.map(message => message.cache ?? false)).toEqual([false, false, true])
    expect(history[0].cache).toBe(true)
  })

  it('puts the breakpoint on the system block when there is no skill index or summary', () => {
    const request = buildRequest({ model: 'm', instructions: 'Be brief.', history: [user('Hi')] })
    expect(request.system).toEqual([{ text: `Be brief.\n\n${DATA_NOTE}`, cache: true }])
    expect(request.tools).toBeUndefined()
    expect(countBreakpoints(request)).toBe(2)
  })

  it('never uses more than four breakpoints', () => {
    const request = buildRequest({
      model: 'm',
      instructions: 'x',
      skills: [{ name: 'a', description: 'b' }],
      summary: 's',
      history: [user('Hi')],
    })
    expect(countBreakpoints(request)).toBe(3)
  })

  it('gives the same prefix for the same input, so the cache can match', () => {
    const input = {
      model: 'm',
      instructions: 'x',
      skills: [
        { name: 'b', description: '2' },
        { name: 'a', description: '1' },
      ],
      history: [user('Hi')],
    }
    const reversed = { ...input, skills: [...input.skills].reverse() }
    expect(buildRequest(input).system).toEqual(buildRequest(reversed).system)
  })
})

describe('estimateTokens', () => {
  it('counts about four characters for each token, for each part of the messages', () => {
    expect(estimateTokens([user('abcdefgh')])).toBe(2)
    expect(
      estimateTokens([
        {
          role: 'assistant',
          content: [{ type: 'tool-call', id: 'c1', name: 'go', arguments: { a: 1 } }],
        },
        { role: 'user', content: [{ type: 'tool-result', id: 'c1', result: 'done' }] },
      ]),
    ).toBe(Math.ceil(('go'.length + '{"a":1}'.length + 'done'.length) / 4))
  })

  it('counts the text and the signature of a thinking part', () => {
    const thinking: ProviderMessage = {
      role: 'assistant',
      content: [{ type: 'thinking', text: 'abcd', signature: 'efgh' }],
    }
    expect(estimateTokens([thinking])).toBe(2)
  })
})
