// VoiceButton in toggle mode with Deepgram live streaming speech to text. The socket is a
// FakeWebSocket that the fake server accepts at once; a button of the story plays the part of
// Deepgram and sends the interim and final results. The story needs no microphone.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import { Button } from '@ember-joinery/ember'
import { SpeechIndicator, VoiceButton } from '@foreman-ts/ember'
import { VoiceSession, deepgramLive } from '@foreman-ts/voice'
import type { WebSocketFactory } from '@foreman-ts/voice'
import {
  FakeAmplitudeSource,
  FakePcmMicrophone,
  FakeWebSocket,
  RECORDED_DEEPGRAM_STREAM,
  RECORDED_PHRASE,
} from 'test-app/tests/voice/story-fakes'
import type { PlayContext } from '@jig-ts/harnessed'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'
import Canvas from '../support/canvas.gts'

export class DeepgramLiveDemo extends Component {
  @tracked partial = ''
  @tracked heard = ''
  sockets = FakeWebSocket.sockets()
  /** The fake server accepts each connection at once. */
  socket: WebSocketFactory = (url, protocols) => {
    const socket = this.sockets.factory(url, protocols)
    queueMicrotask(() => socket.open())
    return socket
  }
  session = new VoiceSession({
    stt: deepgramLive({
      apiKey: 'dg_story',
      microphone: new FakePcmMicrophone(new FakeAmplitudeSource(0.55)),
      socket: this.socket,
      // The fake server does not close the socket, so `stop` waits only a short time.
      closeTimeoutMs: 20,
    }),
    onPartial: transcript => {
      this.partial = transcript.text
    },
    onTranscript: text => {
      this.heard = text
    },
  })

  get cannotSend() {
    return this.session.state !== 'listening'
  }

  results = () => {
    for (const message of RECORDED_DEEPGRAM_STREAM) this.sockets.last?.receive(message)
  }

  <template>
    <Canvas data-test-foreman data-state={{this.session.state}}>
      <div class="story-row story-row-wide">
        <SpeechIndicator
          @machine={{this.session.machine}}
          @amplitude={{this.session.amplitude}}
          @preset="bars"
        />
        <VoiceButton @session={{this.session}} @mode="toggle" />
      </div>
      <p>Live: {{this.partial}}</p>
      <p>You said: <span data-test-heard>{{this.heard}}</span></p>
      <div class="story-row">
        <Button
          class="story-no-transition"
          @variant="outline"
          disabled={{this.cannotSend}}
          {{on "click" this.results}}
        >
          Deepgram sends results
        </Button>
      </div>
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/VoiceButton/Deepgram live',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in the turn machine story.
    const demo = new VoiceDemoHarness(env)
    await demo.button().press()
    await demo.state.should.equal('listening')
    await demo.send('Deepgram sends results')
    await demo.text.should.include(`Live: ${RECORDED_PHRASE}`)
    await demo.button().press()
    await demo.state.should.equal('idle')
    await demo.heard.should.equal(RECORDED_PHRASE)
  },
}

export const template = <template><DeepgramLiveDemo /></template>
