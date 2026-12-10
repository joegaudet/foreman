// The agent contract suite (ADR 0004, ADR 0041). Each agent adapter passes it: AG-UI, A2A, the
// agent SDKs, ACP and stdio, and the loop agent on each provider. It does not depend on a test
// runner: each case is a name and an async function that throws on a failure. With Vitest:
//
//   for (const c of agentContract({ create })) it(c.name, c.run)
//
// `create` gets a scenario and gives an agent on a fake remote side (recorded streams, an
// injected fetch, a fake SDK or a fake child process) that acts as the scenario says:
//
// - `text`: the agent answers `CONTRACT.text`.
// - `history`: the agent gets `CONTRACT.history` and answers `CONTRACT.historyText`.
// - `tool`: the agent calls `CONTRACT.toolName` with `CONTRACT.toolArguments` (the remote side
//   runs it, or the adapter runs `context.tools`), gets `CONTRACT.toolResult`, then answers
//   `CONTRACT.toolText`.
// - `error`: the remote side fails with `CONTRACT.error`.
// - `cancel`: the agent streams some text, then waits until the signal aborts.
// - `approval` (only for agents that run Foreman tools): as `tool`, but the tool asks for an
//   approval and the person denies it. The agent then answers `CONTRACT.deniedText`.
import type { JsonObject, JsonValue, ProviderMessage } from '@foreman-ts/protocol'
import { checkMachineEvent } from '@foreman-ts/protocol'
import { ToolCallMachine, TurnMachine } from '@foreman-ts/machines'
import type { TokenUsage } from './budget'
import type { AgentTurnConfig, RemoteOutcome } from './agent-turn'
import { runAgentTurn } from './agent-turn'
import type { Agent, AgentEvent, RunOptions, TurnInput, TurnResult } from './runner'
import type { Tool } from './tools'

export type ContractScenario = 'text' | 'history' | 'tool' | 'error' | 'cancel' | 'approval'

export const CONTRACT_SCENARIOS: readonly ContractScenario[] = [
  'text',
  'history',
  'tool',
  'error',
  'cancel',
  'approval',
]

/** The values of the scenarios. The fake remote side of an adapter gives them. */
export const CONTRACT = {
  turnId: 'contract-turn',
  prompt: 'Say hello.',
  text: 'Hello from the agent.',
  history: [
    { role: 'user', content: [{ type: 'text', text: 'My name is Ada.' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'Hello, Ada.' }] },
    { role: 'user', content: [{ type: 'text', text: 'What is my name?' }] },
  ] as readonly ProviderMessage[],
  historyPrompt: 'What is my name?',
  historyText: 'Your name is Ada.',
  toolName: 'lookup',
  toolArguments: { query: 'foreman' } as Readonly<JsonObject>,
  toolResult: 'Foreman directs the crew.',
  toolText: 'The crew is ready.',
  deniedText: 'The call was denied.',
  error: 'The remote agent failed.',
  cancelText: 'Wait',
}

/** The Foreman tool of the `tool` and `approval` scenarios. */
export function contractTool(approval: 'auto' | 'ask' = 'auto'): Tool {
  return {
    name: CONTRACT.toolName,
    description: 'Finds a fact about a subject.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
    approval,
    run: () => CONTRACT.toolResult,
  }
}

export interface ContractContext {
  scenario: ContractScenario
  /** The Foreman tools of the scenario. An adapter that runs Foreman tools gives them to it. */
  tools: Tool[]
}

/** An agent, and what its fake remote side got. */
export interface ContractSubject {
  agent: Agent
  /** The texts that the remote side got, in order. One of them must hold the last user message. */
  received?(): readonly string[]
  /** Closes the fake remote side after the case. */
  dispose?(): void | Promise<void>
}

