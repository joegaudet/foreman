import { describe, expect, it } from 'vitest'
import { RECORDED_PHRASE } from '@foreman-ts/test-support'
import { wasmTranscriber } from '../src/index.ts'
import { transformersWhisper } from '../src/transformers.ts'
import type { TransformersPipelineFactory } from '../src/transformers.ts'

/** A fake `pipeline` of transformers.js: no model download. It records each call. */
function fakePipeline(text: string | string[] = ` ${RECORDED_PHRASE}`) {
  const loads: { task: string; model: string; options: unknown }[] = []
  const calls: { samples: Float32Array; options: unknown }[] = []
  const pipeline: TransformersPipelineFactory = async (task, model, options) => {
    loads.push({ task, model, options })
    return async (samples, callOptions) => {
      calls.push({ samples, options: callOptions })
      return Array.isArray(text) ? text.map(t => ({ text: t })) : { text }
    }
  }
  return { pipeline, loads, calls }
}

const clip = new Blob([new Uint8Array([1, 2])], { type: 'audio/webm' })
const samples = new Float32Array([0, 0.5, -0.5])
const decode = async () => samples

describe('transformersWhisper', () => {
  it('loads the Whisper pipeline once, on the first clip, and gives the text', async () => {
    const fake = fakePipeline()
    const transcriber = wasmTranscriber({
      load: transformersWhisper({ pipeline: fake.pipeline }),
      decode,
    })
    expect(fake.loads).toEqual([])
    await expect(transcriber.transcribe(clip)).resolves.toBe(RECORDED_PHRASE)
    await transcriber.transcribe(clip)
    expect(fake.loads).toEqual([
      {
        task: 'automatic-speech-recognition',
        model: 'onnx-community/whisper-tiny.en',
        options: {},
      },
    ])
    expect(fake.calls[0]?.samples).toBe(samples)
  })

  it('gives the model, the device and the dtype to the pipeline', async () => {
    const fake = fakePipeline()
    const load = transformersWhisper({
      pipeline: fake.pipeline,
      model: 'onnx-community/whisper-base',
      device: 'webgpu',
      dtype: 'q8',
    })
    await (await load()).transcribe(samples)
    expect(fake.loads[0]).toEqual({
      task: 'automatic-speech-recognition',
      model: 'onnx-community/whisper-base',
      options: { device: 'webgpu', dtype: 'q8' },
    })
  })

  it('gives the language to a multilingual model, and not to an English-only model', async () => {
    const multi = fakePipeline()
    await (
      await transformersWhisper({
        pipeline: multi.pipeline,
        model: 'onnx-community/whisper-base',
      })()
    ).transcribe(samples, { language: 'fr' })
    expect(multi.calls[0]?.options).toEqual({ language: 'fr' })

    const english = fakePipeline()
    await (
      await transformersWhisper({ pipeline: english.pipeline })()
    ).transcribe(samples, {
      language: 'en',
    })
    expect(english.calls[0]?.options).toEqual({})
  })

  it('joins the text of an array output', async () => {
    const fake = fakePipeline([' Book a', ' table'])
    const model = await transformersWhisper({ pipeline: fake.pipeline })()
    await expect(model.transcribe(samples)).resolves.toBe('Book a table')
  })
})
