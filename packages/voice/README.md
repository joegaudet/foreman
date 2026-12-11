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
| Speech to text, live | `webSpeechRecognition`, `deepgramLive` (WebSocket), `clipSpeechToText(microphone, transcriber)`                 |
| Text to speech, live | `webSpeechSynthesis`, `clipTextToSpeech(synthesizer, player)`                                                   |
| Clip transcribers    | `openAITranscriber`, `elevenLabsTranscriber`, `deepgramTranscriber`, `whisperCppTranscriber`, `wasmTranscriber` |
| Clip synthesizers    | `openAISynthesizer`, `elevenLabsSynthesizer`, `deepgramSynthesizer`, `kokoroSynthesizer`, `piperSynthesizer`    |
| Realtime duplex      | `openAIRealtime`, `geminiLive` (WebSocket), `openAIRealtimeWebRTC` (WebRTC), all with barge-in                  |
| Browser audio        | `browserMicrophone`, `browserPlayer`, `browserPcmMicrophone`, `browserPcmPlayer`                                |
| Amplitude            | `analyserAmplitude`, `mediaStreamAmplitude`, `switchAmplitude`, `PulseAmplitude`, `silentAmplitude`             |

Each network adapter takes `fetch` (the HTTP adapters) or `socket` (a WebSocket factory, the
realtime adapters). Each browser part takes its browser API. The defaults use the browser.

Do not put a real API key in a page. Give the realtime adapters an ephemeral token that your
server makes, or point `baseUrl` or `url` at a proxy.

`clipSpeechToText({ microphone, transcriber, endOnSilence: { ms, level } })` keeps the
microphone open. After speech, a level under `level` for `ms` milliseconds ends the clip. The
session sends the clip to the transcriber and starts a new clip at once. It gives the text as
a final transcript with `utterance: true`. `VoiceSession` gives that text to `onTranscript`
and stays `listening`; it does not speak a reply while it listens. Silence with no speech
before it sends nothing. A stop sends the clip in progress if it has speech. In Ember, use
`<VoiceButton @mode='toggle' />`: a tap opens the microphone and a tap stops it.

`deepgramLive({ apiKey, microphone })` streams PCM16 from a `PcmMicrophone` (for example
`browserPcmMicrophone()`) to Deepgram. It gives the interim results as partial transcripts
and the final results as final transcripts. It sends `KeepAlive` on an interval, and on stop
it sends `CloseStream` and waits for the last results.

`wasmTranscriber({ load })` is the in-browser option: `load` loads a model and gives
`{ transcribe(samples) }`. Foreman ships one loader, for transformers.js Whisper. Install
`@huggingface/transformers` (an optional peer dependency), then:

```ts
import { clipSpeechToText, browserMicrophone, wasmTranscriber } from '@foreman-ts/voice'
import { transformersWhisper } from '@foreman-ts/voice/transformers'

const stt = clipSpeechToText({
  microphone: browserMicrophone(),
  transcriber: wasmTranscriber({
    load: transformersWhisper({ model: 'onnx-community/whisper-tiny.en' }),
  }),
})
```

The loader imports transformers.js on the first clip, so a page that does not record does not
load it. The model weights come from the Hugging Face Hub on the first clip. You can also give
your own `load`, for example for whisper.cpp built to WASM.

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

`openAIRealtimeWebRTC({ apiKey: ephemeralToken })` connects over WebRTC. It sends the SDP
offer to `https://api.openai.com/v1/realtime/calls` and gets the answer. The microphone is a
track of the call, the answer is the remote audio track, and the events go over the
`oai-events` data channel. The session carries its audio itself (`session.media`), so the
`VoiceSession` needs no `pcmMicrophone` and no `pcmPlayer`:

```ts
const voice = new VoiceSession({ realtime: openAIRealtimeWebRTC({ apiKey: ephemeralToken }) })
await voice.connect()
```

The model of the call comes from the ephemeral token. On barge-in, the server stops the
remote audio and sends `output_audio_buffer.cleared`. The indicator reads the level of the
remote track.

## The speech indicator and the livery

`<SpeechIndicator @machine={{voice.machine}} @amplitude={{voice.amplitude}} @preset="orb" />`
has the presets `orb`, `bars`, `ring` and `waveform`, and `@component` for a host component
(it gets `@state`, `@amplitude` and `@level`). It does not animate with
`prefers-reduced-motion: reduce`, and it stops or starts the animation when the user changes
that setting while it shows (`@matchMedia` replaces `window.matchMedia` in tests).
`@reducedMotion={{true}}` or `{{false}}` fixes the motion.

Under a strict Content Security Policy, give the nonce of the page: `@nonce={{nonce}}`. The
CSS of the indicator is in one style element with that nonce, and the template binds no
`style` attribute. The level changes through the CSSOM, which a CSP does not refuse.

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
`FakePcmMicrophone`, `FakePcmPlayer`, `FakeWebSocket`, `FakePeerConnection`, `FakeMediaStream`,
`FakeMediaQuery` (a `matchMedia` that the test changes), `ManualFrames` (animation frames that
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
