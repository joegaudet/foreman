// The three parts of wave 3 together: <Livery> applies the default livery, <Launcher> holds the
// chat inline, and <Chat> has a <VoiceButton> in its `actions` block. The fake server and the
// fake speech to text come from the chat and the voice stories.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Chat, Launcher, Livery, VoiceButton } from '@foreman-ts/ember'
import { VoiceSession } from '@foreman-ts/voice'
import { ChatHarness } from 'test-app/tests/chat/story-support'
import { FakeSpeechToText } from 'test-app/tests/voice/story-fakes'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'
import { LauncherHarness } from 'test-app/tests/livery/harnesses'
import type { PlayContext } from '@jig-ts/harnessed'
import { converse, demo, script, transitionsDone } from '../ember/chat-fixtures.ts'
import type { Demo } from '../ember/chat-fixtures.ts'

export class WorkbenchDemo extends Component {
  demo: Demo
  voice = new VoiceSession({ stt: new FakeSpeechToText() })

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this)
    const { fake } = this.demo
    script(() => converse(fake))
  }

  <template>
    <section data-test-foreman data-state={{this.voice.state}}>
      <Livery as |l|>
        <div style="height: 36rem">
          <Launcher @options={{l.launcher}} @mode="inline" @header="Foreman">
            <Chat @session={{this.demo.session}}>
              <:actions><VoiceButton @session={{this.voice}} @mode="toggle" /></:actions>
            </Chat>
          </Launcher>
        </div>
      </Livery>
    </section>
  </template>
}

export const story = {
  name: 'Foreman/Workbench',
  harness: ChatHarness,
  play: async ({ env }: PlayContext<ChatHarness>) => {
    // shortcut: as in Machines/Turn, the checks use new harnesses on the same env, because the
    // step wrapper of @jig-ts/harnessed 0.2.0 returns promises with no `should`.
    const launcher = new LauncherHarness(env)
    await launcher.state.should.equal('embedded')
    await launcher.title.should.equal('Foreman')
    const chat = new ChatHarness(env)
    await chat.state.should.equal('idle')
    await chat.thread.turnCount.should.equal(2)
    const button = new VoiceDemoHarness(env).button()
    await button.state.should.equal('idle')
    await button.press()
    await button.state.should.equal('listening')
    await button.press()
    await button.state.should.equal('idle')
    await transitionsDone()
  },
}

export const template = <template><WorkbenchDemo /></template>
