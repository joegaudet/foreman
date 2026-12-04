// `foreman chat`: a plain terminal UI on the same protocol as the Ember chat (ADR 0031, ADR
// 0033). The commands go over the JSON:API: a message is a user turn, its user message, and an
// agent turn (ADR 0027). An answer is a PATCH of the approval. The events come over Dovetail in
// the room of the session: the CLI writes each `token.delta`, asks the user for each pending
// approval, and waits for the end of the agent turn.
import type { Command } from 'commander'
import type { SessionEvent } from '@foreman-ts/protocol'
import type { ApiRecord, ForemanApi } from './api'
import { recordOf } from './api'
import { DovetailLink } from './dovetail'
import { CliError, CliExit } from './io'
import type { Context, ServerSettings } from './io'
import { lineReader } from './lines'
import type { LineReader } from './lines'

export interface ChatOptions extends ServerSettings {
  agent?: string
  user?: string
  session?: string
  title?: string
  message?: string
}

/** The end of an agent turn. */
interface TurnEnd {
  state: 'done' | 'error' | 'cancelled'
  message?: string
}

const END_EVENTS: Record<string, TurnEnd['state']> = {
  finish: 'done',
  fail: 'error',
  cancel: 'cancelled',
}

const ref = (type: string, id: string) => ({ data: { type, id } })

/** The agent of the chat: by name or id, or the only agent of the registry. */
async function chatAgent(api: ForemanApi, name: string | undefined): Promise<ApiRecord> {
  if (name !== undefined) {
    const agent = await api.find('agent', name)
    if (agent === null) throw new CliError(`No agent has the id or name ${name}.`)
    return agent
  }
  const agents = await api.list('agent')
  const only = agents[0]
  if (agents.length !== 1 || only === undefined)
    throw new CliError(
      agents.length === 0
        ? 'The registry has no agent. Add one with "foreman agent add".'
        : 'The registry has more than one agent. Choose one with --agent.',
    )
  return only
}

/** One chat in a session. */
class ChatSession {
  readonly #context: Context
  readonly #api: ForemanApi
  readonly #link: DovetailLink
  readonly #lines: LineReader
  readonly #session: string
  readonly #user: string
  readonly #agent: ApiRecord
  readonly #ends = new Map<string, TurnEnd>()
  readonly #endWaiters = new Map<string, (end: TurnEnd) => void>()
  readonly #answered = new Set<string>()
  readonly #speaking = new Set<string>()
  #approvals: Promise<void> = Promise.resolve()

