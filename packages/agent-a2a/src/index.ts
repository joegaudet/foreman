// Remote agents over A2A (ADR 0004, ADR 0043). `A2AAgent` is a Foreman `Agent` on an A2A agent.
// It reads the agent card, sends the last user message with `SendStreamingMessage`, and reads
// the stream: the artifacts and the direct messages are the answer, and a failed task fails the
// turn. A2A keeps the conversation of a context id on the remote side.
import { Role, TaskState } from '@a2a-js/sdk'
import type { Message, Part, SendMessageRequest, StreamResponse, Task } from '@a2a-js/sdk'
import {
  ClientFactory,
  ClientFactoryOptions,
  DefaultAgentCardResolver,
  JsonRpcTransportFactory,
  RestTransportFactory,
} from '@a2a-js/sdk/client'
import type { Client } from '@a2a-js/sdk/client'
import type { ProviderMessage } from '@foreman-ts/protocol'
import { runAgentTurn } from '@foreman-ts/core'
import type {
  Agent,
  AgentEvent,
  AgentTurn,
  RunOptions,
  TurnInput,
  TurnResult,
} from '@foreman-ts/core'

/** The part of the A2A client that the adapter uses. */
export type A2AClient = Pick<Client, 'sendMessageStream' | 'cancelTask'>

export interface A2AAgentConfig {
  name: string
  /** An A2A client. Without it, the adapter reads the agent card at `url` and makes one. */
  client?: A2AClient
  /** The base URL of the agent. The card is at `<url>/.well-known/agent-card.json`. */
  url?: string
  /** Another path of the agent card. */
  cardPath?: string
  /** The fetch of the card and the transports. The default is the global fetch. */
  fetch?: typeof fetch
  /** The A2A context id: the remote agent keeps the conversation of it. The default is the turn id. */
  contextId?: string | ((input: TurnInput) => string)
}

const textOfMessage = (message: ProviderMessage) =>
  message.content.flatMap(part => (part.type === 'text' ? [part.text] : [])).join('')

/** The text of A2A parts. A data part is JSON text. A file part is not text. */
function partsText(parts: readonly Part[] | undefined): string {
  return (parts ?? [])
    .map(part => {
      const content = part.content
      if (content?.$case === 'text') return content.value
      if (content?.$case === 'data') return JSON.stringify(content.value)
      return ''
    })
    .join('')
}

const FAILED = new Set<TaskState>([TaskState.TASK_STATE_FAILED, TaskState.TASK_STATE_REJECTED])
const WAITING = new Set<TaskState>([
  TaskState.TASK_STATE_INPUT_REQUIRED,
  TaskState.TASK_STATE_AUTH_REQUIRED,
])
const ANSWERED = new Set<TaskState>([
  TaskState.TASK_STATE_COMPLETED,
  TaskState.TASK_STATE_INPUT_REQUIRED,
  TaskState.TASK_STATE_AUTH_REQUIRED,
])

/** A Foreman agent on a remote A2A agent. */
export class A2AAgent implements Agent {
  readonly name: string
  readonly config: A2AAgentConfig
  #client: Promise<A2AClient> | null
  /** The task that waits for input (input-required or auth-required), by its context id. */
  #waiting = new Map<string, string>()

  constructor(config: A2AAgentConfig) {
    this.name = config.name
    this.config = config
    if (!config.client && !config.url) throw new Error('A2AAgent: give a client or a url')
    this.#client = config.client ? Promise.resolve(config.client) : null
  }

  /** The client. The first call reads the agent card. */
  client(): Promise<A2AClient> {
    if (this.#client) return this.#client
    const fetchImpl = this.config.fetch
    const options = fetchImpl ? { fetchImpl } : {}
    const factory = new ClientFactory(
      ClientFactoryOptions.createFrom(ClientFactoryOptions.default, {
        transports: [new JsonRpcTransportFactory(options), new RestTransportFactory(options)],
        cardResolver: new DefaultAgentCardResolver(options),
      }),
    )
    const url = this.config.url ?? ''
    const made = factory.createFromUrl(url, this.config.cardPath)
    this.#client = made
    made.catch(() => {
      if (this.#client === made) this.#client = null
    })
    return made
  }

  run(input: TurnInput, options: RunOptions = {}): AsyncGenerator<AgentEvent, TurnResult> {
    const config = this.config
    const contextId =
      typeof config.contextId === 'function'
        ? config.contextId(input)
        : (config.contextId ?? input.turnId)
    const lastUser = input.history.filter(message => message.role === 'user').at(-1)
    const text = lastUser ? textOfMessage(lastUser) : ''
    const getClient = () => this.client()
    const waiting = this.#waiting
    // The next message of the context continues a task that waits for input (ADR 0152).
    const openTask = waiting.get(contextId) ?? ''
    waiting.delete(contextId)
    const track = (id: string, status: Task['status']) => {
      if (status && WAITING.has(status.state)) waiting.set(contextId, id)
      else if (status) waiting.delete(contextId)
    }
    return runAgentTurn(input, options, {}, async function* (turn: AgentTurn) {
      const client = await getClient()
      const message: Message = {
        messageId: `${input.turnId}-u`,
        contextId,
        taskId: openTask,
        role: Role.ROLE_USER,
        parts: [
          {
            content: { $case: 'text', value: text },
            metadata: undefined,
            filename: '',
            mediaType: '',
          },
        ],
        metadata: undefined,
        extensions: [],
        referenceTaskIds: [],
      }
      const request: SendMessageRequest = {
        tenant: '',
        message,
        configuration: undefined,
        metadata: undefined,
      }
      let taskId: string | null = openTask || null
      let answered = false
      const signal = turn.signal
      const onAbort = () => {
        if (taskId !== null)
          void client
            .cancelTask({ tenant: '', id: taskId, metadata: undefined })
            .catch(() => undefined)
      }
      signal.addEventListener('abort', onAbort, { once: true })
      try {
        const stream: AsyncIterable<StreamResponse> = client.sendMessageStream(request, { signal })
        for await (const response of stream) {
          const payload = response.payload
          if (!payload) continue
          switch (payload.$case) {
            case 'message': {
              const piece = partsText(payload.value.parts)
              if (piece) answered = true
              yield* turn.text(piece)
              break
            }
            case 'task': {
              const task: Task = payload.value
              taskId = task.id
              const piece = partsText(task.artifacts.flatMap(artifact => artifact.parts))
              if (piece) answered = true
              yield* turn.text(piece)
              track(task.id, task.status)
              yield* statusEvents(turn, task.status, answered)
              break
            }
            case 'artifactUpdate': {
              taskId = payload.value.taskId || taskId
              const piece = partsText(payload.value.artifact?.parts)
              if (piece) answered = true
              yield* turn.text(piece)
              break
            }
            case 'statusUpdate':
              taskId = payload.value.taskId || taskId
              if (taskId !== null) track(taskId, payload.value.status)
              yield* statusEvents(turn, payload.value.status, answered)
              break
          }
        }
      } finally {
        signal.removeEventListener('abort', onAbort)
      }
    })
  }
}

/** The events of a task status: a failure throws; the message of an answer is text. */
function statusEvents(turn: AgentTurn, status: Task['status'], answered: boolean): AgentEvent[] {
  if (!status) return []
  const text = partsText(status.message?.parts)
  if (FAILED.has(status.state)) throw new Error(text || 'The A2A task failed.')
  if (status.state === TaskState.TASK_STATE_CANCELED)
    throw new Error(text || 'The A2A agent cancelled the task.')
  if (ANSWERED.has(status.state) && !answered) return turn.text(text)
  return []
}
