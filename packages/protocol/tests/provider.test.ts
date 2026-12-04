import { describe, expect, it } from 'vitest'
import { FINISH_REASONS, PROVIDER_CHUNK_TYPES } from '../src/index.ts'
import type { ProviderChunk, ProviderRequest } from '../src/index.ts'

describe('the provider stream contract (ADR 0013)', () => {
  it('names the chunk types and the finish reasons', () => {
    expect(PROVIDER_CHUNK_TYPES).toEqual([
      'text-delta',
      'thinking-delta',
      'thinking-signature',
      'tool-call',
      'usage',
      'finish',
      'error',
    ])
    expect(FINISH_REASONS).toEqual(['stop', 'tool-use', 'max-tokens', 'cancelled', 'error'])
  })

  it('types a request and the chunks of an answer', () => {
    const request: ProviderRequest = {
      model: 'claude-sonnet',
      system: [{ text: 'You plan trips.', cache: true }],
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Plan a trip' }] }],
      tools: [{ name: 'search', description: 'Searches', inputSchema: { type: 'object' } }],
      maxTokens: 1024,
    }
    const chunks: ProviderChunk[] = [
      { type: 'text-delta', text: 'Sure' },
      { type: 'tool-call', id: 'c1', name: 'search', arguments: { q: 'Halifax' } },
      { type: 'usage', inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 8 },
      { type: 'finish', reason: 'tool-use' },
    ]
    expect(request.messages).toHaveLength(1)
    expect(chunks.map(chunk => chunk.type)).toEqual(['text-delta', 'tool-call', 'usage', 'finish'])
  })
})