  constructor(options: {
    context: Context
    api: ForemanApi
    link: DovetailLink
    lines: LineReader
    session: string
    user: string
    agent: ApiRecord
  }) {
    this.#context = options.context
    this.#api = options.api
    this.#link = options.link
    this.#lines = options.lines
    this.#session = options.session
    this.#user = options.user
    this.#agent = options.agent
    this.#link.onEvent(event => this.#event(event))
    this.#link.onFeed((_room, op) => {
      if (op.op !== 'upsert') return
      const record = recordOf(op.document.data)
      if (record?.type === 'approval' && record.attributes['state'] === 'pending')
        this.#approvals = this.#approvals.then(() => this.#approve(record))
    })
  }

  get agentName(): string {
    const name = this.#agent.attributes['name']
    return typeof name === 'string' ? name : this.#agent.id
  }

  #event(event: SessionEvent): void {
    if (event.type === 'token.delta') {
      if (!this.#speaking.has(event.turn)) {
        this.#speaking.add(event.turn)
        this.#context.out(`${this.agentName}: `)
      }
      this.#context.out(event.text)
      return
    }
    if (event.type === 'machine' && event.machine === 'turn') {
      const state = END_EVENTS[event.event]
      if (state === undefined) return
      const first = event.args[0]
      const end: TurnEnd =
        state === 'error' && typeof first === 'string' ? { state, message: first } : { state }
      this.#ends.set(event.id, end)
      this.#endWaiters.get(event.id)?.(end)
    }
  }

  /** Asks the user to approve or deny a tool call, and sends the answer. */
  async #approve(approval: ApiRecord): Promise<void> {
    if (this.#answered.has(approval.id)) return
    this.#answered.add(approval.id)
    const prompt = approval.attributes['prompt']
    const callId = approval.relationships?.['toolCall']?.data
    const call =
      callId !== null && callId !== undefined && !Array.isArray(callId)
        ? await this.#api.get('tool-call', callId.id)
        : null
    const args = call === null ? '' : ` ${JSON.stringify(call.attributes['arguments'] ?? {})}`
    this.#context.out(`\n${typeof prompt === 'string' ? prompt : 'Approve?'}${args} [y/N] `)
    const line = await this.#lines.next()
    const yes = line !== null && /^\s*y(es)?\s*$/i.test(line)
    await this.#api.update('approval', approval.id, { answer: yes ? 'approve' : 'deny' })
    this.#context.out(yes ? 'Approved.\n' : 'Denied.\n')
  }

  /** Sends one message and waits for the end of the agent turn. */
  async send(text: string): Promise<TurnEnd> {
    const userTurn = await this.#api.create(
      'turn',
      { author: 'user', authorId: this.#user },
      { session: ref('session', this.#session) },
    )
    await this.#api.create(
      'message',
      { role: 'user', parts: [{ type: 'text', text }] },
      { turn: ref('turn', userTurn.id) },
    )
    const agentTurn = await this.#api.create(
      'turn',
      { author: 'agent', authorId: this.#agent.id },
      { session: ref('session', this.#session) },
    )
    const end = await new Promise<TurnEnd>(resolve => {
      const known = this.#ends.get(agentTurn.id)
      if (known !== undefined) return resolve(known)
      this.#endWaiters.set(agentTurn.id, resolve)
      this.#link.onClose(() => resolve({ state: 'error', message: 'The connection closed.' }))
    })
    this.#endWaiters.delete(agentTurn.id)
    await this.#approvals
    if (this.#speaking.has(agentTurn.id)) this.#context.out('\n')
    if (end.state === 'error') this.#context.out(`The turn failed: ${end.message ?? 'no reason'}\n`)
    if (end.state === 'cancelled') this.#context.out('The turn stopped.\n')
    return end
  }
}

/** Runs a chat. It gives the exit code. */
export async function runChat(context: Context, options: ChatOptions): Promise<number> {
  const user = options.user ?? context.env['FOREMAN_USER']
  if (user === undefined || user === '')
    throw new CliError(
      'A chat needs the id of the user: give --user or set FOREMAN_USER. It is the authorId of each user turn.',
    )
  const api = context.api(options)
  const agent = await chatAgent(api, options.agent)
  let session: string
  if (options.session !== undefined) {
    const record = await api.get('session', options.session)
    if (record === null) throw new CliError(`No session has the id ${options.session}.`)
    session = record.id
  } else {
    const record = await api.create('session', {
      mode: 'strict',
      ...(options.title === undefined ? {} : { title: options.title }),
    })
    session = record.id
  }
  const { baseUrl, token } = context.settings(options)
  const link = await DovetailLink.connect({
    baseUrl,
    fetch: context.fetch,
    ...(token === undefined ? {} : { token }),
  })
  const lines = lineReader(context.io.stdin ?? process.stdin)
  try {
    await link.join(`session:${session}`)
    const chat = new ChatSession({ context, api, link, lines, session, user, agent })
    if (options.message !== undefined) {
      const end = await chat.send(options.message)
      return end.state === 'done' ? 0 : 1
    }
    context.out(`Chat with ${chat.agentName} in the session ${session}. Type /exit to stop.\n`)
    for (;;) {
      context.out('> ')
      const line = await lines.next()
      if (line === null || /^\/(exit|quit)\s*$/.test(line.trim())) break
      if (line.trim() === '') continue
      await chat.send(line)
      if (link.isClosed) return 1
    }
    return 0
  } finally {
    lines.close()
    link.close()
  }
}

/** Adds `chat` to the program. */
export function chatCommand(context: Context, program: Command): void {
  program
    .command('chat')
    .description(
      'Chat with an agent in the terminal: send a message, read the agent turn as it streams, and approve or deny tool calls.',
    )
    .option('-a, --agent <name>', 'The agent, by name or id. Default: the only agent.')
    .option('-u, --user <id>', 'The id of the user, as the server knows it. Default: FOREMAN_USER.')
    .option('-s, --session <id>', 'Continue this session. Default: a new session.')
    .option('--title <title>', 'The title of a new session.')
    .option('-m, --message <text>', 'Send this one message, wait for the turn, and stop.')
    .action(async (_options: unknown, cmd: Command) => {
      const options: ChatOptions = cmd.optsWithGlobals()
      const code = await runChat(context, options)
      if (code !== 0) throw new CliExit(code)
    })
}
