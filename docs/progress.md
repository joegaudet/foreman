# Progress

The cloud coordinator updates this file. See `docs/remote.md`.

LOCK: wave 4 since 2026-12-04T06:08:50Z

| Wave | Milestones | Status  | Merge SHA | Gate counts                                                                                                                                                                                            | Notes                                                                                                                  |
| ---- | ---------- | ------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| 1    | M0         | done    | e9bd24a   | format pass; build 4/4; lint 0 problems; typecheck 0 errors; unit 100/100 + scripts 16/16; ember 3/3; guide 14/14; ruby 36 runs, 0 failures; python 36/36; conformance 75/75                           | Branch `wave1/m0` at 6ce1d8c. ADRs 0012 to 0014.                                                                       |
| 2    | M1–M3      | done    | 01ccc0d   | format pass; build 16/16; lint 0 problems; typecheck 0 errors; unit 597/597 + scripts 16/16; ember 3/3; guide 14/14; ruby 36 runs, 0 failures; python 36/36; conformance 90/90 (15 on the Node server) | Branches `wave2/core` 0b0c08e, `wave2/skills` 36cd472, `wave2/server` 923bf09. Last commit eb66f19. ADRs 0015 to 0029. |
| 3    | M4–M6      | done    | c086f64   | format pass; build 19/19; lint 0 problems; typecheck 0 errors; unit 767/767 + scripts 17/17; ember 96/96; guide 14/14; ruby 36 runs, 0 failures; python 36/36; conformance 90/90                       | Scaffold abeb5b8. Branches `wave3/chat` 76db1e0, `wave3/voice` 9040f35, `wave3/livery` f81d865. ADRs 0030 to 0040.     |
| 4    | M7–M9      | pending |           |                                                                                                                                                                                                        |                                                                                                                        |
| 5    | M10        | pending |           |                                                                                                                                                                                                        |                                                                                                                        |
| 6    | M11–M12    | pending |           |                                                                                                                                                                                                        |                                                                                                                        |

## Open items for the maintainer

- Wave 1: run `node scripts/vendor-link.mjs` before `pnpm install` on each machine. CI does
  this. The agent asked to add this step to the gate section of `CLAUDE.md`. The coordinator
  did not change `CLAUDE.md`. Please agree or refuse.
- Wave 1: the cloud machine had Node 22 and no Volta. The coordinator installed Node 24.11.1
  and pnpm 10.28.0 in `/opt/node24` for the run.
- Wave 1: names in the plan changed (ADR 0012): Jig is `@jig-ts/*` 0.2.0 (npm `jig` is a
  different tool), ACP is `@agentclientprotocol/sdk`, OpenTelemetry uses
  `@opentelemetry/sdk-trace`. All `@switchyard-ts/*` packages are overridden to 0.6.0.
- Wave 1: some peer-dependency warnings stay (`langsmith` and `@opentelemetry/api`, Kolay
  `typedoc` and TypeScript 5, `codemirror-lang-*`).
- Wave 3: machine context fields are not tracked. Check that Ember renders again after a
  transition that changes only context.
- Wave 2: the provider recordings are written by hand from the documented stream formats. They
  do not come from live accounts. There is no `test:live:providers` script yet.
- Wave 2: the server agent asks for `ws` (`^8.23.1`, as in `@dovetail-ts/server`) so that
  `listen()` can make its own WebSocket server. Now the host must give one, or clients use SSE.
  The coordinator did not add it. Please agree or refuse.
- Wave 2: proposed opt-in scripts, not added: `test:live:mcp` (a real MCP server) and
  `test:live:server` (a real provider key). `test:live:store-sql` is added.
- Wave 2: not done in M3: presence leave events (Dovetail does not report a leave), an HTTP
  route to stop a turn (the protocol has none), machine state after a restart, tool results in
  the model history (`MessagePart` has no tool-result part), a server `budget-exceeded` 429, and
  the `load_skill` tool for agents. Not done in M1: JSON Schema checks of tool arguments,
  `ScriptedAgent`, Anthropic thinking blocks in the history.
- Wave 2: `pnpm build` now builds one package at a time, because parallel `tsc --build --force`
  runs failed at random. The build step takes about 30 s.
- Wave 3: the coordinator added the scaffold first (abeb5b8): `@foreman-ts/ember` as a v2 addon
  (rollup, `@embroider/addon-dev` 8.6.0, `@ember/library-tsconfig` 3.0.0), and empty
  `@foreman-ts/voice` and `@foreman-ts/livery`. Each scope had its own folder in the ember
  package and in test-support. The story `Foreman/Workbench` joins Livery, Launcher, Chat and
  VoiceButton.
- Wave 3: the voice API formats (OpenAI, ElevenLabs, Deepgram, OpenAI Realtime, Gemini Live,
  whisper.cpp, Kokoro, Piper) and their recordings are written from the documented formats as
  known. They are not checked against a live API. Proposed opt-in scripts, not added:
  `test:live:voice`, `test:live:voice-realtime`, `test:live:voice-local`. The browser audio glue
  (MediaRecorder, AudioWorklet, PCM player) is tested only with fakes.
- Wave 3: not done in M5: Deepgram live streaming STT (only a recorded fixture), realtime over
  WebRTC (WebSocket only), and a change of `prefers-reduced-motion` while the indicator shows.
- Wave 3: not done in M4: a test with a real WarpDrive store (test-app has no WarpDrive build
  config; the chat agent asks for `setConfig` of `@warp-drive/core/build-config` in
  `ember-cli-build` and `@warp-drive/ember`), stop (no HTTP route), a multi-agent agent turn over
  HTTP (the server takes one agent per agent turn), a skill toggle for one session, and an upload
  route for attachments. Form steps use the Marquetry Joinery `Input`, not Formwright. Please
  agree to add `@ember-formwright/ember` and `@ember-marquetry/formwright` to `packages/ember`.
- Wave 3: not done in M6: YAML liveries. The livery agent asks for `yaml` (and, as an option,
  `ajv`) in `@foreman-ts/livery`. The coordinator did not add them, because no code uses them
  yet.
- Wave 3: TDD was not complete. The chat agent did not see each Composer, TurnBar and Presence
  test fail one at a time, and wrote one round robin test after the code. The voice agent did
  not run the VoiceButton and SpeechIndicator render tests before the code. The coordinator
  story `Foreman/Workbench` passed at its first run.
- Wave 3: the story names do not have one pattern (`Chat/*`, `Voice/*`, `Ember/Launcher/*`,
  `Foreman/Workbench`). The wave 6 stories audit can make them the same.
- Wave 3: `Livery`, `Launcher` and the indicator story write inline styles. A host with a strict
  CSP must allow them. Ember shows a warning for a bound `style` in one voice story.
