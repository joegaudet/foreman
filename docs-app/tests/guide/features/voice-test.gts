// The samples of features/voice.md, run as tests (ADR 0181). No test opens a microphone or the
// network: the adapters are made, and the fakes of @foreman-ts/test-support run the rest.
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { render, settled } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Chat, ChatSession, SpeechIndicator, VoiceButton } from '@foreman-ts/ember'
import { VoiceSession, webSpeechRecognition, webSpeechSynthesis } from '@foreman-ts/voice'
import { browserPcmMicrophone, deepgramLive, openAIRealtimeWebRTC } from '@foreman-ts/voice'
import { browserMicrophone, clipSpeechToText, wasmTranscriber } from '@foreman-ts/voice'
import { whisperCppTranscriber } from '@foreman-ts/voice'
import { transformersWhisper } from '@foreman-ts/voice/transformers'
import {
  ChatHarness,
  FakeChatConnection,
  FakeMediaQuery,
  SpeechIndicatorHarness,
  VoiceButtonHarness,
} from '@foreman-ts/test-support'
import { setupRenderingTest } from 'docs-app/tests/helpers'
import { value } from 'docs-app/tests/helpers/values'

const user = { id: 'ana', name: 'Ana' }
const ephemeralToken = 'ek_test'
const deepgramToken = 'dg_test'

module('Guide | features | voice', function (hooks) {
  setupRenderingTest(hooks)

  test('a voice session and its components', async function () {
    const fake = new FakeChatConnection({ session: 's1', settle: settled })
    const chatSession = new ChatSession({ id: 's1', user, connection: fake }).start()
    const nonce = 'r4nd0m'

    const voice = new VoiceSession({
      stt: webSpeechRecognition(),
      tts: webSpeechSynthesis(),
      // The machine is `thinking` while this runs. The session speaks the text that it gives.
      onTranscript: async text => {
        await chatSession.send(text)
        return null
      },
    })

    const VoiceChat = <template>
      <Chat @session={{chatSession}}>
        <:actions><VoiceButton @session={{voice}} @mode='toggle' /></:actions>
      </Chat>
      <SpeechIndicator
        @machine={{voice.machine}}
        @amplitude={{voice.amplitude}}
        @preset='orb'
        @nonce={{nonce}}
      />
    </template>

    await render(VoiceChat)
    const indicator = new SpeechIndicatorHarness(ember())
    await new ChatHarness(ember()).composer.actions.should.include('Start talking')
    await new VoiceButtonHarness(ember()).mode.should.equal('toggle')
    await indicator.preset.should.equal('orb')
    await indicator.label.should.equal('Voice is off')
    await indicator.styleNonce.should.equal('r4nd0m')
  })

  test('the indicator follows a change of prefers-reduced-motion', async function () {
    const voice = new VoiceSession({})
    const motion = new FakeMediaQuery(false)
    await render(
      <template>
        <SpeechIndicator
          @machine={{voice.machine}}
          @amplitude={{voice.amplitude}}
          @matchMedia={{motion.matchMedia}}
        />
      </template>,
    )
    const indicator = new SpeechIndicatorHarness(ember())
    await indicator.isReducedMotion.should.false()
    motion.set(true)
    await settled()
    await indicator.isReducedMotion.should.true()
  })

  test('Deepgram live speech to text', async function () {
    const stt = deepgramLive({ apiKey: deepgramToken, microphone: browserPcmMicrophone() })
    await value(() => typeof stt.listen).read.should.equal('function')
  })

  test('OpenAI Realtime over WebRTC', async function () {
    const voice = new VoiceSession({ realtime: openAIRealtimeWebRTC({ apiKey: ephemeralToken }) })
    await value(() => voice.state).read.should.equal('idle')
  })

  test('the open microphone', async function () {
    const fake = new FakeChatConnection({ session: 's1', settle: settled })
    const chatSession = new ChatSession({ id: 's1', user, connection: fake }).start()
    const voice = new VoiceSession({
      stt: clipSpeechToText({
        microphone: browserMicrophone(),
        transcriber: whisperCppTranscriber({ baseUrl: 'http://localhost:8080' }),
        endOnSilence: { ms: 1200, level: 0.05 },
      }),
      // It gets the text of each pause. The session does not speak a reply while it listens.
      onTranscript: text => void chatSession.send(text),
    })
    await value(() => voice.state).read.should.equal('idle')
  })

  test('the transformers.js Whisper loader', async function () {
    const stt = clipSpeechToText({
      microphone: browserMicrophone(),
      transcriber: wasmTranscriber({
        load: transformersWhisper({ model: 'onnx-community/whisper-tiny.en' }),
      }),
    })
    await value(() => typeof stt.listen).read.should.equal('function')

    // The loader with a fake `pipeline`: it loads no model.
    const load = transformersWhisper({ pipeline: async () => async () => ({ text: ' Hello. ' }) })
    const model = await load()
    await value(() => model.transcribe(new Float32Array(16))).read.should.equal('Hello.')
  })
})
