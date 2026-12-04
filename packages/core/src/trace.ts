// The tracer seam of the turn runner (ADR 0065). The runner makes one span for each request
// to the model and one span for each tool run, with the attribute names of the OpenTelemetry
// GenAI semantic conventions. Core has no OpenTelemetry dependency: the host gives a
// `TurnTracer`, and `@foreman-ts/server` makes one from an OpenTelemetry tracer.

/** A value of a span attribute. */
export type SpanValue = string | number | boolean | readonly string[]

export type SpanAttributes = Readonly<Record<string, SpanValue>>

export interface SpanOptions {
  /** `client` for a request to a model, `internal` for work in the process. */
  kind: 'client' | 'internal'
  attributes: SpanAttributes
}

/** One span. The runner calls `end` once, also after `fail`. */
export interface TraceSpan {
  setAttributes(attributes: SpanAttributes): void
  /** Marks the span as failed, with the message of the error. */
  fail(message: string): void
  end(): void
}

/** Starts the spans of a turn. A span starts as a child of the span of the turn, if any. */
export interface TurnTracer {
  startSpan(name: string, options: SpanOptions): TraceSpan
}

/**
 * The attribute names of the OpenTelemetry GenAI semantic conventions (semantic-conventions
 * 1.45), and the Foreman attributes. The conventions have no cost attribute, so Foreman adds
 * `foreman.cost_usd`.
 */
export const GEN_AI = {
  operationName: 'gen_ai.operation.name',
  providerName: 'gen_ai.provider.name',
  requestModel: 'gen_ai.request.model',
  requestMaxTokens: 'gen_ai.request.max_tokens',
  requestTemperature: 'gen_ai.request.temperature',
  responseFinishReasons: 'gen_ai.response.finish_reasons',
  usageInputTokens: 'gen_ai.usage.input_tokens',
  usageOutputTokens: 'gen_ai.usage.output_tokens',
  usageCacheReadTokens: 'gen_ai.usage.cache_read.input_tokens',
  usageCacheCreationTokens: 'gen_ai.usage.cache_creation.input_tokens',
  agentId: 'gen_ai.agent.id',
  agentName: 'gen_ai.agent.name',
  conversationId: 'gen_ai.conversation.id',
  toolName: 'gen_ai.tool.name',
  toolCallId: 'gen_ai.tool.call.id',
  toolType: 'gen_ai.tool.type',
  errorType: 'error.type',
  costUsd: 'foreman.cost_usd',
  turnId: 'foreman.turn.id',
  turnState: 'foreman.turn.state',
} as const

/** The names of the GenAI operations that Foreman traces. */
export const GEN_AI_OPERATIONS = {
  chat: 'chat',
  executeTool: 'execute_tool',
  invokeAgent: 'invoke_agent',
} as const
