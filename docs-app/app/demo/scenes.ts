// The scenes of the demo (ADR 0180, ADR 0184): multi-agent turns, history operations, a gen-UI
// part that Marquetry renders, and an approval with a form step. The agents, history and
// approvals scenes run core agents on `LocalConnection`, with recorded provider streams. The
// gen-UI scene plays a recorded session on `RecordedConnection`, because a core agent cannot
// give a `ui` part. The frames of that recording are written by hand in the shapes of the Node
// server (`docs/protocol.md`). They do not come from a live model.
import { LoopAgent, runAgentTurn } from '@foreman-ts/core'
import type { Agent, Tool } from '@foreman-ts/core'
import { ReplayProvider, parseRecording } from '@foreman-ts/evals'
import type { ChatAgent, ChatCommand } from '@foreman-ts/ember'
import type { JsonValue, MessagePart, TurnMode } from '@foreman-ts/protocol'
import type { Frame, Ids, Recording } from './recorded-connection.ts'
import { DEMO_MODEL } from './recordings.ts'

/** The id of a scene. `chat` is the scene of the chat of the demo. */
export type SceneId = 'chat' | 'agents' | 'history' | 'ui' | 'approvals'

interface SceneBase {
  id: Exclude<SceneId, 'chat'>
  /** The name in the menu. */
  name: string
  agents: ChatAgent[]
  /** The agents that the picker selects at the start. */
  selected?: string[]
  /** The turn mode at the start. */
  mode?: TurnMode
  /** The recorded prompts, in the order of the buttons. */
  prompts: string[]
}

/**
 * A scene on `LocalConnection` (`agentFor` gives the agent of each agent turn), or a recorded
 * session on `RecordedConnection` (only the gen-UI scene).
 */
export type Scene = SceneBase &
  (
    | { agentFor: (text: string, agent: string) => Agent; recording?: never }
    | { recording: Recording; agentFor?: never }
  )

/** The id of the session of each recorded scene. Each scene has its own `ChatSession`. */
export const SCENE_SESSION = 'scene'
/** The user of the demo. */
const USER = 'visitor'
const AT = '2026-12-04T10:00:00.000Z'
const ZERO_USAGE = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }

/** The answer to a typed text that a scene has no recording for. */
export const SCENE_NOTE = 'This scene plays a recorded session. Select the prompt below.'

// ---- the frames ----

const machine = (kind: string, id: string, event: string, ...args: JsonValue[]): Frame => ({
  event: { type: 'machine', machine: kind, id, event, args },
})
const session$ = (event: string, ...args: JsonValue[]) =>
  machine('session', SCENE_SESSION, event, ...args)
const turn$ = (id: string, event: string, ...args: JsonValue[]) =>
  machine('turn', id, event, ...args)

function turn(id: string, parent: string | null, by: string, author: 'user' | 'agent'): Frame {
  return {
    resource: {
      type: 'turn',
      id,
      attributes: {
        state: author === 'user' ? 'done' : 'pending',
        author,
        authorId: by,
        humanKind: null,
        usage: ZERO_USAGE,
        costUsd: 0,
        createdAt: AT,
      },
      relationships: {
        session: { data: { type: 'session', id: SCENE_SESSION } },
        parent: { data: parent === null ? null : { type: 'turn', id: parent } },
      },
    },
  }
}

function message(turnId: string, role: 'user' | 'assistant', parts: MessagePart[]): Frame {
  return {
    resource: {
      type: 'message',
      id: `${turnId}-m`,
      attributes: { role, parts, createdAt: AT },
      relationships: { turn: { data: { type: 'turn', id: turnId } } },
    },
  }
}

const delta = (turnId: string, text: string): Frame => ({
  event: { type: 'token.delta', turn: turnId, message: `${turnId}-m`, text },
})

/** A user turn with its text. */
function userTurn(id: string, parent: string | null, text: string): Frame[] {
  return [turn(id, parent, USER, 'user'), message(id, 'user', [{ type: 'text', text }])]
}

