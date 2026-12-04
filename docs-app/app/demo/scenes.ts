// The recorded scenes of the demo (ADR 0180): multi-agent turns, history operations, a gen-UI
// part that Marquetry renders, and an approval with a form step. Each scene is a recorded
// session that `RecordedConnection` plays. The frames are written by hand in the shapes of the
// Node server (`docs/protocol.md`). They do not come from a live model.
import type { ChatAgent, ChatCommand } from '@foreman-ts/ember'
import type { JsonValue, MessagePart } from '@foreman-ts/protocol'
import type { Frame, Ids, Recording } from './recorded-connection.ts'

/** The id of a scene. `chat` is the scene of `LocalConnection`. */
export type SceneId = 'chat' | 'agents' | 'history' | 'ui' | 'approvals'

export interface Scene {
  id: Exclude<SceneId, 'chat'>
  /** The name in the menu. */
  name: string
  agents: ChatAgent[]
  /** The agents that the picker selects at the start. */
  selected?: string[]
  /** The recorded prompts, in the order of the buttons. */
  prompts: string[]
  recording: Recording
}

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
const toolCall$ = (id: string, event: string, ...args: JsonValue[]) =>
  machine('tool-call', id, event, ...args)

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

// ---- the scenes ----

/** Two agents answer one message in turn (`round-robin`). */
const agents: Scene = {
  id: 'agents',
  name: 'Two agents',
  agents: [
    { id: 'planner', name: 'Planner', description: 'Makes a plan.' },
    { id: 'critic', name: 'Critic', description: 'Finds problems.' },
  ],
  selected: ['planner', 'critic'],
  prompts: ['Plan a launch.'],
  recording: {
    start: () => [session$('setMode', 'round-robin')],
    answer(command, ids) {
      if (command.type !== 'message') return null
      if (command.text.trim() !== 'Plan a launch.') {
        return exchange(ids, command.parent, command.text, 'planner', SCENE_NOTE)
      }
      const user = ids('turn')
      const plan = ids('turn')
      return [
        ...userTurn(user, command.parent, command.text),
        session$('submit', command.agents),
        ...agentAnswer(
          plan,
          user,
          'planner',
          '1. Write the notes.\n2. Tag the release.\n3. Tell the users.',
        ),
        session$('agentDone'),
        ...agentAnswer(
          ids('turn'),
          plan,
          'critic',
          'The plan has no way back. Add a date for the rollback.',
        ),
        session$('agentDone'),
      ]
    },
  },
}

/** The recorded answers of the history scene, by the text of the user. */
const HISTORY_ANSWERS: Record<string, string> = {
  'Name a color.': 'Blue.',
  'Name a fruit.': 'A pear.',
}
/** The new answers of each regenerate, in order. */
const REGENERATED = ['Green.', 'Red.', 'Amber.']

function historyScene(): Scene {
  let regenerated = 0
  const answerFor = (text: string) => HISTORY_ANSWERS[text.trim()] ?? SCENE_NOTE
  return {
    id: 'history',
    name: 'History',
    agents: [{ id: 'helper', name: 'Helper' }],
    prompts: ['Name a color.'],
    recording: {
      answer(command, ids) {
        switch (command.type) {
          case 'message':
          case 'edit':
            return exchange(ids, command.parent, command.text, 'helper', answerFor(command.text))
          case 'regenerate': {
            if (command.parent === null) return null
            const text = REGENERATED[regenerated % REGENERATED.length] ?? 'Blue.'
            regenerated += 1
            return [
              session$('submit', [command.agent]),
              ...agentAnswer(ids('turn'), command.parent, command.agent, text),
              session$('agentDone'),
            ]
          }
          default:
            return null
        }
      },
    },
  }
}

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

/** A gen-UI part in the answer. */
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

