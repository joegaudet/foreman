// <SpeechIndicator>: the audio-reactive indicator (ADR 0005, ADR 0037). It reads the amplitude
// on each animation frame and writes it into CSS custom properties of its element, so it does
// not render again on each frame. The state comes from the voice machine.
import Component from '@glimmer/component'
import { htmlSafe } from '@ember/template'
import type { SafeString } from '@ember/template'
import { modifier } from 'ember-modifier'
import type { ComponentLike } from '@glint/template'
import { SwitchyardAnnouncer } from '@switchyard-ts/ember'
import type { INDICATOR_PRESETS } from '@foreman-ts/protocol'
import type { AmplitudeSource, VoiceMachine, VoiceState } from '@foreman-ts/voice'

/** A preset of the indicator, as in the livery persona. */
export type IndicatorPreset = (typeof INDICATOR_PRESETS)[number]

/** Schedules the animation frames. The default is `requestAnimationFrame`. */
export interface FrameScheduler {
  request(callback: (time: number) => void): number
  cancel(id: number): void
}

/** The arguments of a host component in the slot of the indicator. */
export interface SpeechIndicatorSlotSignature {
  Args: {
    state: VoiceState
    amplitude: AmplitudeSource
    /** The level now, from 0 to 1. Call it on each animation frame. */
    level: () => number
  }
}

export interface SpeechIndicatorSignature {
  Args: {
    /** The voice machine (`VoiceSession.machine`). */
    machine: VoiceMachine
    /** The amplitude source (`VoiceSession.amplitude`). */
    amplitude: AmplitudeSource
    /** The default is `orb`. */
    preset?: IndicatorPreset
    /** A host component in place of the preset. It gets `@state`, `@amplitude` and `@level`. */
    component?: ComponentLike<SpeechIndicatorSlotSignature>
    frames?: FrameScheduler
    /** The default is the `prefers-reduced-motion` media query. */
    reducedMotion?: boolean
    /** Other labels, for each state. */
    labels?: Partial<Record<VoiceState, string>>
  }
  Element: HTMLDivElement
}

export const SPEECH_INDICATOR_LABELS: Record<VoiceState, string> = {
  idle: 'Voice is off',
  connecting: 'Connecting',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
  error: 'Voice error',
}

/** The level of each state when the indicator does not follow the amplitude. */
const FIXED_LEVEL: Record<VoiceState, number> = {
  idle: 0,
  connecting: 0.2,
  listening: 0.5,
  thinking: 0.3,
  speaking: 0.6,
  error: 0,
}

const BANDS = 5
const WAVE_POINTS = 32

/** The color of each state, from the custom properties that a livery can set. */
const COLOR: Record<VoiceState, string> = {
  idle: 'var(--foreman-indicator-idle-color, var(--muted-foreground))',
  connecting: 'var(--foreman-indicator-idle-color, var(--muted-foreground))',
  listening:
    'var(--foreman-indicator-listening-color, var(--foreman-indicator-color, var(--primary)))',
  thinking: 'var(--foreman-indicator-thinking-color, var(--muted-foreground))',
  speaking:
    'var(--foreman-indicator-speaking-color, var(--foreman-indicator-color, var(--primary)))',
  error: 'var(--foreman-indicator-error-color, var(--destructive))',
}

const browserFrames: FrameScheduler = {
  request: callback => requestAnimationFrame(callback),
  cancel: id => cancelAnimationFrame(id),
}

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const LEVEL = 'var(--foreman-indicator-level, 0)'
const SIZE = 'var(--foreman-indicator-size, 3rem)'
const RADIUS = 'var(--foreman-indicator-radius, 9999px)'
const STROKE = 'var(--foreman-indicator-stroke, 3px)'

const css = (rules: string): SafeString => htmlSafe(rules.replace(/\s+/g, ' ').trim())

const ORB_STYLE = css(`
  display: block; width: 100%; height: 100%; border-radius: ${RADIUS};
  background: currentColor;
  transform: scale(calc(0.55 + 0.45 * ${LEVEL}));
  opacity: calc(0.6 + 0.4 * ${LEVEL});
  box-shadow: 0 0 calc(${LEVEL} * 1.25rem) currentColor;
`)

const RING_STYLE = css(`
  display: block; width: 100%; height: 100%; box-sizing: border-box;
  border-radius: ${RADIUS}; border: ${STROKE} solid currentColor;
  background: var(--foreman-indicator-track, transparent);
  transform: scale(calc(0.7 + 0.3 * ${LEVEL}));
`)

const BARS_STYLE = css(`
  display: flex; align-items: center; justify-content: center;
  gap: var(--foreman-indicator-gap, 12%); width: 100%; height: 100%;
`)

const BAR_STYLES = Array.from({ length: BANDS }, (_, band) =>
  css(`
    display: block; width: 12%; border-radius: ${RADIUS}; background: currentColor;
    height: calc(18% + 82% * var(--foreman-indicator-band-${band}, ${LEVEL}));
  `),
)

