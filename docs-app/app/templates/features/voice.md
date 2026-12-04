# Voice

`@foreman-ts/voice` has speech to text, text to speech, realtime duplex with barge-in, and the
amplitude source of the speech indicator. The components `VoiceButton` and `SpeechIndicator`
are in `@foreman-ts/ember`.

## The voice session

`VoiceSession` drives the voice machine (`VoiceMachine`: `idle`, `connecting`, `listening`,
`thinking`, `speaking`, `error`) with the adapters.

```ts
import { VoiceSession, webSpeechRecognition, webSpeechSynthesis } from '@foreman-ts/voice'

const voice = new VoiceSession({
  stt: webSpeechRecognition(),
  tts: webSpeechSynthesis(),
  // The machine is `thinking` while this runs. The session speaks the text that it gives.
  onTranscript: async text => {
    await chatSession.send(text)
    return null
  },
})
```

```gts
import { Chat, SpeechIndicator, VoiceButton } from '@foreman-ts/ember'

<template>
  <Chat @session={{this.session}}>
    <:actions><VoiceButton @session={{this.voice}} @mode='toggle' /></:actions>
  </Chat>
  <SpeechIndicator
    @machine={{this.voice.machine}}
    @amplitude={{this.voice.amplitude}}
    @preset='orb'
  />
</template>
```

`VoiceButton` has the modes `push-to-talk`, `toggle` and `duplex`. The
[live demo](https://joegaudet.com/foreman/guide/demo) uses Web Speech when the browser has it.

## The adapters

| Kind                 | Adapters                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| Speech to text, live | `webSpeechRecognition`, `clipSpeechToText(microphone, transcriber)`                                             |
| Text to speech, live | `webSpeechSynthesis`, `clipTextToSpeech(synthesizer, player)`                                                   |
| Clip transcribers    | `openAITranscriber`, `elevenLabsTranscriber`, `deepgramTranscriber`, `whisperCppTranscriber`, `wasmTranscriber` |
| Clip synthesizers    | `openAISynthesizer`, `elevenLabsSynthesizer`, `deepgramSynthesizer`, `kokoroSynthesizer`, `piperSynthesizer`    |
| Realtime duplex      | `openAIRealtime`, `geminiLive`                                                                                  |
| Browser audio        | `browserMicrophone`, `browserPlayer`, `browserPcmMicrophone`, `browserPcmPlayer`                                |

Do not put a real API key in a page. Give the realtime adapters an ephemeral token that your
server makes, or point `baseUrl` or `url` at a proxy.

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

When the user speaks over the answer, the session clears the output, and the machine goes from
`speaking` to `listening`.

## The speech indicator

The indicator reads the amplitude on each animation frame. It has the presets `orb`, `bars`,
`ring` and `waveform`, and `@component` for your own component. A livery sets its colors with
the `--foreman-indicator-*` custom properties. It does not animate with
`prefers-reduced-motion: reduce`.

## Not done

Realtime uses a WebSocket only, not WebRTC. Deepgram live streaming is not done. The WASM
option is a loader hook: Foreman ships no WASM build and no weights. The API formats are
written from the documentation. They were not checked against a live API.
