# The gate

One command runs each check of Foreman:

```bash
volta run --node 24.11.1 pnpm gate     # or: pnpm gate, when Node 24 is the default
```

CI (`.github/workflows/ci.yml`) runs `pnpm gate` and no other check, so a green local gate is a
green CI. Before the gate, CI only installs: Node 24.11.1, pnpm, Ruby 3.3, Python 3.11, the
vendor link of Dovetail and the npm packages. `scripts/gate.test.mjs` checks that CI runs no
other check, and that this file lists each step.

The gate needs no network, no Docker and no keys. Tests use recorded fixtures, `FakeProvider`,
fakes and in-process stores. Tests that need a live service are in the opt-in scripts at the
end of this file.

## Before the first run

1. Use Node 24. The gate stops at once on an older Node.
2. Run `node scripts/vendor-link.mjs`. It builds the Dovetail packages at the pinned commit
   into `.vendor/` (see "Dependencies that are not on npm yet" in `docs/plan.md`). It needs git
   and the network. `pnpm install` fails until `.vendor/` has the packages.
3. Run `pnpm install`.
4. Run `pnpm preflight`. It reports Node, pnpm, Ruby, Python, Chrome, Docker and the vendor
   link, and fails when a required tool is missing.

The Ember tests and the guide tests run in headless Chrome (`testem.cjs`). `CHROME_BIN` names a
Chrome or Chromium. With no `CHROME_BIN`, the tests use a Playwright Chromium in
`/opt/pw-browsers` when there is one.

## The steps

The gate runs the steps in this order and stops at the first step that fails. At the end, it
shows a summary with `pass` or `FAIL` for each step.

| Step          | Command             | What it checks                                                                                                                                                                                                                                               |
| ------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `format`      | `pnpm format:check` | Prettier, on all files that `.prettierignore` does not exclude.                                                                                                                                                                                              |
| `build`       | `pnpm build`        | Each package builds, in dependency order: `tsc --build` writes the declarations, `tsup` writes the JavaScript.                                                                                                                                               |
| `lint`        | `pnpm lint`         | ESLint, with type information for the packages and the Ember rules for `.gts`.                                                                                                                                                                               |
| `typecheck`   | `pnpm typecheck`    | `tsc --build`, the tools project (tests and configs), and `ember-tsc` in `test-app` and `docs-app`.                                                                                                                                                          |
| `unit`        | `pnpm test`         | Vitest (`packages/*/tests`), with the Switchyard model tests of the machines, and the script tests (`scripts/*.test.mjs`).                                                                                                                                   |
| `ember`       | `pnpm test:ember`   | The render tests and the Jig story tests of `test-app`, in Chrome. Each story runs its play function and an axe audit in the light and the dark theme.                                                                                                       |
| `guide`       | `pnpm test:guide`   | The guide tests of `docs-app`, in Chrome: each page renders and passes an axe audit.                                                                                                                                                                         |
| `ruby`        | `pnpm test:ruby`    | The Ruby reader of the conformance suite (`packages/conformance/ruby`): the cases load and pass the case check, and the matcher passes `fixtures/matcher.json`.                                                                                              |
| `python`      | `pnpm test:python`  | The Python reader of the conformance suite (`packages/conformance/python`): the same checks as the Ruby step.                                                                                                                                                |
| `conformance` | `pnpm conformance`  | The conformance suite (`packages/conformance/suite`): each case is an operation of the OpenAPI document, `parseEvent` passes the event fixtures, the matcher fixture, and each case passes against the Node server in process (`node-server.suite.test.ts`). |

Wave 4 adds the specs of the gems to the `ruby` step and the tests of the FastAPI package to
the `python` step. Milestones M3 and M8 add the runs of the cases against the Node server, the
Rails engine and the FastAPI app to the `conformance` step.

To run the gate from one step to the end, use `--from`:

```bash
pnpm gate --from ember
```

## Opt-in live tests

The gate does not run these scripts. Each one needs a live service, the network, Docker or a
key.

| Script                       | What it needs                          | What it does                                                                                                                      |
| ---------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:live:conformance` | A Foreman server that is running       | Runs the conformance cases against the server: `pnpm test:live:conformance http://localhost:4000` (or `FOREMAN_CONFORMANCE_URL`). |
| `pnpm test:live:store-sql`   | A Postgres server and `FOREMAN_PG_URL` | Runs the skill store contract suite on real Postgres, then drops its tables.                                                      |

Later waves add more `test:live:<area>` scripts (for example the live providers and real
Postgres) to this table.
