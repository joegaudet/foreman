# 0005: Voice and the speech indicator

Status: accepted, 2026-12-03. Decisions 10 and 11.

## Decision

- `@foreman-ts/voice` has `SpeechToText`, `TextToSpeech` and `RealtimeVoice` interfaces.
- Adapters: Web Speech; OpenAI, ElevenLabs and Deepgram; OpenAI Realtime and Gemini Live
  (WebRTC or WebSocket, with barge-in); whisper.cpp, Kokoro and Piper servers and an in-browser
  WASM option.
- Every adapter gives an `AmplitudeSource` (Web Audio analyser) for the microphone and for the
  output.
- `<Foreman::SpeechIndicator>` reads amplitude and the voice state (listening, thinking,
  speaking). Presets: orb, bars, ring, waveform. Colors and shape come from the livery. A slot
  accepts a host component that gets the amplitude and the state.
- The indicator respects `prefers-reduced-motion`.

## Consequences

Tests use a fake audio source and recorded transcripts.