/** An agent turn that streams its text and ends. `parts` follow the text. */
function agentAnswer(
  id: string,
  parent: string,
  agent: string,
  text: string,
  parts: MessagePart[] = [],
): Frame[] {
  const half = Math.ceil(text.length / 2)
  return [
    turn(id, parent, agent, 'agent'),
    turn$(id, 'stream'),
    delta(id, text.slice(0, half)),
    delta(id, text.slice(half)),
    turn$(id, 'finish'),
    message(id, 'assistant', [{ type: 'text', text }, ...parts]),
  ]
}

/** One agent answers a user text: the user turn, the agent turn, and the session events. */
function exchange(
  ids: Ids,
  parent: string | null,
  text: string,
  agent: string,
  answer: string,
): Frame[] {
  const user = ids('turn')
  return [
    ...userTurn(user, parent, text),
    session$('submit', [agent]),
    ...agentAnswer(ids('turn'), user, agent, answer),
    session$('agentDone'),
  ]
}

/** The text of a message command, or null for another command. */
const textOf = (command: ChatCommand) => (command.type === 'message' ? command.text.trim() : null)

// ---- the scenes on LocalConnection ----

/** An agent that streams one recorded answer, in two chunks, with the pace of the demo. */
function answerAgent(name: string, text: string, paceMs: number): Agent {
  const half = Math.ceil(text.length / 2)
  const recording = parseRecording({
    format: 'foreman-recording',
    version: 1,
    name,
    recordedAt: AT,
    exchanges: [
      {
        provider: 'anthropic',
        request: { model: DEMO_MODEL, messages: [] },
        chunks: [
          { type: 'text-delta', text: text.slice(0, half) },
          { type: 'text-delta', text: text.slice(half) },
          { type: 'usage', inputTokens: 40, outputTokens: 12 },
          { type: 'finish', reason: 'stop' },
        ],
      },
    ],
    events: [],
  })
  return new LoopAgent({
    name,
    provider: new ReplayProvider(recording, { chunkDelayMs: paceMs }),
    model: DEMO_MODEL,
  })
}

/** The recorded answers of the two agents scene. */
const PLAN: Record<string, string> = {
  planner: '1. Write the notes.\n2. Tag the release.\n3. Tell the users.',
  critic: 'The plan has no way back. Add a date for the rollback.',
}

/** Two agents answer one message in turn (`round-robin`). */
function agentsScene(paceMs: number): Scene {
  return {
    id: 'agents',
    name: 'Two agents',
    agents: [
      { id: 'planner', name: 'Planner', description: 'Makes a plan.' },
      { id: 'critic', name: 'Critic', description: 'Finds problems.' },
    ],
    selected: ['planner', 'critic'],
    mode: 'round-robin',
    prompts: ['Plan a launch.'],
    agentFor: (text, agent) =>
      answerAgent(
        agent,
        text.trim() === 'Plan a launch.' ? (PLAN[agent] ?? SCENE_NOTE) : SCENE_NOTE,
        paceMs,
      ),
  }
}

/** The recorded answers of the history scene, by the text of the user. Each new answer is the next one. */
const HISTORY_ANSWERS: Record<string, string[]> = {
  'Name a color.': ['Blue.', 'Green.', 'Red.', 'Amber.'],
  'Name a fruit.': ['A pear.'],
}

/** Regenerate, the branch navigator and edit. */
function historyScene(paceMs: number): Scene {
  const asked = new Map<string, number>()
  return {
    id: 'history',
    name: 'History',
    agents: [{ id: 'helper', name: 'Helper' }],
    prompts: ['Name a color.'],
    agentFor(text, agent) {
      const answers = HISTORY_ANSWERS[text.trim()] ?? [SCENE_NOTE]
      const count = asked.get(text.trim()) ?? 0
      asked.set(text.trim(), count + 1)
      return answerAgent(agent, answers[count % answers.length] ?? SCENE_NOTE, paceMs)
    },
  }
}

