# Progress

The cloud coordinator updates this file. See `docs/remote.md`.

LOCK: wave 2 since 2026-12-04T00:08:49Z

| Wave | Milestones | Status  | Merge SHA | Gate counts                                                                                                                                                                  | Notes                                            |
| ---- | ---------- | ------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 1    | M0         | done    | e9bd24a   | format pass; build 4/4; lint 0 problems; typecheck 0 errors; unit 100/100 + scripts 16/16; ember 3/3; guide 14/14; ruby 36 runs, 0 failures; python 36/36; conformance 75/75 | Branch `wave1/m0` at 6ce1d8c. ADRs 0012 to 0014. |
| 2    | M1–M3      | pending |           |                                                                                                                                                                              |                                                  |
| 3    | M4–M6      | pending |           |                                                                                                                                                                              |                                                  |
| 4    | M7–M9      | pending |           |                                                                                                                                                                              |                                                  |
| 5    | M10        | pending |           |                                                                                                                                                                              |                                                  |
| 6    | M11–M12    | pending |           |                                                                                                                                                                              |                                                  |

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