const WAVE_STYLE = css(`display: block; width: 100%; height: 100%; overflow: visible`)
const WAVE_LINE_STYLE = css(`fill: none; stroke: currentColor; stroke-width: ${STROKE};
  stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke`)

const FLAT_WAVE = Array.from(
  { length: WAVE_POINTS },
  (_, i) => `${((i / (WAVE_POINTS - 1)) * 100).toFixed(1)},20`,
).join(' ')

interface DrawSignature {
  Element: HTMLElement
  Args: {
    Positional: [
      amplitude: AmplitudeSource,
      frames: FrameScheduler,
      state: VoiceState,
      reduced: boolean,
      preset: string,
    ]
  }
}

/** Writes the level (and the bands or the wave) into the element, on each frame. */
const draw = modifier<DrawSignature>((element, [amplitude, frames, state, reduced, preset]) => {
  const write = (level: number) => {
    element.style.setProperty('--foreman-indicator-level', level.toFixed(3))
    element.dataset['level'] = level.toFixed(2)
  }
  const live = !reduced && (state === 'listening' || state === 'speaking')
  if (!live) {
    write(FIXED_LEVEL[state])
    for (let band = 0; band < BANDS; band++)
      element.style.removeProperty(`--foreman-indicator-band-${band}`)
    element.querySelector('polyline')?.setAttribute('points', FLAT_WAVE)
    return
  }
  let id = 0
  const frame = () => {
    write(amplitude.level())
    if (preset === 'bars')
      amplitude.bands(BANDS).forEach((value, band) => {
        element.style.setProperty(`--foreman-indicator-band-${band}`, value.toFixed(3))
      })
    if (preset === 'waveform') {
      const points = amplitude
        .waveform(WAVE_POINTS)
        .map(
          (value, i) =>
            `${((i / (WAVE_POINTS - 1)) * 100).toFixed(1)},${(20 - value * 18).toFixed(1)}`,
        )
      element.querySelector('polyline')?.setAttribute('points', points.join(' '))
    }
    id = frames.request(frame)
  }
  id = frames.request(frame)
  return () => frames.cancel(id)
})

export default class SpeechIndicator extends Component<SpeechIndicatorSignature> {
  get state(): VoiceState {
    return this.args.machine.value
  }

  get preset(): IndicatorPreset | 'custom' {
    return this.args.component ? 'custom' : (this.args.preset ?? 'orb')
  }

  get reduced(): boolean {
    return this.args.reducedMotion ?? prefersReducedMotion()
  }

  get frames(): FrameScheduler {
    return this.args.frames ?? browserFrames
  }

  get labels(): Record<VoiceState, string> {
    return { ...SPEECH_INDICATOR_LABELS, ...this.args.labels }
  }

  get label(): string {
    return this.labels[this.state]
  }

  get style(): SafeString {
    const width = this.preset === 'waveform' ? `calc(${SIZE} * 2)` : SIZE
    return css(`
      display: inline-grid; place-items: center; vertical-align: middle;
      width: ${width}; height: ${SIZE}; color: ${COLOR[this.state]};
      ${this.reduced ? '' : 'transition: color 150ms linear;'}
    `)
  }

  get childStyle(): SafeString | undefined {
    return this.reduced ? undefined : css('transition: transform 80ms linear, opacity 80ms linear')
  }

  get isOrb(): boolean {
    return this.preset === 'orb'
  }
  get isBars(): boolean {
    return this.preset === 'bars'
  }
  get isRing(): boolean {
    return this.preset === 'ring'
  }
  get isWaveform(): boolean {
    return this.preset === 'waveform'
  }

  barStyles = BAR_STYLES

  level = (): number => this.args.amplitude.level()

  <template>
    <div
      data-test-speech-indicator
      data-state={{this.state}}
      data-preset={{this.preset}}
      data-motion={{if this.reduced 'reduced' 'full'}}
      data-level='0.00'
      role='img'
      aria-label={{this.label}}
      style={{this.style}}
      {{draw @amplitude this.frames this.state this.reduced this.preset}}
      ...attributes
    >
      {{#if @component}}
        <@component @state={{this.state}} @amplitude={{@amplitude}} @level={{this.level}} />
      {{else if this.isBars}}
        <span style={{BARS_STYLE}}>
          {{#each this.barStyles as |barStyle|}}
            <span style={{barStyle}}></span>
          {{/each}}
        </span>
      {{else if this.isRing}}
        <span style={{RING_STYLE}}></span>
      {{else if this.isWaveform}}
        <svg
          viewBox='0 0 100 40'
          preserveAspectRatio='none'
          style={{WAVE_STYLE}}
          aria-hidden='true'
        >
          <polyline points={{FLAT_WAVE}} style={{WAVE_LINE_STYLE}} />
        </svg>
      {{else if this.isOrb}}
        <span style={{ORB_STYLE}}></span>
      {{/if}}
    </div>
    <SwitchyardAnnouncer @machine={{@machine}} @messages={{this.labels}} />
  </template>
}
