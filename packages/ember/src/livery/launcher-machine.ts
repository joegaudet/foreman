// The launcher machine (ADR 0038). It holds whether the panel of a `<Launcher>` shows. A
// bubble or a side panel opens and closes. A full page or an inline launcher always shows: it
// goes to `embedded` when it starts, and it stays there.
import { Machine, State, always, transition } from '@switchyard-ts/core'
import type { LauncherMode } from '@foreman-ts/livery'

export class LauncherStates extends State {
  declare private readonly brand: never
  static Closed = LauncherStates.of('closed')
  static Open = LauncherStates.of('open')
  static Embedded = LauncherStates.of('embedded')
}

/** The modes that have no closed state. */
const EMBEDDED_MODES: readonly LauncherMode[] = ['full-page', 'inline']

export class LauncherMachine extends Machine<LauncherStates> {
  /** The mode of the launcher. Set it before the machine starts (on first use). */
  mode: LauncherMode = 'bubble'

  /** Open a bubble or a side panel when the machine starts. Set it before the start. */
  startOpen = false

  get isEmbedded(): boolean {
    return EMBEDDED_MODES.includes(this.mode)
  }

  /** A full page or an inline launcher shows its panel at once. */
  @always({
    from: LauncherStates.Closed,
    to: LauncherStates.Embedded,
    guard: (m: LauncherMachine) => m.isEmbedded,
  })
  embed() {}

  /** A launcher with `startOpen` opens at once, one time. */
  @always({
    from: LauncherStates.Closed,
    to: LauncherStates.Open,
    guard: (m: LauncherMachine) => m.startOpen && !m.isEmbedded,
  })
  openAtStart() {
    this.startOpen = false
  }

  @transition({ from: LauncherStates.Closed, to: LauncherStates.Open })
  open() {}

  @transition({ from: LauncherStates.Open, to: LauncherStates.Closed })
  close() {}

  @transition({ from: LauncherStates.Closed, to: LauncherStates.Open })
  @transition({ from: LauncherStates.Open, to: LauncherStates.Closed })
  toggle() {}
}
