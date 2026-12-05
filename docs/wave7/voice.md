# Wave 7b: voice

- ADR 0160: Deepgram live streaming speech to text (`deepgramLive`) over a WebSocket, with
  interim and final results, KeepAlive and CloseStream.
- ADR 0161: the transformers.js Whisper loader for `wasmTranscriber`, in
  `@foreman-ts/voice/transformers`; `@huggingface/transformers` is an optional peer.
- ADR 0162: `<SpeechIndicator>` under a strict CSP: one style element with `@nonce`, no bound
  `style`.
- ADR 0163: OpenAI Realtime over WebRTC (`openAIRealtimeWebRTC`), `RealtimeSession.media`, and
  the `output-started` and `output-stopped` events.
- ADR 0164: the indicator follows a change of `prefers-reduced-motion` (`@matchMedia`).
