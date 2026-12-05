// Live: the transformers.js Whisper loader (ADR 0161). Downloads the model from the Hugging
// Face Hub on the first run, and runs it in Node. One second of silence gives a short text.
import { describe, expect, it } from 'vitest'
import { transformersWhisper } from '../../src/transformers.ts'

describe('transformersWhisper, live', () => {
  it('loads Whisper with a dynamic import and transcribes samples', async () => {
    const model = await transformersWhisper()()
    const text = await model.transcribe(new Float32Array(16000))
    expect(typeof text).toBe('string')
  })
})
