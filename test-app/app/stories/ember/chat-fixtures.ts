// The data of the chat stories: a session on a FakeChatConnection, with agents, skills and a
// scripted conversation. It is not a story file, so Jig does not load it as a story.
import { waitForPromise } from '@ember/test-waiters'
import { ChatSession } from '@foreman-ts/ember'
import type { ChatAgent, ChatSkill } from '@foreman-ts/ember'
import { FakeChatConnection } from 'test-app/tests/chat/story-support'
import type { FakeCommand } from 'test-app/tests/chat/story-support'

export const AGENTS: ChatAgent[] = [
  {
    id: 'planner',
    name: 'Planner',
    description: 'Makes a plan.',
    persona: { name: 'Ada', accent: 'rgb(37, 99, 235)' },
  },
  {
    id: 'coder',
    name: 'Coder',
    description: 'Writes the code.',
    persona: { name: 'Lin', accent: 'rgb(22, 163, 74)' },
  },
  { id: 'critic', name: 'Critic', description: 'Finds problems.' },
]

export const SKILLS: ChatSkill[] = [
  {
    id: 'style',
    name: 'House style',
    description: 'The style guide.',
    pinned: true,
    enabled: true,
  },
  { id: 'sql', name: 'SQL helper', description: 'Writes SQL.', pinned: false, enabled: false },
  {
    id: 'ember',
    name: 'Ember expert',
    description: 'Knows Ember.',
    pinned: false,
    enabled: true,
    triggered: true,
  },
]

/**
 * Runs a script of the fake after the first render, because a render cannot change the data
 * that it reads. A test waiter holds `settled()` until the script ends. An error of the script
 * is an unhandled rejection, so the story test fails.
 */
export function script(run: () => Promise<void>): void {
  void waitForPromise(Promise.resolve().then(run))
}

/**
 * Waits until the CSS transitions end. A button that the script enabled fades in, and the axe
 * audit after the play function must read its final colors.
 */
export async function transitionsDone(): Promise<void> {
  await new Promise(resolve => requestAnimationFrame(resolve))
  const transitions = document.getAnimations().filter(a => a instanceof CSSTransition)
  await Promise.all(transitions.map(transition => transition.finished.catch(() => undefined)))
}

/** Waits until Ember renders the last change. */
export const nextRender = () => new Promise<void>(resolve => setTimeout(resolve, 0))

export interface Demo {
  session: ChatSession
  fake: FakeChatConnection
}

/**
 * A started session that stops with `owner`. `respond` answers the commands of the user, as a
 * server does.
 */
export function demo(
  owner: object,
  respond?: (command: FakeCommand, fake: FakeChatConnection) => void | Promise<void>,
): Demo {
  const fake = new FakeChatConnection({ session: 'story', settle: nextRender, respond })
  const session = ChatSession.for(owner, {
    id: 'story',
    user: { id: 'ana', name: 'Ana' },
    connection: fake,
    agents: AGENTS,
    skills: SKILLS,
  })
  return { session, fake }
}

/** A short conversation: a question, an answer in markdown, a tool call and a gen-UI part. */
export async function converse(fake: FakeChatConnection): Promise<void> {
  await fake.emit({
    type: 'presence',
    members: [
      { id: 'ana', kind: 'user', name: 'Ana' },
      { id: 'ben', kind: 'user', name: 'Ben' },
      { id: 'planner', kind: 'agent' },
    ],
    holder: null,
  })
  await fake.userTurn({ id: 'u1', by: 'ana', text: 'How do I add a route to an Ember app?' })
  await fake.agentTurn({
    id: 'a1',
    by: 'planner',
    parent: 'u1',
    costUsd: 0.0031,
    text: [
      'Use the **router** of the app. Three steps:',
      '',
      '1. Add the route to `app/router.ts`.',
      '2. Add a template in `app/templates/`.',
      '3. Link to it with `<LinkTo>`.',
      '',
      '```ts',
      "this.route('about')",
      '```',
    ].join('\n'),
    parts: [
      {
        type: 'ui',
        spec: {
          root: 'done',
          elements: {
            done: { type: 'Badge', props: { text: 'Plan ready', variant: 'secondary' } },
          },
        },
      },
    ],
  })
  await fake.resource({
    type: 'tool-call',
    id: 'c1',
    attributes: {
      name: 'search_docs',
      arguments: { query: 'ember router' },
      state: 'succeeded',
      result: { hits: 3 },
      error: null,
      trimmed: false,
      outputHandle: null,
    },
    relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
  })
}
