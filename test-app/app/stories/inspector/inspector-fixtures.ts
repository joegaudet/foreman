// The data of the inspector stories: a session on a FakeChatConnection with a trace between
// them, and a scripted conversation with usage, cost, a tool call and timed events. It is not
// a story file, so Jig does not load it as a story.
import { waitForPromise } from '@ember/test-waiters'
import { ChatSession } from '@foreman-ts/ember'
import type { ChatAgent } from '@foreman-ts/ember'
import { InspectorTrace } from '@foreman-ts/inspector'
import { FakeChatConnection, TimedEvents } from 'test-app/tests/inspector/story-support'

export const AGENTS: ChatAgent[] = [
  {
    id: 'planner',
    name: 'Planner',
    persona: { name: 'Ada', accent: 'rgb(37, 99, 235)' },
  },
  { id: 'coder', name: 'Coder', persona: { name: 'Lin', accent: 'rgb(22, 163, 74)' } },
]

const START = '2026-12-04T09:00:00.000Z'

/** Waits until Ember renders the last change. */
const nextRender = () => new Promise<void>(resolve => setTimeout(resolve, 0))

export interface InspectorDemo {
  session: ChatSession
  trace: InspectorTrace
  fake: FakeChatConnection
  clock: TimedEvents
}

/** A started session with a trace, that stops with `owner`. */
export function inspectorDemo(owner: object): InspectorDemo {
  const fake = new FakeChatConnection({ session: 'story', settle: nextRender })
  const trace = new InspectorTrace()
  const session = ChatSession.for(owner, {
    id: 'story',
    user: { id: 'ana', name: 'Ana' },
    connection: trace.wrap(fake),
    agents: AGENTS,
  })
  return { session, trace, fake, clock: new TimedEvents(fake, START) }
}

/**
 * Runs a script after the first render. A test waiter holds `settled()` until the script ends.
 */
export function script(run: () => Promise<void>): void {
  void waitForPromise(Promise.resolve().then(run))
}

function turn(
  id: string,
  author: 'user' | 'agent',
  by: string,
  parent: string | null,
  extra: Record<string, unknown> = {},
): unknown {
  return {
    type: 'turn',
    id,
    attributes: { state: 'pending', author, authorId: by, createdAt: START, ...extra },
    relationships: { parent: { data: parent === null ? null : { type: 'turn', id: parent } } },
  }
}

function message(turnId: string, role: 'user' | 'assistant', text: string): unknown {
  return {
    type: 'message',
    id: `${turnId}-m`,
    attributes: { role, parts: [{ type: 'text', text }], createdAt: START },
    relationships: { turn: { data: { type: 'turn', id: turnId } } },
  }
}

/**
 * A question, an answer of the planner with a tool call, and an answer of the coder. Each step
 * has a time, so the inspector shows the latency of the turns and of the tool call.
 */
export async function converse({ fake, clock }: InspectorDemo): Promise<void> {
  await fake.resource(
    turn('u1', 'user', 'ana', null, { state: 'done' }),
    message('u1', 'user', 'Add an about page to the app.'),
  )
  await fake.resource(
    turn('a1', 'agent', 'planner', 'u1', {
      usage: { inputTokens: 2400, outputTokens: 120, cacheReadTokens: 1800, cacheWriteTokens: 0 },
      costUsd: 0.0061,
    }),
  )
  await clock.session$('submit', ['planner', 'coder'])
  await clock.advance(180).turn$('a1', 'stream')
  await fake.resource({
    type: 'tool-call',
    id: 'c1',
    attributes: { name: 'search_docs', arguments: { query: 'ember router' }, state: 'proposed' },
    relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
  })
  await clock.advance(220).turn$('a1', 'requestTool', 'c1')
  await clock.advance(20).toolCall$('c1', 'run')
  await clock.advance(340).toolCall$('c1', 'succeed')
  await clock.turn$('a1', 'receiveToolResult', 'c1')
  await clock.advance(260).delta('a1', 'Add a route, then a template. ')
  await clock.advance(400).delta('a1', 'Lin writes the code.')
  await clock.advance(300).turn$('a1', 'finish')
  await clock.session$('agentDone')
  await fake.resource(
    turn('a2', 'agent', 'coder', 'a1', {
      usage: { inputTokens: 3100, outputTokens: 260, cacheReadTokens: 2400, cacheWriteTokens: 500 },
      costUsd: 0.0094,
    }),
  )
  await clock.advance(50).turn$('a2', 'stream')
  await clock.advance(900).delta('a2', "this.route('about')")
  await clock.advance(1100).turn$('a2', 'finish')
  await clock.session$('agentDone')
}