/** The tool of the approvals scene. The policy `ask` needs an approval. */
const BOOK_ROOM: Tool = {
  name: 'book_room',
  description: 'Books a room.',
  inputSchema: { type: 'object', properties: { room: { type: 'number' } } },
  approval: 'ask',
  run: () => ({ room: 4, held: true }),
}

/** The form step after the approval. */
const WHO = {
  type: 'object',
  properties: { Name: { type: 'string' }, Day: { type: 'string' } },
  required: ['Name', 'Day'],
}

/**
 * The agent of the approvals scene: a tool call that waits for an approval, then a form step.
 * `LoopAgent` does not ask for forms (ADR 0158), so the agent uses `AgentTurn` directly.
 */
function bookerAgent(text: string): Agent {
  return {
    name: 'booker',
    run: (input, options) =>
      runAgentTurn(input, options ?? {}, { tools: [BOOK_ROOM] }, async function* (turn) {
        if (text.trim() !== 'Book a room.') {
          yield* turn.text(SCENE_NOTE)
          return
        }
        yield* turn.text('I can book room 4. ')
        yield* turn.toolCall('c1', 'book_room', { room: 4 }, { local: true })
        const results = yield* turn.runTools()
        if (results.some(part => part.type === 'tool-result' && part.isError === true)) {
          yield* turn.text('I did not book the room.')
          return
        }
        const form = yield* turn.askForm('who', 'Who is the room for, and on what day?', WHO)
        yield* turn.text(
          form.submitted
            ? `Room 4 is yours, ${String(form.values['Name'])}, on ${String(form.values['Day'])}.`
            : 'I did not book the room.',
        )
      }),
  }
}

/** A tool call that waits for an approval, then a form step. */
const approvals: Scene = {
  id: 'approvals',
  name: 'Approvals',
  agents: [{ id: 'booker', name: 'Booker' }],
  prompts: ['Book a room.'],
  agentFor: text => bookerAgent(text),
}

// ---- the gen-UI scene on RecordedConnection ----

/** The ui part of the forecast: a Joinery card with a table, as a Marquetry spec. */
const FORECAST: MessagePart = {
  type: 'ui',
  spec: {
    root: 'card',
    elements: {
      card: { type: 'Card', props: { title: 'Oslo, the next three days' }, children: ['table'] },
      table: {
        type: 'Table',
        props: {
          columns: [
            { key: 'day', label: 'Day' },
            { key: 'sky', label: 'Sky' },
            { key: 'celsius', label: '°C', align: 'end' },
          ],
          rows: [
            { day: 'Thursday', sky: 'Sunny', celsius: 4 },
            { day: 'Friday', sky: 'Snow', celsius: -2 },
            { day: 'Saturday', sky: 'Cloudy', celsius: 1 },
          ],
        },
      },
    },
  },
}

/** A gen-UI part in the answer. A core agent cannot give a `ui` part, so this scene plays a recording. */
const ui: Scene = {
  id: 'ui',
  name: 'Generative UI',
  agents: [{ id: 'forecaster', name: 'Forecaster' }],
  prompts: ['Show the forecast.'],
  recording: {
    answer(command, ids) {
      const text = textOf(command)
      if (text === null || command.type !== 'message') return null
      if (text !== 'Show the forecast.') {
        return exchange(ids, command.parent, command.text, 'forecaster', SCENE_NOTE)
      }
      const user = ids('turn')
      return [
        ...userTurn(user, command.parent, command.text),
        session$('submit', ['forecaster']),
        ...agentAnswer(ids('turn'), user, 'forecaster', 'Here is the forecast for Oslo.', [
          FORECAST,
        ]),
        session$('agentDone'),
      ]
    },
  },
}

/** The scenes, in the order of the menu. Each call gives new scenes. `paceMs` is the wait before each recorded chunk. */
export function recordedScenes(paceMs: number): Scene[] {
  return [agentsScene(paceMs), historyScene(paceMs), ui, approvals]
}
