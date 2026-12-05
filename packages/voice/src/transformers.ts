// The WASM speech-to-text loader with transformers.js Whisper (ADR 0161). It is a loader hook
// for `wasmTranscriber`. It loads `@huggingface/transformers` with a dynamic import, on the
// first clip, so a host that does not use it does not bundle it. The package is an optional
// peer dependency: the host installs it. Import it from `@foreman-ts/voice/transformers`.
import type { PretrainedModelOptions } from '@huggingface/transformers'
import type { WasmSpeechModel } from './clip'

/** The part of a transformers.js speech pipeline that the loader uses. */
export type TransformersSpeechPipeline = (
  samples: Float32Array,
  options?: { language?: string },
) => Promise<{ text: string } | { text: string }[]>

/** The part of the `pipeline` function of transformers.js that the loader uses. */
export type TransformersPipelineFactory = (
  task: 'automatic-speech-recognition',
  model: string,
  options: Pick<PretrainedModelOptions, 'device' | 'dtype'>,
) => Promise<TransformersSpeechPipeline>

export interface TransformersWhisperOptions {
  /** A Whisper model on the Hugging Face Hub. The default is `onnx-community/whisper-tiny.en`. */
  model?: string
  /** For example `wasm` or `webgpu`. The default is the default of transformers.js. */
  device?: PretrainedModelOptions['device']
  /** For example `q8` or `fp32`. The default is the default of transformers.js. */
  dtype?: PretrainedModelOptions['dtype']
  /** The `pipeline` function. The default is the one of `@huggingface/transformers`. */
  pipeline?: TransformersPipelineFactory
}

const importPipeline = async (): Promise<TransformersPipelineFactory> => {
  const transformers = await import('@huggingface/transformers')
  return (task, model, options) => transformers.pipeline(task, model, options)
}

/** The loader hook of `wasmTranscriber` for a transformers.js Whisper model. */
export function transformersWhisper(
  options: TransformersWhisperOptions = {},
): () => Promise<WasmSpeechModel> {
  const model = options.model ?? 'onnx-community/whisper-tiny.en'
  // An English-only model (`.en`) refuses a language.
  const multilingual = !model.endsWith('.en')
  return async () => {
    const pipeline = options.pipeline ?? (await importPipeline())
    const recognize = await pipeline('automatic-speech-recognition', model, {
      ...(options.device && { device: options.device }),
      ...(options.dtype && { dtype: options.dtype }),
    })
    return {
      async transcribe(samples, { language } = {}) {
        const output = await recognize(samples, multilingual && language ? { language } : {})
        const parts = Array.isArray(output) ? output : [output]
        return parts
          .map(part => part.text.trim())
          .join(' ')
          .trim()
      },
    }
  }
}
