# 0037: The voice components

Status: accepted, 2026-12-04. Milestone M5. It adds to ADR 0005 and ADR 0006.

## Decision

- **VoiceButton** takes a `VoiceSession` and a mode: `push-to-talk` (press and hold with the
  pointer, or hold Space or Enter), `toggle` (one press to start, one press to stop) and
  `duplex` (one press to connect, one press to disconnect). It is a Joinery `Button`. Its
  label, `aria-pressed` and `data-state` come from the voice machine. An error shows as an
  alert, and the next press resets the machine. In push to talk, the press does the step, and
  the click that follows it does nothing; a click with no press (for example from a screen
  reader) works as a toggle. The duplex connection waits for the server, so no test waiter
  tracks it.
- **Context in Ember.** The context fields of a machine are not tracked (an open item of wave
  3). `VoiceSession.error` and `VoiceSession.bargeIns` read the state first, so Ember renders
  them again on each transition.
- **SpeechIndicator** takes the machine and an amplitude source. It reads the amplitude on each
  animation frame and writes it into CSS custom properties of its element. It does not render
  again on each frame, and it keeps no status of its own. The frame scheduler is an argument
  (the default is `requestAnimationFrame`), so tests use `ManualFrames` from test-support.
- **Presets** `orb`, `bars`, `ring`, `waveform` (the `INDICATOR_PRESETS` of the protocol). A
  `@component` argument replaces the preset with a host component that gets `@amplitude`,
  `@state` and `@level` (a function).
- **Livery.** The colors, the size and the shape come from CSS custom properties with Joinery
  token defaults, so a livery sets them with CSS and the component does not import
  `@foreman-ts/livery`. The names are in the README of `@foreman-ts/voice`.
- **Reduced motion.** With `prefers-reduced-motion: reduce` (or `@reducedMotion={{true}}`),
  the indicator does not animate: it shows a fixed level for each state.
- **Accessibility.** The indicator is `role="img"` with a label from the state (for example
  "Listening"). A state change is announced in a polite live region.

## Consequences

The indicator does not depend on the frame rate in tests. The Composer of M4 gets the
VoiceButton through its slot when the coordinator wires them.
