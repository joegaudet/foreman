// <VoiceButton>: the voice button of the chat (ADR 0037). Push to talk, toggle and duplex. The
// label, `aria-pressed` and `data-state` come from the voice machine of the session.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { waitForPromise } from '@ember/test-waiters'
import { Button } from '@ember-joinery/ember'
// Wires Switchyard into Ember: the reads of the machine are tracked.
import '@switchyard-ts/ember'
import type { VoiceSession, VoiceState } from '@foreman-ts/voice'

/** How the button works. */
export type VoiceButtonMode = 'push-to-talk' | 'toggle' | 'duplex'

/** The label of the button in each mode and state: it tells what a press does. */
export const VOICE_BUTTON_LABELS: Record<VoiceButtonMode, Record<VoiceState, string>> = {
  'push-to-talk': {
    idle: 'Hold to talk',
    connecting: 'Connecting',
    listening: 'Release to send',
    thinking: 'Thinking',
    speaking: 'Stop speaking',
    error: 'Try again',
  },
  toggle: {
    idle: 'Start talking',
    connecting: 'Connecting',
    listening: 'Stop and send',
    thinking: 'Thinking',
    speaking: 'Stop speaking',
    error: 'Try again',
  },
  duplex: {
    idle: 'Start voice chat',
    connecting: 'Connecting',
    listening: 'End voice chat',
    thinking: 'End voice chat',
    speaking: 'End voice chat',
    error: 'Try again',
  },
}

export interface VoiceButtonSignature {
  Args: {
    /** The voice session (`@foreman-ts/voice`). */
    session: VoiceSession
    /** The default is `push-to-talk`. */
    mode?: VoiceButtonMode
    /** Other labels, for each state (for example in another language). */
    labels?: Partial<Record<VoiceState, string>>
  }
  Element: HTMLSpanElement
}

const HOLD_KEYS = new Set([' ', 'Enter'])

export default class VoiceButton extends Component<VoiceButtonSignature> {
  get mode(): VoiceButtonMode {
    return this.args.mode ?? 'push-to-talk'
  }

  get state(): VoiceState {
    return this.args.session.state
  }

  get label(): string {
    return this.args.labels?.[this.state] ?? VOICE_BUTTON_LABELS[this.mode][this.state]
  }

  /** Toggle and duplex: true while the voice is on. Push to talk: no pressed state. */
  get pressed(): 'true' | 'false' | undefined {
    if (this.mode === 'push-to-talk') return undefined
    const active =
      this.mode === 'duplex'
        ? this.state !== 'idle' && this.state !== 'error'
        : this.state === 'listening'
    return active ? 'true' : 'false'
  }

  get variant(): 'default' | 'destructive' {
    return this.state === 'error' ? 'destructive' : 'default'
  }

  get disabled(): boolean {
    if (this.state === 'connecting') return true
    return this.state === 'thinking' && this.mode !== 'duplex'
  }

  get error(): string | null {
    return this.args.session.error
  }

  /**
   * True from a pointer or key press of push to talk until its click. The browser sends a
   * click after the press; push to talk already did the step on the press.
   */
  #pressed = false

  /** Tracks a short step for the test waiters. */
  #run(step: Promise<unknown> | void): void {
    if (step) void waitForPromise(step)
  }

  /** Push to talk: the press starts to listen, stops the speech, or resets after an error. */
  #press(): void {
    const { session } = this.args
    this.#pressed = true
    if (this.state === 'idle') this.#run(session.listen())
    else if (this.state === 'speaking') session.stopSpeaking()
    else if (this.state === 'error') session.reset()
  }

  #release(): void {
    if (this.state === 'listening') this.#run(this.args.session.stopListening())
  }

  pointerDown = (event: PointerEvent): void => {
    if (this.mode === 'push-to-talk' && event.button === 0) this.#press()
  }

  pointerUp = (): void => {
    if (this.mode === 'push-to-talk') this.#release()
  }

  keyDown = (event: KeyboardEvent): void => {
    if (this.mode !== 'push-to-talk' || !HOLD_KEYS.has(event.key)) return
    event.preventDefault()
    if (!event.repeat) this.#press()
  }

  keyUp = (event: KeyboardEvent): void => {
    if (this.mode !== 'push-to-talk' || !HOLD_KEYS.has(event.key)) return
    event.preventDefault()
    this.#release()
  }

  click = (): void => {
    const { session } = this.args
    if (this.mode === 'push-to-talk') {
      // A click with no press (for example from a screen reader) works as a toggle.
      if (this.#pressed) this.#pressed = false
      else this.#run(session.toggle())
      return
    }
    if (this.state === 'error') return session.reset()
    if (this.mode === 'toggle') return this.#run(session.toggle())
    // Duplex. The connection waits for the server, so a test waiter does not track it.
    if (this.state === 'idle') void session.connect()
    else session.disconnect()
  }

  <template>
    <span
      data-test-voice-button
      data-state={{this.state}}
      data-mode={{this.mode}}
      style='display: inline-flex; align-items: center; gap: 0.5rem'
      ...attributes
    >
      <Button
        type='button'
        @variant={{this.variant}}
        aria-pressed={{this.pressed}}
        disabled={{this.disabled}}
        {{on 'pointerdown' this.pointerDown}}
        {{on 'pointerup' this.pointerUp}}
        {{on 'pointerleave' this.pointerUp}}
        {{on 'pointercancel' this.pointerUp}}
        {{on 'keydown' this.keyDown}}
        {{on 'keyup' this.keyUp}}
        {{on 'click' this.click}}
      >{{this.label}}</Button>
      {{#if this.error}}
        <span
          role='alert'
          style='color: var(--destructive); font-size: 0.875rem'
        >{{this.error}}</span>
      {{/if}}
    </span>
  </template>
}