export interface AgentContractOptions {
  create(context: ContractContext): Agent | ContractSubject | Promise<Agent | ContractSubject>
  /** The scenarios to run. The default is all but `approval`. */
  scenarios?: readonly ContractScenario[]
  /** The longest time that a scenario can take. The default is 2000 ms. */
  timeoutMs?: number
}

export interface AgentContractCase {
  name: string
  run(): Promise<void>
}

function fail(message: string): never {
  throw new Error(`Agent contract: ${message}`)
}

function equal(actual: unknown, expected: unknown, what: string) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a !== e) fail(`${what}: expected ${e}, got ${a}`)
}

const isSubject = (value: Agent | ContractSubject): value is ContractSubject =>
  'agent' in value && typeof value.agent === 'object'

const userText = (text: string): ProviderMessage => ({
  role: 'user',
  content: [{ type: 'text', text }],
})

const textOf = (message: ProviderMessage) =>
  message.content.flatMap(part => (part.type === 'text' ? [part.text] : [])).join('')

interface Run {
  events: AgentEvent[]
  result: TurnResult
  turn: TurnMachine
}

function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Agent contract: ${what} did not stop in ${ms} ms`)),
      ms,
    )
    promise.then(
      value => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })
}

async function runAgent(
  agent: Agent,
  input: TurnInput,
  options: RunOptions,
  onEvent: (event: AgentEvent) => void,
  timeoutMs: number,
): Promise<Run> {
  const turn = new TurnMachine()
  const events: AgentEvent[] = []
  const consume = async () => {
    try {
      for await (const event of agent.run(input, { ...options, turn })) {
        events.push(event)
        onEvent(event)
      }
    } catch (error) {
      fail(`the agent threw: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  await withTimeout(consume(), timeoutMs, 'the turn')
  const last = events.at(-1)
  if (last?.type !== 'done') fail('the last event is not done')
  if (events.filter(event => event.type === 'done').length !== 1)
    fail('the agent gave more than one done event')
  return { events, result: last.result, turn }
}

/** The checks of every run: the machine events, the ids, the messages and the text. */
function checkRun(run: Run, turnId: string) {
  const { events, result, turn } = run
  const shadow = new TurnMachine()
  const calls = new Map<string, ToolCallMachine>()
  const announced = new Set<string>()
  const results = new Set<string>()
  for (const [index, event] of events.entries()) {
    if (event.type === 'tool-call') {
      if (announced.has(event.toolCall)) fail(`the tool call ${event.toolCall} came two times`)
      announced.add(event.toolCall)
    }
    if (event.type === 'tool-result') results.add(event.toolCall)
    if (event.type !== 'machine') continue
    const where = `event ${index} (${event.machine} ${event.event})`
    const problem = checkMachineEvent(event.machine, event.event, event.args)
    if (problem) fail(`${where} does not pass the protocol: ${problem}`)
    if (event.machine === 'turn') {
      if (event.id !== turnId) fail(`${where} has the turn id ${event.id}, not ${turnId}`)
      if (!shadow.can[event.event])
        fail(`${where}: the turn cannot take ${event.event} in ${shadow.state.value}`)
      shadow.send(event.event, ...event.args.map(String))
    } else {
      if (!announced.has(event.id))
        fail(`${where}: the tool call ${event.id} has no tool-call event before it`)
      const machine = calls.get(event.id) ?? new ToolCallMachine()
      calls.set(event.id, machine)
      if (!machine.can[event.event])
        fail(`${where}: the tool call cannot take ${event.event} in ${machine.state.value}`)
      machine.send(event.event, ...event.args.map(String))
    }
  }
  if (shadow.state.value !== result.state)
    fail(`the machine events end in ${shadow.state.value}, but the result is ${result.state}`)
  if (turn.state.value !== result.state)
    fail(
      `the turn machine of the caller is ${turn.state.value}, but the result is ${result.state}; the agent must drive the turn machine of the caller`,
    )
  for (const [id, machine] of calls)
    if (machine.state.value === 'succeeded' || machine.state.value === 'failed')
      if (!results.has(id)) fail(`the tool call ${id} ended with no tool-result event`)

  const idPattern = new RegExp(`^${turnId}-m(\\d+)$`)
  const messages = events.flatMap(event => (event.type === 'message' ? [event] : []))
  equal(
    messages.map(message => ({ id: message.id, message: message.message })),
    result.messages,
    'the message events and the messages of the result',
  )
  for (const [index, message] of messages.entries()) {
    const match = idPattern.exec(message.id)
    if (!match) fail(`the message id ${message.id} is not ${turnId}-m<n>`)
    if (Number(match[1]) !== index + 1) fail(`the message id ${message.id} is not in order`)
  }
  const texts = new Map<string, string>()
  for (const event of events)
    if (event.type === 'text-delta') {
      if (!idPattern.test(event.message)) fail(`the text-delta id ${event.message} is not valid`)
      texts.set(event.message, (texts.get(event.message) ?? '') + event.text)
    }
  for (const [id, text] of texts) {
    const message = messages.find(m => m.id === id)
    if (!message) continue
    if (textOf(message.message) !== text)
      fail(
        `the text-delta events of ${id} give "${text}", but the message has "${textOf(message.message)}"`,
      )
  }
}

