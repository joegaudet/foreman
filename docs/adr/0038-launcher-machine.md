# 0038: The launcher machine and the Launcher component

Status: accepted, 2026-12-04. Milestone M6.

## Context

`<Foreman::Launcher>` opens and closes a panel. The plan says that state goes through
Switchyard machines (ADR 0003), but `@foreman-ts/machines` has only the session, turn and tool
call machines of the protocol. `@foreman-ts/livery` depends only on `@foreman-ts/protocol`, so
it cannot have a Switchyard machine.

## Decision

- **The machine.** `LauncherMachine` is in `@foreman-ts/ember` (`src/livery/launcher-machine.ts`),
  not in `@foreman-ts/machines`. It is a UI machine. The server does not use it, and the
  protocol does not list it.
- **The states.** `closed`, `open` and `embedded`. A bubble and a side panel start `closed`.
  Their events are `open`, `close` and `toggle`. A full page and an inline launcher go to
  `embedded` at the start (an eventless transition), and they stay there. With `startOpen`, a
  bubble or a side panel goes to `open` at the start (an eventless transition that runs one
  time). The host element shows the state in `data-state`.
- **The mode.** The launcher reads its mode (`@mode`, or `@options.mode`, or `bubble`) when it
  starts. To change the mode, render a new launcher.
- **The panel.** The panel is a Joinery `Card`. In a bubble or a side panel it is a non-modal
  `dialog` with a close button, and the trigger is a Joinery `Button` with `aria-expanded` and
  `aria-controls`. In a full page or inline it is a `region`. The panel stays in the DOM when it
  closes (`hidden`), so the chat in it keeps its state.
- **The focus.** When the panel opens, the focus goes to an element of the panel with
  `autofocus`, or to the panel. When it closes, the focus goes back to the trigger. Escape in
  the panel closes it, but not when a part of the content used the key first
  (`defaultPrevented`). A modifier moves the focus after the DOM shows the new state. The
  first state does not move the focus.
- **The layout.** A bubble and a side panel use `position: fixed`. A full page fills the
  viewport. Inline fills the box of the host. The layout rules come from a TS module and go in
  a style element. A CSS file is not possible now: the shared rollup config makes an empty
  chunk of each `.d.ts` file in `src`, so the package cannot declare the type of a CSS import.

## Consequences

- The render tests check the machine through the component and `LauncherHarness`. There is no
  Vitest model test of the machine, because `@foreman-ts/ember` has no Vitest tests.
- If a later wave adds a `*.css` module type to a shared file, the layout can move to a CSS
  file.
