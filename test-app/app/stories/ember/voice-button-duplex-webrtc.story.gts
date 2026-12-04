// Realtime duplex over WebRTC. The model is OpenAI Realtime on a FakePeerConnection: the SDP
// answer comes from RecordedFetch, and the buttons of the story play the part of the server on
// the data channel. The remote audio track is a fake stream with a fake level.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Button } from '@ember-joinery/ember'
import { SpeechIndicator, VoiceButton } from '@foreman-ts/ember'
import { VoiceSession, openAIRealtimeWebRTC } from '@foreman-ts/voice'
import type { MediaStreamLike } from '@foreman-ts/voice'
import {
  FakeAmplitudeSource,
  FakeMediaStream,
  FakePeerConnection,
  RecordedFetch,
} from 'test-app/tests/voice/story-fakes'
import type { PlayContext } from '@jig-ts/harnessed'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'
import Canvas from '../support/canvas.gts'

export class DuplexWebRTCDemo extends Component {
  connections = FakePeerConnection.connections()
  microphone = new FakeMediaStream()
  remote = new FakeMediaStream()
  levels = new Map<MediaStreamLike, FakeAmplitudeSource>([
    [this.microphone, new FakeAmplitudeSource(0.45)],
    [this.remote, new FakeAmplitudeSource(0.8)],
  ])
  session = new VoiceSession({
    realtime: openAIRealtimeWebRTC({
      apiKey: 'ek_story',
      voice: 'marin',
      fetch: new RecordedFetch([{ body: 'v=0', status: 201 }]).fetch,
      peerConnection: this.connections.factory,
      getUserMedia: async () => this.microphone,
      analyse: stream => {
        const source = this.levels.get(stream) ?? new FakeAmplitudeSource()
        return {
          level: () => source.level(),
          bands: (count: number) => source.bands(count),
          waveform: (count: number) => source.waveform(count),
          close: () => {},
        }
      },
      play: () => () => {},
    }),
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

  get #channel() {
    return this.connections.last?.channel
  }

  accept = () => {
    this.#channel?.open()
  }
  answer = () => {
    this.connections.last?.remoteTrack(this.remote)
    this.#channel?.receive({ type: 'response.created' })
    this.#channel?.receive({ type: 'output_audio_buffer.started' })
  }
  bargeIn = () => {
    this.#channel?.receive({ type: 'input_audio_buffer.speech_started' })
    this.#channel?.receive({ type: 'output_audio_buffer.cleared' })
  }
  finish = () => {
    this.#channel?.receive({ type: 'response.done' })
    this.#channel?.receive({ type: 'output_audio_buffer.stopped' })
  }

  <template>
    <Canvas data-test-foreman data-state={{this.state}}>
      <div class="story-row story-row-wide">
        <SpeechIndicator
          @machine={{this.session.machine}}
          @amplitude={{this.session.amplitude}}
          @preset="orb"
        />
        <VoiceButton @session={{this.session}} @mode="duplex" />
      </div>
      <p>Barge-ins: {{this.session.bargeIns}}</p>
      <div class="story-row">
        <Button
          class="story-no-transition"
          @variant="outline"
          disabled={{this.cannotAccept}}
          {{on "click" this.accept}}
        >
          Data channel opens
        </Button>
        <Button
          class="story-no-transition"
          @variant="outline"
          disabled={{this.cannotAnswer}}
          {{on "click" this.answer}}
        >
          Model answers
        </Button>
        <Button
          class="story-no-transition"
          @variant="outline"
          disabled={{this.cannotBargeIn}}
          {{on "click" this.bargeIn}}
        >
          User speaks over the answer
        </Button>
        <Button
          class="story-no-transition"
          @variant="outline"
          disabled={{this.cannotBargeIn}}
          {{on "click" this.finish}}
        >
          Answer ends
        </Button>
      </div>
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/VoiceButton/Duplex over WebRTC',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in the turn machine story.
    const demo = new VoiceDemoHarness(env)
    await demo.button().press()
    await demo.state.should.equal('connecting')
    await demo.send('Data channel opens')
    await demo.state.should.equal('listening')
    await demo.send('Model answers')
    await demo.state.should.equal('speaking')
    await demo.indicator().state.should.equal('speaking')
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

export const template = <template><DuplexWebRTCDemo /></template>