/** The text of the last assistant message of the turn. */
function answerOf(result: TurnResult): string {
  const last = result.messages.filter(m => m.message.role === 'assistant').at(-1)
  return last ? textOf(last.message) : ''
}

function expectDone(run: Run, text: string) {
  equal(run.result.state, 'done', 'the state of the turn')
  equal(run.result.error, null, 'the error of the turn')
  equal(answerOf(run.result).trim(), text, 'the answer')
}

function toolCallsOf(run: Run) {
  return run.events.flatMap(event => (event.type === 'tool-call' ? [event] : []))
}

function callState(run: Run, id: string): string {
  const machine = new ToolCallMachine()
  for (const event of run.events)
    if (event.type === 'machine' && event.machine === 'tool-call' && event.id === id)
      machine.send(event.event, ...event.args.map(String))
  return String(machine.state.value)
}

const DESCRIPTIONS: Record<ContractScenario, string> = {
  text: 'answers with text, and drives the turn machine to done',
  history: 'sends the history and the last user message to the agent',
  tool: 'reports a tool call, its result, and the answer after it',
  error: 'gives a failure of the remote side as a failed turn, and does not throw',
  cancel: 'stops at once when the signal aborts, and cancels the turn',
  approval: 'asks for an approval of a Foreman tool, and continues after a denial',
}

