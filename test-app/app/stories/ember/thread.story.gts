// The thread: the turns of the visible path. Text is Marquetry markdown; a gen-UI part renders
// with the Marquetry renderer and the Joinery catalog.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Thread } from '@foreman-ts/ember'
import { ThreadHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { converse, demo, script, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'

export class ThreadDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this)
    const { fake } = this.demo
    script(async () => {
      await converse(fake)
      await fake.userTurn({ id: 'u2', by: 'ben', parent: 'a1', text: 'Can you show a table?' })
      await fake.agentTurn({
        id: 'a2',
        by: 'coder',
        parent: 'u2',
        text: '| File | Purpose |\n| --- | --- |\n| `router.ts` | The routes |\n| `about.gts` | The page |\n\n> Keep each route small.',
      })
    })
  }

  <template>
    <div style="padding: 1rem; background: var(--background); color: var(--foreground)">
      <Thread @session={{this.demo.session}} />
    </div>
  </template>
}

export const story = {
  name: 'Chat/Thread',
  harness: ThreadHarness,
  play: async ({ env }: PlayContext<ThreadHarness>) => {
    const thread = new ThreadHarness(env)
    await thread.turnCount.should.equal(4)
    await thread.authors.should.eql(['Ana', 'Ada', 'Ben', 'Lin'])
    await thread.turns.nth(1).markdown.code.should.eql(["this.route('about')"])
    await thread.turns.nth(3).markdown.blocks.should.eql(['table', 'blockquote', 'paragraph'])
    await transitionsDone()
  },
}

export const template = <template><ThreadDemo /></template>
