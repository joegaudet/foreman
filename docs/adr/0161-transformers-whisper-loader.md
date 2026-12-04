# 0161: A shipped WASM loader with transformers.js Whisper

Status: accepted, 2026-12-04. Wave 7b, `voice`. It changes ADR 0036 ("Foreman ships no WASM
build").

## Decision

- `transformersWhisper(options)` is a loader hook for `wasmTranscriber`. It is in the subpath
  `@foreman-ts/voice/transformers` (a second tsup entry), so the main entry never refers to
  transformers.js.
- It loads `@huggingface/transformers` with a dynamic import on the first clip, and calls
  `pipeline('automatic-speech-recognition', model, { device, dtype })`. The default model is
  `onnx-community/whisper-tiny.en`.
- `@huggingface/transformers` is an optional peer dependency (`peerDependenciesMeta`) and a
  dev dependency of `voice`. The host installs it.
- The loader gives the language only to a multilingual model. An English-only model (`.en`)
  refuses a language. An array output is joined.
- The `pipeline` function is an option. Tests give a fake pipeline, so no test downloads a
  model.

## Consequences

The weights come from the Hugging Face Hub on the first clip, so the first clip is slow. The
test-app stories do not import the subpath, because a bundler then builds the ONNX runtime of
transformers.js into the app. The loader has unit tests only; `test:live:voice-local` runs it
with a real model.
