# @foreman-ts/voice

Speech to text, text to speech, realtime duplex with barge-in, and the amplitude source of
Foreman (ADR 0005, ADRs 0035 to 0037). The Ember components `VoiceButton` and
`SpeechIndicator` are in `@foreman-ts/ember`.

## The voice session

`VoiceSession` drives the voice machine (`VoiceMachine`: `idle`, `connecting`, `listening`,
`thinking`, `speaking`, `error`) with the adapters.

```ts
import {
  VoiceSession,
  browserMicrophone,
  browserPlayer,
  clipSpeechToText,
  clipTextToSpeech,
  kokoroSynthesizer,
  whisperCppTranscriber,
} from '@foreman-ts/voice'

const voice = new VoiceSession({
  stt: clipSpeechToText({
    microphone: browserMicrophone(),
    transcriber: whisperCppTranscriber({ baseUrl: 'http://localhost:8080' }),
  }),
  tts: clipTextToSpeech({ synthesizer: kokoroSynthesizer(), player: browserPlayer() }),
  voice: 'af_heart',
  // The machine is `thinking` while this runs. A text that it gives, the session speaks.
  onTranscript: async text => (await agent.ask(text)).text,
})
```

Turn by turn: `listen()`, `stopListening()`, `speak(text)`, `stopSpeaking()`, `toggle()`.
Duplex: `connect()`, `interrupt()`, `disconnect()`. Also `cancel()` and `reset()`.
`voice.amplitude` reads the microphone while the machine listens and the output while it
speaks.

## The adapters

| Kind                 | Adapters                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| Speech to text, live | `webSpeechRecognition`, `clipSpeechToText(microphone, transcriber)`                                             |
| Text to speech, live | `webSpeechSynthesis`, `clipTextToSpeech(synthesizer, player)`                                                   |
| Clip transcribers    | `openAITranscriber`, `elevenLabsTranscriber`, `deepgramTranscriber`, `whisperCppTranscriber`, `wasmTranscriber` |
| Clip synthesizers    | `openAISynthesizer`, `elevenLabsSynthesizer`, `deepgramSynthesizer`, `kokoroSynthesizer`, `piperSynthesizer`    |
| Realtime duplex      | `openAIRealtime`, `geminiLive` (WebSocket, barge-in)                                                            |
| Browser audio        | `browserMicrophone`, `browserPlayer`, `browserPcmMicrophone`, `browserPcmPlayer`                                |
| Amplitude            | `analyserAmplitude`, `mediaStreamAmplitude`, `switchAmplitude`, `PulseAmplitude`, `silentAmplitude`             |

Each network adapter takes `fetch` (the HTTP adapters) or `socket` (a WebSocket factory, the
realtime adapters). Each browser part takes its browser API. The defaults use the browser.

Do not put a real API key in a page. Give the realtime adapters an ephemeral token that your
server makes, or point `baseUrl` or `url` at a proxy.

`wasmTranscriber({ load })` is the in-browser option: `load` loads your WASM build and model
(for example whisper.cpp built to WASM) and gives `{ transcribe(samples) }`. Foreman ships no
WASM build and no weights.

## Duplex and barge-in

```ts
import {
  VoiceSession,
  browserPcmMicrophone,
  browserPcmPlayer,
  openAIRealtime,
} from '@foreman-ts/voice'

const voice = new VoiceSession({
  realtime: openAIRealtime({ apiKey: ephemeralToken, voice: 'marin' }),
  pcmMicrophone: browserPcmMicrophone(),
  pcmPlayer: browserPcmPlayer(),
})
await voice.connect()
```

When the user speaks over the answer, the adapter gives `interrupted`: OpenAI after
`input_audio_buffer.speech_started` (the adapter sends `response.cancel` and
`conversation.item.truncate` at the played time), Gemini Live on `serverContent.interrupted`.
The session clears the output, and the machine goes from `speaking` to `listening`
(`bargeIn`).

## The speech indicator and the livery

`<SpeechIndicator @machine={{voice.machine}} @amplitude={{voice.amplitude}} @preset="orb" />`
has the presets `orb`, `bars`, `ring` and `waveform`, and `@component` for a host component
(it gets `@state`, `@amplitude` and `@level`). It does not animate with
`prefers-reduced-motion: reduce`.

A livery sets these CSS custom properties on the indicator or on an ancestor:

| Property                              | Default                     | What it sets                         |
| ------------------------------------- | --------------------------- | ------------------------------------ |
| `--foreman-indicator-color`           | `var(--primary)`            | The color while listening, speaking. |
| `--foreman-indicator-listening-color` | `--foreman-indicator-color` | The color while listening.           |
| `--foreman-indicator-speaking-color`  | `--foreman-indicator-color` | The color while speaking.            |
| `--foreman-indicator-thinking-color`  | `var(--muted-foreground)`   | The color while thinking.            |
| `--foreman-indicator-idle-color`      | `var(--muted-foreground)`   | The color when idle or connecting.   |
| `--foreman-indicator-error-color`     | `var(--destructive)`        | The color after an error.            |
| `--foreman-indicator-track`           | `transparent`               | The fill inside the ring.            |
| `--foreman-indicator-size`            | `3rem`                      | The height (the waveform is 2 wide). |
| `--foreman-indicator-radius`          | `9999px`                    | The shape of the orb, ring and bars. |
| `--foreman-indicator-stroke`          | `3px`                       | The line of the ring and waveform.   |
| `--foreman-indicator-gap`             | `12%`                       | The space between the bars.          |

The indicator writes `--foreman-indicator-level` (0 to 1) and `--foreman-indicator-band-0` to
`--foreman-indicator-band-4` on each frame. A host component and a livery can use them.

## Tests

`@foreman-ts/test-support` has `FakeSpeechToText`, `FakeTextToSpeech`, `FakeAmplitudeSource`,
`FakePcmMicrophone`, `FakePcmPlayer`, `FakeWebSocket`, `ManualFrames` (animation frames that
run on `tick()`), the recorded transcripts, and the harnesses `VoiceButtonHarness` and
`SpeechIndicatorHarness`.

```gts
const frames = new ManualFrames()
const voice = new VoiceSession({ stt: new FakeSpeechToText() })
await render(
  <template>
    <VoiceButton @session={{voice}} @mode='toggle' />
    <SpeechIndicator @machine={{voice.machine}} @amplitude={{voice.amplitude}} @frames={{frames}} />
  </template>,
)
const button = new VoiceButtonHarness(ember())
const indicator = new SpeechIndicatorHarness(ember())
await button.press()
await button.state.should.equal('listening')
frames.tick()
await indicator.level.should.equal(0.6)
```

The request and answer formats of the cloud and realtime APIs follow their documented formats.
The recordings are written by hand; they do not come from live accounts.