/** The cases of the agent contract suite. */
export function agentContract(options: AgentContractOptions): AgentContractCase[] {
  const scenarios =
    options.scenarios ?? CONTRACT_SCENARIOS.filter(scenario => scenario !== 'approval')
  const timeoutMs = options.timeoutMs ?? 2000

  const scenarioCase = (scenario: ContractScenario): AgentContractCase => ({
    name: `${scenario}: ${DESCRIPTIONS[scenario]}`,
    run: async () => {
      const tools = [contractTool(scenario === 'approval' ? 'ask' : 'auto')]
      const made = await options.create({ scenario, tools })
      const subject: ContractSubject = isSubject(made) ? made : { agent: made }
      const { agent } = subject
      try {
        if (typeof agent.name !== 'string' || agent.name === '') fail('the agent has no name')
        const turnId = CONTRACT.turnId
        const history = scenario === 'history' ? [...CONTRACT.history] : [userText(CONTRACT.prompt)]
        const controller = new AbortController()
        const asked: string[] = []
        const runOptions: RunOptions = {
          signal: controller.signal,
          approve: async request => {
            asked.push(request.name)
            return { approved: false, reason: 'user' }
          },
        }
        const run = await runAgent(
          agent,
          { turnId, history },
          runOptions,
          event => {
            if (scenario === 'cancel' && event.type === 'text-delta') controller.abort()
          },
          timeoutMs,
        )
        checkRun(run, turnId)
        switch (scenario) {
          case 'text':
            expectDone(run, CONTRACT.text)
            equal(run.result.finishReason, 'stop', 'the finish reason')
            break
          case 'history': {
            expectDone(run, CONTRACT.historyText)
            const received = subject.received?.()
            if (received && !received.some(text => text.includes(CONTRACT.historyPrompt)))
              fail(
                `the remote side did not get the last user message; it got ${JSON.stringify(received)}`,
              )
            break
          }
          case 'tool': {
            expectDone(run, CONTRACT.toolText)
            const calls = toolCallsOf(run)
            if (calls.length !== 1) fail(`expected one tool call, got ${calls.length}`)
            equal(calls[0].name, CONTRACT.toolName, 'the name of the tool call')
            equal(calls[0].arguments, CONTRACT.toolArguments, 'the arguments of the tool call')
            equal(callState(run, calls[0].toolCall), 'succeeded', 'the state of the tool call')
            const outcome = run.events.find(
              event => event.type === 'tool-result' && event.toolCall === calls[0].toolCall,
            )
            if (outcome?.type !== 'tool-result' || !outcome.outcome.ok)
              fail('the tool call has no result that is ok')
            equal(outcome.outcome.text, CONTRACT.toolResult, 'the tool result')
            break
          }
          case 'approval': {
            expectDone(run, CONTRACT.deniedText)
            equal(asked, [CONTRACT.toolName], 'the approvals that the agent asked for')
            const calls = toolCallsOf(run)
            if (calls.length !== 1) fail(`expected one tool call, got ${calls.length}`)
            equal(callState(run, calls[0].toolCall), 'denied', 'the state of the tool call')
            break
          }
          case 'error':
            equal(run.result.state, 'error', 'the state of the turn')
            if (!run.result.error?.includes(CONTRACT.error))
              fail(`the error "${run.result.error}" does not include "${CONTRACT.error}"`)
            break
          case 'cancel':
            equal(run.result.state, 'cancelled', 'the state of the turn')
            equal(run.result.finishReason, 'cancelled', 'the finish reason')
            break
        }
      } finally {
        await subject.dispose?.()
      }
    },
  })

  return scenarios.map(scenarioCase)
}

/** One step of a scripted turn. */
export type ScriptStep =
  | { text: string }
  /** A thinking block with its signature. */
  | { thinking: string; signature: string }
  /** A call that the remote side runs, with its result. */
  | { toolCall: { id: string; name: string; arguments: JsonObject }; result: RemoteOutcome }
  /** A call of a Foreman tool that the agent runs here, with the approval policy. */
  | { localCall: { id: string; name: string; arguments: JsonObject } }
  | { usage: TokenUsage }
  | { error: string }
  /** Moves the turn to `streaming`, then waits until the signal aborts. */
  | { hang: true }

/**
 * An agent that plays a script: one list of steps for each turn. It is the reference agent of
 * the contract suite, and a fake agent for the tests of the server and the UI.
 */
export class ScriptedAgent implements Agent {
  readonly name: string
  /** The user texts of the history of the last turn. */
  received: string[] = []
  /** The input of each turn. */
  readonly inputs: TurnInput[] = []
  #script: (readonly ScriptStep[])[]
  #config: AgentTurnConfig

  constructor(
    name: string,
    script: readonly (readonly ScriptStep[])[],
    config: AgentTurnConfig = {},
  ) {
    this.name = name
    this.#script = [...script]
    this.#config = config
  }

  get remaining(): number {
    return this.#script.length
  }

