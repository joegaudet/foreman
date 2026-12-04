// The voice machine (ADR 0035). It holds the state of the voice of one chat: idle, listening,
// thinking, speaking, and for the realtime duplex mode, connecting. The VoiceButton and the
// SpeechIndicator read their state from it.
import { Machine, State, not, transition } from '@switchyard-ts/core'

export class VoiceStates extends State {
  declare private readonly brand: never
  /** No microphone and no output are open. */
  static Idle = VoiceStates.of('idle')
  /** A realtime session opens (duplex mode). */
  static Connecting = VoiceStates.of('connecting')
  /** The microphone is open and the user speaks. */
  static Listening = VoiceStates.of('listening')
  /** The speech goes to text, or the agent makes its answer. */
  static Thinking = VoiceStates.of('thinking')
  /** The output plays the answer. */
  static Speaking = VoiceStates.of('speaking')
  /** A step failed. `error` has the message. */
  static Error = VoiceStates.of('error')
}

/** The names of the states, in order. */
export const VOICE_STATES = [
  'idle',
  'connecting',
  'listening',
  'thinking',
  'speaking',
  'error',
] as const

/** The name of a state of the voice machine. */
export type VoiceState = (typeof VOICE_STATES)[number]

const ACTIVE = [
  VoiceStates.Connecting,
  VoiceStates.Listening,
  VoiceStates.Thinking,
  VoiceStates.Speaking,
]

export class VoiceMachine extends Machine<VoiceStates> {
  /** True while a realtime session is open: the machine listens again after it speaks. */
  duplex = false
  /** The message of the failure, in the `error` state. */
  error: string | null = null
  /** How many times the user spoke over the output (barge-in). */
  bargeIns = 0

  get isDuplex(): boolean {
    return this.duplex
  }

  /** The name of the current state. */
  get value(): VoiceState {
    return this.state.value as VoiceState
  }

  @transition({ from: VoiceStates.Idle, to: VoiceStates.Listening })
  listen() {}

  @transition({ from: VoiceStates.Idle, to: VoiceStates.Connecting })
  connect() {
    this.duplex = true
  }

  @transition({ from: VoiceStates.Connecting, to: VoiceStates.Listening })
  connected() {}

  /** The user stops speaking. The speech goes to text, then to the agent. */
  @transition({ from: VoiceStates.Listening, to: VoiceStates.Thinking })
  transcribe() {}

  /** The agent has nothing to say. */
  @transition({
    from: VoiceStates.Thinking,
    to: VoiceStates.Listening,
    guard: (m: VoiceMachine) => m.isDuplex,
  })
  @transition({
    from: VoiceStates.Thinking,
    to: VoiceStates.Idle,
    guard: not((m: VoiceMachine) => m.isDuplex),
  })
  finish() {}

  @transition({ from: [VoiceStates.Idle, VoiceStates.Thinking], to: VoiceStates.Speaking })
  @transition({
    from: VoiceStates.Listening,
    to: VoiceStates.Speaking,
    guard: (m: VoiceMachine) => m.isDuplex,
  })
  speak() {}

  @transition({
    from: VoiceStates.Speaking,
    to: VoiceStates.Listening,
    guard: (m: VoiceMachine) => m.isDuplex,
  })
  @transition({
    from: VoiceStates.Speaking,
    to: VoiceStates.Idle,
    guard: not((m: VoiceMachine) => m.isDuplex),
  })
  finishSpeaking() {}

  /** The user speaks over the output. The output stops and the machine listens. */
  @transition({ from: VoiceStates.Speaking, to: VoiceStates.Listening })
  bargeIn() {
    this.bargeIns += 1
  }

  @transition({
    from: [...ACTIVE, VoiceStates.Error],
    to: VoiceStates.Idle,
    guard: (m: VoiceMachine) => m.isDuplex,
  })
  disconnect() {
    this.duplex = false
  }

  @transition({ from: ACTIVE, to: VoiceStates.Idle })
  cancel() {
    this.duplex = false
  }

  @transition({ from: ACTIVE, to: VoiceStates.Error })
  fail(message: string) {
    this.error = message
  }

  @transition({ from: VoiceStates.Error, to: VoiceStates.Idle })
  reset() {
    this.error = null
    this.duplex = false
  }
}
