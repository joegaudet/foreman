// The session recorder, the replay provider and the eval runner of Foreman (ADRs 0067, 0068).
export { RECORDING_FORMAT, parseRecording, stringifyRecording } from './recording'
export type { RecordedExchange, Recording } from './recording'
export { SessionRecorder } from './recorder'
export type { SessionRecorderOptions } from './recorder'
export { ReplayProvider, stableJson } from './replay'
export type { ReplayOptions } from './replay'
export {
  check,
  maxCostUsd,
  maxDurationMs,
  maxInputTokens,
  maxOutputTokens,
  maxSteps,
  textContains,
  textExcludes,
  toolCalled,
  toolNotCalled,
  turnState,
} from './checks'
export type { Check, CheckOutcome, CheckResult } from './checks'
export { JUDGE_INSTRUCTIONS, llmJudge } from './judge'
export type { LlmJudgeOptions } from './judge'
export { runEval } from './config'
export type { CheckSpec, EvalCaseSpec, EvalConfig } from './config'
export { formatReport, runEvals } from './runner'
export type {
  AgentTarget,
  CaseReport,
  CaseRun,
  CaseToolCall,
  EvalCase,
  EvalOptions,
  EvalReport,
  ProviderTarget,
} from './runner'