  run(input: TurnInput, options: RunOptions = {}): AsyncGenerator<AgentEvent, TurnResult> {
    this.inputs.push(input)
    this.received = input.history
      .filter(message => message.role === 'user')
      .map(textOf)
      .filter(text => text !== '')
    const steps = this.#script.shift()
    if (steps === undefined) throw new Error(`ScriptedAgent: no script for turn ${input.turnId}`)
    return runAgentTurn(input, options, this.#config, async function* (turn) {
      for (const step of steps) {
        if ('text' in step) yield* turn.text(step.text)
        else if ('thinking' in step) yield* turn.thinking(step.thinking, step.signature)
        else if ('toolCall' in step) {
          const { id, name, arguments: args } = step.toolCall
          yield* turn.toolCall(id, name, args)
          await Promise.resolve()
          yield* turn.toolResult(id, step.result)
        } else if ('localCall' in step) {
          const { id, name, arguments: args } = step.localCall
          yield* turn.toolCall(id, name, args, { local: true })
          yield* turn.runTools()
        } else if ('usage' in step) yield* turn.usage(step.usage)
        else if ('error' in step) yield* turn.fail(step.error)
        else {
          yield* turn.start()
          const signal = turn.signal
          await new Promise<void>(resolve => {
            if (signal.aborted) resolve()
            signal.addEventListener('abort', () => resolve(), { once: true })
          })
        }
        await Promise.resolve()
      }
    })
  }
}

/** The script of `ScriptedAgent` for each scenario of the contract suite. */
export function contractScript(scenario: ContractScenario): ScriptStep[] {
  const call = { id: 'call-1', name: CONTRACT.toolName, arguments: CONTRACT.toolArguments }
  const result: JsonValue = CONTRACT.toolResult
  switch (scenario) {
    case 'text':
      return [{ text: 'Hello ' }, { text: 'from the agent.' }]
    case 'history':
      return [{ text: CONTRACT.historyText }]
    case 'tool':
      return [{ toolCall: call, result: { ok: true, value: result } }, { text: CONTRACT.toolText }]
    case 'approval':
      return [{ localCall: call }, { text: CONTRACT.deniedText }]
    case 'error':
      return [{ text: 'Part of an answer.' }, { error: CONTRACT.error }]
    case 'cancel':
      return [{ text: CONTRACT.cancelText }, { hang: true }]
  }
}

/** The modes of an agent with `config.conformance` (README of `@foreman-ts/conformance`). */
export const CONFORMANCE_MODES = ['wait', 'reply', 'ask'] as const
export type ConformanceMode = (typeof CONFORMANCE_MODES)[number]

/** The tool that the `ask` mode calls. */
export const CONFORMANCE_ASK_TOOL = 'conformance-ask'

const isConformanceMode = (mode: string): mode is ConformanceMode =>
  CONFORMANCE_MODES.some(item => item === mode)

/**
 * The agent of a server under conformance test: a `ScriptedAgent` with no model, for one turn.
 * - `wait`: the turn goes to `streaming` and waits until a stop.
 * - `reply`: one assistant message with a `thinking` part (`text` and `signature` are
 *   `conformance`) and the text `ok`.
 * - `ask`: a call of `conformance-ask` with `{}` (approval `ask`). It gives `"ok"`.
 */
export function conformanceAgent(name: string, mode: string): ScriptedAgent {
  if (!isConformanceMode(mode))
    throw new Error(`The conformance mode "${mode}" is not wait, reply or ask.`)
  const ask: Tool = {
    name: CONFORMANCE_ASK_TOOL,
    description: 'Asks a person to approve a call, for the conformance suite.',
    inputSchema: { type: 'object' },
    approval: 'ask',
    run: () => 'ok',
  }
  const steps: Record<ConformanceMode, ScriptStep[]> = {
    wait: [{ hang: true }],
    reply: [{ thinking: 'conformance', signature: 'conformance' }, { text: 'ok' }],
    ask: [{ localCall: { id: 'conformance-ask-1', name: CONFORMANCE_ASK_TOOL, arguments: {} } }],
  }
  return new ScriptedAgent(name, [steps[mode]], { tools: [ask] })
}
