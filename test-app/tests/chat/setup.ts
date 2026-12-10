// The setup of the chat render tests: a session on a fake connection. Each change of the fake
// waits for `settled`, so the next read sees the new render.
import { settled } from '@ember/test-helpers'
import { ChatSession } from '@foreman-ts/ember'
import type { ChatAgent, ChatSessionOptions, ChatSkill } from '@foreman-ts/ember'
import { ember } from '@harnessed-ts/ember'
import { ConnectionHarness, FakeChatConnection } from '@foreman-ts/test-support'
import type { FakeChatConnectionOptions } from '@foreman-ts/test-support'

export const AGENTS: ChatAgent[] = [
  {
    id: 'planner',
    name: 'Planner',
    description: 'Makes a plan.',
    persona: { name: 'Ada the planner', accent: 'rgb(37, 99, 235)' },
  },
  { id: 'coder', name: 'Coder', description: 'Writes the code.' },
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

export interface Setup {
  fake: FakeChatConnection
  /** Reads the commands that the session sent to the fake. */
  server: ConnectionHarness
  session: ChatSession
}

/** A started session on a fake connection. Call `session.stop()` at the end of the test. */
export function setupSession(
  options: Partial<ChatSessionOptions> = {},
  fakeOptions: Partial<FakeChatConnectionOptions> = {},
): Setup {
  const fake = new FakeChatConnection({ session: 's1', settle: settled, ...fakeOptions })
  const session = new ChatSession({
    id: 's1',
    user: { id: 'ana', name: 'Ana' },
    connection: fake,
    agents: AGENTS,
    skills: SKILLS,
    ...options,
  }).start()
  return { fake, session, server: new ConnectionHarness(ember(), fake) }
}