function approval(
  id: string,
  turnId: string,
  kind: string,
  prompt: string,
  options: string[] | null,
  toolCall: string | null,
): Frame {
  return {
    resource: {
      type: 'approval',
      id,
      attributes: { kind, prompt, options, state: 'pending', answer: null },
      relationships: {
        turn: { data: { type: 'turn', id: turnId } },
        toolCall: { data: toolCall === null ? null : { type: 'tool-call', id: toolCall } },
      },
    },
  }
}

function answered(id: string, answer: JsonValue): Frame {
  return { resource: { type: 'approval', id, attributes: { state: 'answered', answer } } }
}

function toolCall(id: string, turnId: string, attributes: Record<string, unknown>): Frame {
  return {
    resource: {
      type: 'tool-call',
      id,
      attributes,
      relationships: { turn: { data: { type: 'turn', id: turnId } } },
    },
  }
}

/** A tool call that waits for an approval, then a form step. */
function approvalsScene(): Scene {
  /** The ids of the turn that waits, of its tool call, and of the two human steps. */
  let open: { turn: string; call: string; approval: string; form: string } | null = null
  const end = (turnId: string, text: string): Frame[] => [
    delta(turnId, text),
    turn$(turnId, 'finish'),
    message(turnId, 'assistant', [{ type: 'text', text: `I can book room 4. ${text}` }]),
    session$('agentDone'),
  ]
  return {
    id: 'approvals',
    name: 'Approvals',
    agents: [{ id: 'booker', name: 'Booker' }],
    prompts: ['Book a room.'],
    recording: {
      answer(command, ids) {
        if (command.type === 'message') {
          if (command.text.trim() !== 'Book a room.' || open !== null) {
            return exchange(ids, command.parent, command.text, 'booker', SCENE_NOTE)
          }
          const user = ids('turn')
          const agent = ids('turn')
          open = { turn: agent, call: ids('call'), approval: ids('approval'), form: ids('form') }
          return [
            ...userTurn(user, command.parent, command.text),
            session$('submit', ['booker']),
            turn(agent, user, 'booker', 'agent'),
            turn$(agent, 'stream'),
            delta(agent, 'I can book room 4. '),
            turn$(agent, 'requestTool', open.call),
            toolCall(open.call, agent, {
              name: 'book_room',
              arguments: { room: 4 },
              state: 'proposed',
            }),
            approval(open.approval, agent, 'approval', 'Run book_room?', null, open.call),
            toolCall$(open.call, 'requestApproval'),
            turn$(agent, 'requestHuman', 'approval'),
          ]
        }
        if (command.type !== 'answer' || open === null) return null
        const step = open
        if (command.approval === step.approval && command.answer === 'deny') {
          open = null
          return [
            answered(step.approval, 'deny'),
            toolCall$(step.call, 'deny', 'user'),
            turn$(step.turn, 'answerHuman'),
            turn$(step.turn, 'receiveToolResult', step.call),
            ...end(step.turn, 'I did not book the room.'),
          ]
        }
        if (command.approval === step.approval) {
          return [
            answered(step.approval, command.answer),
            toolCall$(step.call, 'approve'),
            turn$(step.turn, 'answerHuman'),
            toolCall(step.call, step.turn, { result: { room: 4, held: true } }),
            toolCall$(step.call, 'succeed'),
            turn$(step.turn, 'receiveToolResult', step.call),
            approval(
              step.form,
              step.turn,
              'form',
              'Who is the room for, and on what day?',
              ['Name', 'Day'],
              null,
            ),
            turn$(step.turn, 'requestHuman', 'form'),
          ]
        }
        if (command.approval !== step.form) return null
        open = null
        const values = command.answer as Record<string, JsonValue>
        return [
          answered(step.form, command.answer),
          turn$(step.turn, 'answerHuman'),
          ...end(
            step.turn,
            `Room 4 is yours, ${String(values['Name'])}, on ${String(values['Day'])}.`,
          ),
        ]
      },
    },
  }
}

/** The recorded scenes, in the order of the menu. Each call gives new scenes. */
export function recordedScenes(): Scene[] {
  return [agents, historyScene(), ui, approvalsScene()]
}
