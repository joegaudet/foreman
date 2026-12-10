// A chat session on a FakeChatConnection for one story. `@script` plays the server after the
// first render, `@respond` answers the commands of the user, and `@agents` selects the agents.
// The block gets the session, so a story shows only the part that it is about.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import type {
  ChatApproval,
  ChatPersona,
  ChatSession,
  ChatToolCall,
  ChatTurn,
} from '@foreman-ts/ember'
import type { JsonValue } from '@foreman-ts/protocol'
import type { FakeChatConnection, FakeCommand } from 'test-app/tests/chat/story-support'
import Canvas from '../support/canvas.gts'
import { demo, script } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'

export type ChatScript = (fake: FakeChatConnection, session: ChatSession) => Promise<void>
export type ChatRespond = (command: FakeCommand, fake: FakeChatConnection) => void | Promise<void>

export interface ChatDemoSignature {
  Args: {
    script?: ChatScript
    respond?: ChatRespond
    agents?: string[]
  }
  Blocks: { default: [ChatSession] }
  Element: HTMLElement
}

export default class ChatDemo extends Component<ChatDemoSignature> {
  demo: Demo

  constructor(owner: Owner, args: ChatDemoSignature['Args']) {
    super(owner, args)
    this.demo = demo(this, args.respond)
    if (args.agents) this.demo.session.selectAgents(args.agents)
    const run = args.script
    const { fake, session } = this.demo
    if (run) script(() => run(fake, session))
  }

  <template>
    <Canvas ...attributes>{{yield this.demo.session}}</Canvas>
  </template>
}

/** The turn at `index` of the visible path, or undefined. */
export const turnAt = (session: ChatSession, index: number): ChatTurn | undefined =>
  session.turns[index]

/** The persona of the author of a turn. */
export const personaOf = (session: ChatSession, turn: ChatTurn): ChatPersona =>
  session.personaOf(turn)

/** All the tool calls of the first turn. */
export const toolCallsOf = (session: ChatSession): readonly ChatToolCall[] =>
  session.turns[0]?.toolCalls ?? []

/** All the human steps of the first turn. */
export const approvalsOf = (session: ChatSession): readonly ChatApproval[] =>
  session.turns[0]?.approvals ?? []

/** Sends the answer of a human step. */
export const answerWith =
  (session: ChatSession) =>
  (approval: ChatApproval, answer: JsonValue): void => {
    void session.answer(approval, answer)
  }

/** A tool call of the turn `a1`, as a resource of the store feed. */
export const toolCall = (id: string, attributes: Record<string, unknown>) => ({
  type: 'tool-call',
  id,
  attributes,
  relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
})

/** A pending human step of the turn `a1`, as a resource of the store feed. */
export const humanStep = (
  id: string,
  kind: 'approval' | 'choice' | 'form',
  prompt: string,
  options: string[] | null,
) => ({
  type: 'approval',
  id,
  attributes: { kind, prompt, options, state: 'pending', answer: null },
  relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
})
