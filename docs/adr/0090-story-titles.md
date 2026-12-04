# 0090: The names and the folders of the Jig stories

Status: accepted, 2026-12-04. Milestone M11 (the stories audit). It adds to the "Quality bar for
every component" of the plan.

## Context

Waves 2 to 5 gave the stories names with no one pattern: `Chat/*`, `Voice/*`, `Ember/Launcher/*`,
`Inspector/*`, `Machines/Turn` and `Foreman/Workbench`. Some story files were in a folder that is
not a package (`foreman/`, `voice/` for the components of `@foreman-ts/ember`, and helpers in
`livery/`). Jig makes one level of its sidebar for each `/` in a story name. The stories of the
Jig repo use `<Group>/<Component>/<Variant>` (for example `App/Greeting/Signed in`).

## Decision

- **A story name is `<Package>/<Component>/<Variant>`.** It always has three parts.
  - `<Package>` is the npm package of the component, with no scope, in title case: `Ember`,
    `Inspector`, `Machines`.
  - `<Component>` is the name of the export, as the code writes it: `ToolCall`,
    `SpeechIndicator`, `InspectorTurns`, `TurnMachine`.
  - `<Variant>` is the state or the use that the story shows, in sentence case: `Running`,
    `Needs approval`, `Push to talk`, `Side panel`.
- **The folder of a story file is the package** of its component:
  `test-app/app/stories/<package>/`. The file name is the component in kebab case, then the
  variant: `tool-call-running.story.gts`.
- **A demo that joins components** goes under the component that the user sees first. The old
  `Foreman/Workbench` is `Ember/Chat/Workbench`. The voice demos (push to talk, duplex) show
  `<VoiceButton>`, so they are `Ember/VoiceButton/*`.
- **One state, one story.** A story shows one state of the machine of its component, and its
  play function checks that state with the harness of the component.
- **Shared parts of the stories** are not story files: `stories/support/` (the `Canvas` box,
  the launcher `Frame`, the sample chat and `story.css`), and the demo components and fixtures
  next to the stories of a package (`chat-demo.gts`, `chat-fixtures.ts`, `inspector-demo.gts`).
- **Stories write no inline style.** The layout of a story uses the classes of `story.css`,
  and the colors use the Joinery tokens. A bound `style` gives a warning in Ember, and a host
  with a strict CSP refuses an inline style.
- **A test checks the rule.** `test-app/tests/stories/story-names-test.ts` checks the pattern
  of each name, that the package of the name is the folder of the file, and that each
  component of the plan, each exported part of the inspector, and the turn, tool-call and
  session machines have one story at least.

## Consequences

Links to a story use its new name. The README of `@foreman-ts/machines` names the old story
`Machines/Turn`; its new name is `Machines/TurnMachine/Tool and approval`. A new component
must add its name to the list of the test, and one story at least.
