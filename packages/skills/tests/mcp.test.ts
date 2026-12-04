import { describe, expect, it } from 'vitest'
import { InvalidSkillError } from '../src/index.ts'
import { FOREMAN_META_KEY, mcpPrompt, mcpTool } from '../src/mcp.ts'
import { fullSkill } from './fixtures.ts'

describe('the MCP prompt codec', () => {
  it('writes the skill as a prompt and its messages, with the Foreman fields in _meta', () => {
    const { value, lost } = mcpPrompt.encode(fullSkill)
    expect(lost).toEqual([])
    expect(value.prompt.name).toBe('pdf-forms')
    expect(value.prompt.description).toBe(fullSkill.description)
    expect(value.messages).toEqual([
      { role: 'user', content: { type: 'text', text: fullSkill.body } },
    ])
    expect(value.prompt._meta?.[FOREMAN_META_KEY]).toMatchObject({ tools: ['read_pdf'] })
  })

  it('reads what it writes (skill round trip)', () => {
    expect(mcpPrompt.decode(mcpPrompt.encode(fullSkill).value)).toEqual(fullSkill)
  })

  it('writes what it reads (value round trip)', () => {
    const value = {
      prompt: { name: 'review', description: 'Review the code.' },
      messages: [{ role: 'user' as const, content: { type: 'text' as const, text: 'Review.' } }],
    }
    expect(mcpPrompt.encode(mcpPrompt.decode(value)).value).toEqual(value)
  })

  it('reads a prompt of a server: text messages only, the title as the description', () => {
    const skill = mcpPrompt.decode({
      prompt: { name: 'review', title: 'Review the code', arguments: [{ name: 'file' }] },
      messages: [
        { role: 'user', content: { type: 'text', text: 'One.' } },
        { role: 'assistant', content: { type: 'image', data: 'x', mimeType: 'image/png' } },
        { role: 'assistant', content: { type: 'text', text: 'Two.' } },
      ],
    })
    expect(skill).toEqual({ name: 'review', description: 'Review the code', body: 'One.\n\nTwo.' })
  })

  it('refuses Foreman fields that are not valid', () => {
    expect(() =>
      mcpPrompt.decode({
        prompt: { name: 'a', description: 'b', _meta: { [FOREMAN_META_KEY]: { pinned: 'yes' } } },
        messages: [],
      }),
    ).toThrow(InvalidSkillError)
    expect(() =>
      mcpPrompt.decode({
        prompt: { name: 'a', description: 'b', _meta: { [FOREMAN_META_KEY]: 'x' } },
        messages: [],
      }),
    ).toThrow(InvalidSkillError)
  })
})

describe('the MCP tool codec', () => {
  it('writes the skill as a tool and the result of a call', () => {
    const { value, lost } = mcpTool.encode(fullSkill)
    expect(lost).toEqual([])
    expect(value.tool).toMatchObject({
      name: 'pdf-forms',
      description: fullSkill.description,
      inputSchema: { type: 'object', properties: {} },
    })
    expect(value.result).toEqual({ content: [{ type: 'text', text: fullSkill.body }] })
  })

  it('reads what it writes (skill round trip)', () => {
    expect(mcpTool.decode(mcpTool.encode(fullSkill).value)).toEqual(fullSkill)
  })

  it('writes what it reads (value round trip)', () => {
    const value = {
      tool: {
        name: 'lint',
        description: 'Lint.',
        inputSchema: { type: 'object' as const, properties: {} },
      },
      result: { content: [{ type: 'text' as const, text: 'Run the linter.' }] },
    }
    expect(mcpTool.encode(mcpTool.decode(value)).value).toEqual(value)
  })
})
