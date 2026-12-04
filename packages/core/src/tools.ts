// The tool router: it keeps the tools of an agent, gives their definitions to the context
// builder, decides the approval of each call, runs the call and trims a long output.
import type { JsonObject, JsonValue, ProviderTool } from '@foreman-ts/protocol'
import Ajv2020 from 'ajv/dist/2020.js'
import type { ErrorObject, ValidateFunction } from 'ajv/dist/2020.js'
import type { ApprovalDecision, ApprovalPolicy, ToolApproval } from './approvals'
import { decideApproval } from './approvals'
import type { TrimOptions } from './trim'
import { FETCH_OUTPUT_TOOL, outputSlice, trimOutput } from './trim'

export interface ToolContext {
  toolCallId: string
  turnId: string
  /** Aborts when the turn stops. */
  signal: AbortSignal
}

/**
 * A tool of an agent. `run` gives a JSON value. A tool that runs in a client, in a webhook or
 * in a bridge (ADR 0008) has a `run` that sends the call there and waits for the result.
 */
export interface Tool {
  name: string
  description: string
  /** The JSON Schema of the arguments. */
  inputSchema: JsonObject
  /** The approval policy (ADR 0009). The default is `auto`. */
  approval?: ToolApproval | ApprovalPolicy
  run(args: JsonObject, context: ToolContext): Promise<JsonValue> | JsonValue
}

/** A call of a tool that the model made. */
export interface ToolCallRequest {
  id: string
  name: string
  arguments: JsonObject
}

/**
 * The result of a call. `value` is the result as data. `text` is what the model gets: a
 * string result as it is, other values as JSON, and a trimmed output with its notice.
 */
export type ToolOutcome =
  | { ok: true; value: JsonValue; text: string; trimmed: boolean; handle: string | null }
  | { ok: false; error: string }

export interface ToolRouterOptions {
  /** Trim outputs above a limit. The router then has the `fetch_output` tool too. */
  trim?: TrimOptions
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

// Not strict: tool schemas come from MCP servers, registries and SDKs with extra keywords.
// `addUsedSchema: false`: a schema with an `$id` can compile again in the next turn.
const ajv = new Ajv2020({ allErrors: true, strict: false, addUsedSchema: false })

/** The compiled schemas, by their JSON text: one compile for each distinct schema. */
const compiled = new Map<string, ValidateFunction | null>()

/** One problem of the arguments, as a short sentence. */
function problemOf(error: ErrorObject): string {
  const where = error.instancePath === '' ? 'the arguments' : error.instancePath
  const params: Record<string, unknown> = error.params
  if (error.keyword === 'required')
    return `${where} must have the property "${String(params.missingProperty)}"`
  if (error.keyword === 'additionalProperties')
    return `${where} must not have the property "${String(params.additionalProperty)}"`
  return `${where} ${error.message ?? 'is not valid'}`
}

/** Compiles the schema of a tool, or gives null when it does not compile (no check then). */
function compile(schema: JsonObject): ValidateFunction | null {
  const key = JSON.stringify(schema)
  if (compiled.has(key)) return compiled.get(key) ?? null
  const { $schema: _dialect, ...rest } = schema
  let validate: ValidateFunction | null
  try {
    validate = ajv.compile(rest)
  } catch {
    validate = null
  }
  compiled.set(key, validate)
  return validate
}

/**
 * Checks the arguments of a call against the JSON Schema of its tool (ADR 0110). Gives null when
 * they are valid (or the schema does not compile), or the error for the model. The Node server
 * uses it for the `runTurn` seam (ADR 0193).
 */
export function checkToolArguments(
  name: string,
  schema: JsonObject,
  args: JsonObject,
): string | null {
  const validate = compile(schema)
  if (!validate || validate(args)) return null
  const problems = (validate.errors ?? []).map(problemOf).join('; ')
  return `The arguments of the tool ${name} are not valid: ${problems}. Correct the arguments and call the tool again.`
}

function fetchOutputTool(trim: TrimOptions): Tool {
  return {
    name: FETCH_OUTPUT_TOOL,
    description:
      'Reads more of a tool output that was trimmed. Give the handle and the offset from the notice of the output.',
    inputSchema: {
      type: 'object',
      properties: {
        handle: { type: 'string' },
        offset: { type: 'integer', minimum: 0 },
      },
      required: ['handle'],
    },
    run: async args => {
      const handle = String(args.handle)
      const output = await trim.store.get(handle)
      if (output === undefined) throw new Error(`No output has the handle ${handle}.`)
      const offset = typeof args.offset === 'number' ? args.offset : 0
      return outputSlice(output, handle, offset, trim.limit)
    },
  }
}

export class ToolRouter {
  #tools = new Map<string, Tool>()
  #trim: TrimOptions | undefined

  constructor(tools: readonly Tool[] = [], options: ToolRouterOptions = {}) {
    this.#trim = options.trim
    for (const tool of tools) this.add(tool)
    if (options.trim) this.add(fetchOutputTool(options.trim))
  }

  add(tool: Tool): void {
    if (this.#tools.has(tool.name)) throw new Error(`ToolRouter: the tool ${tool.name} exists`)
    this.#tools.set(tool.name, tool)
  }

  get(name: string): Tool | undefined {
    return this.#tools.get(name)
  }

  /** The definitions for the model, in the order of their names (a stable prefix). */
  definitions(): ProviderTool[] {
    return [...this.#tools.values()]
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
      .map(({ name, description, inputSchema }) => ({ name, description, inputSchema }))
  }

  /** The approval of a call. A call of an unknown tool is `auto`: it then fails. */
  approval(name: string, args: JsonObject): ApprovalDecision {
    return decideApproval(this.#tools.get(name)?.approval, args)
  }

  /**
   * Checks the arguments of a call against the JSON Schema of its tool. Gives null when they
   * are valid (or the tool is unknown, or its schema does not compile), or the error for the
   * model. The runners check before the approval, so nobody approves a call that cannot run.
   */
  check(call: ToolCallRequest): string | null {
    const tool = this.#tools.get(call.name)
    return tool ? checkToolArguments(tool.name, tool.inputSchema, call.arguments) : null
  }

  async run(call: ToolCallRequest, context: ToolContext): Promise<ToolOutcome> {
    const tool = this.#tools.get(call.name)
    if (!tool) return { ok: false, error: `The tool ${call.name} does not exist.` }
    const invalid = this.check(call)
    if (invalid !== null) return { ok: false, error: invalid }
    let value: JsonValue
    try {
      value = await tool.run(call.arguments, context)
    } catch (error) {
      return { ok: false, error: messageOf(error) }
    }
    const text = typeof value === 'string' ? value : JSON.stringify(value)
    if (!this.#trim || tool.name === FETCH_OUTPUT_TOOL)
      return { ok: true, value, text, trimmed: false, handle: null }
    return { ok: true, value, ...(await trimOutput(text, this.#trim)) }
  }
}
