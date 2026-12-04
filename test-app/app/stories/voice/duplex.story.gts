// Realtime duplex with barge-in. The model is OpenAI Realtime on a FakeWebSocket; the buttons
// of the story play the part of the server: it accepts the connection, sends an answer, and
// reports that the user speaks over the answer.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Button } from '@ember-joinery/ember'
import { SpeechIndicator, VoiceButton } from '@foreman-ts/ember'
import { VoiceSession, encodePcm16, openAIRealtime } from '@foreman-ts/voice'
import {
  FakeAmplitudeSource,
  FakePcmMicrophone,
  FakePcmPlayer,
  FakeWebSocket,
} from 'test-app/tests/voice/story-fakes'
import type { PlayContext } from '@jig-ts/harnessed'
import { htmlSafe } from '@ember/template'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'

/** 100 ms of answer audio at 24 kHz. */
const ANSWER = encodePcm16(new Int16Array(2400))

/** The axe audit of the story reads the final colors: the buttons do not fade. */
const NO_TRANSITION = htmlSafe('transition: none')

export class DuplexDemo extends Component {
  sockets = FakeWebSocket.sockets()
  player = new FakePcmPlayer(new FakeAmplitudeSource(0.75))
  session = new VoiceSession({
    realtime: openAIRealtime({ apiKey: 'ek_story', voice: 'marin', socket: this.sockets.factory }),
    pcmMicrophone: new FakePcmMicrophone(new FakeAmplitudeSource(0.45)),
    pcmPlayer: this.player,
  })

  get state() {
    return this.session.state
  }
  get cannotAccept() {
    return this.state !== 'connecting'
  }
  get cannotAnswer() {
    return this.state !== 'listening' && this.state !== 'thinking'
  }
  get cannotBargeIn() {
    return this.state !== 'speaking'
  }

  accept = () => this.sockets.last?.open()
  answer = () => {
    this.sockets.last?.receive({ type: 'response.created', response: { id: 'r1' } })
    this.sockets.last?.receive({
      type: 'response.output_audio.delta',
      item_id: 'a1',
      delta: ANSWER,
    })
  }
  bargeIn = () => this.sockets.last?.receive({ type: 'input_audio_buffer.speech_started' })
  finish = () => {
    this.sockets.last?.receive({ type: 'response.done', response: { id: 'r1' } })
    this.player.drain()
  }

  <template>
    <section
      data-test-foreman
      data-state={{this.state}}
      style="display: grid; gap: 0.75rem; padding: 1rem; background: var(--background); color: var(--foreground)"
    >
      <div style="display: flex; align-items: center; gap: 1rem">
        <SpeechIndicator
          @machine={{this.session.machine}}
          @amplitude={{this.session.amplitude}}
          @preset="ring"
        />
        <VoiceButton @session={{this.session}} @mode="duplex" />
      </div>
      <p>Barge-ins: {{this.session.bargeIns}}</p>
      <div style="display: flex; flex-wrap: wrap; gap: 0.5rem">
        <Button
          style={{NO_TRANSITION}}
          @variant="outline"
          disabled={{this.cannotAccept}}
          {{on "click" this.accept}}
        >
          Server accepts
        </Button>
        <Button
          style={{NO_TRANSITION}}
          @variant="outline"
          disabled={{this.cannotAnswer}}
          {{on "click" this.answer}}
        >
          Model answers
        </Button>
        <Button
          style={{NO_TRANSITION}}
          @variant="outline"
          disabled={{this.cannotBargeIn}}
          {{on "click" this.bargeIn}}
        >
          User speaks over the answer
        </Button>
        <Button
          style={{NO_TRANSITION}}
          @variant="outline"
          disabled={{this.cannotBargeIn}}
          {{on "click" this.finish}}
        >
          Answer ends
        </Button>
      </div>
    </section>
  </template>
}

export const story = {
  name: 'Voice/Duplex with barge-in',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in Machines/Turn.
    const demo = new VoiceDemoHarness(env)
    await demo.button().press()
    await demo.state.should.equal('connecting')
    await demo.send('Server accepts')
    await demo.state.should.equal('listening')
    await demo.send('Model answers')
    await demo.state.should.equal('speaking')
    await demo.send('User speaks over the answer')
    await demo.state.should.equal('listening')
    await demo.text.should.include('Barge-ins: 1')
    await demo.send('Model answers')
    await demo.send('Answer ends')
    await demo.state.should.equal('listening')
    await demo.button().press()
    await demo.state.should.equal('idle')
  },
}

export const template = <template><DuplexDemo /></template>
