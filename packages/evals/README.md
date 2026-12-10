# @foreman-ts/evals

The session recorder, the replay provider and the eval runner of Foreman (ADRs 0067 and 0068).

- `SessionRecorder` records the requests of a session to its providers, the chunks of each
  answer, and the session events, into one JSON recording.
- `ReplayProvider` is a `Provider` of `@foreman-ts/core` that gives the chunks of a recording. A
  turn runs again with no network and no key. The demo uses it by default (decision 28).
- `runEvals` runs cases on an agent or a provider, runs checks on each result, and gives a
  report with the token and cost totals.

## Record a session

Wrap each provider with the recorder, and give it the session events of the server:

```ts
import { SessionRecorder, stringifyRecording } from '@foreman-ts/evals'
import { writeFile } from 'node:fs/promises'

const recorder = new SessionRecorder({ name: 'weather' })
const server = createForemanServer({
  authenticate,
  agents: loopAgents({
    createProvider: ({ secret }) =>
      recorder.provider(new AnthropicProvider({ apiKey: secret ?? '' })),
  }),
})
server.bridge.onEvent(recorder.event)
// ... run the session ...
await writeFile('recordings/weather.json', stringifyRecording(recorder.recording()))
```

The recorder keeps a copy of each request and chunk. When the signal stops a stream, the
exchange gets `aborted: true`.

## Replay a recording

```ts
import { ReplayProvider, parseRecording } from '@foreman-ts/evals'

const recording = parseRecording(await readFile('recordings/weather.json', 'utf8'))
const provider = new ReplayProvider(recording)
const agent = new LoopAgent({ name: 'helper', provider, model: 'claude-sonnet-5-5', tools })
```

Options of `ReplayProvider`:

- `match`: `sequence` (the default) gives the exchanges in the recorded order, whatever the
  request is. `request` gives the first unused exchange whose request is equal to the request
  as JSON data (the order of the keys does not matter). Use `request` when the order of the
  requests can change, for example in a multi-agent session.
- `name`: the name of the provider. The default is the provider of the first exchange, so the
  spans and the logs show the recorded provider.
- `chunkDelayMs`: a wait before each chunk, so that the demo plays the answer at a pace.

When no exchange is left for a request, the provider gives an `error` chunk and a `finish`
chunk with the reason `error`, as the provider contract says. It throws only when the signal
aborts, or after the chunks of an exchange with `aborted: true`.

## The recording format, version 1

A recording is one JSON document. `stringifyRecording` writes it with a two-space indent and a
last newline. `parseRecording` reads the text or the parsed value, checks each field, and throws
on the first problem with its path (`parseRecording: exchanges[0].chunks[2].type must be ...`).
The format is stable: a change that breaks a reader makes version 2.
`recordings/weather.json` is a sample, and a test reads it.

| Field        | Type                  | What it is                                                       |
| ------------ | --------------------- | ---------------------------------------------------------------- |
| `format`     | `"foreman-recording"` | The kind of the document.                                        |
| `version`    | `1`                   | The version of the format.                                       |
| `name`       | string                | The name of the recording, for example the name of a case.       |
| `recordedAt` | string                | The start of the recording, an ISO 8601 time.                    |
| `exchanges`  | array                 | The requests to the providers, in the order of the requests.     |
| `events`     | array                 | The session events of `docs/protocol.md`, in the order of `seq`. |

Each exchange:

| Field      | Type            | What it is                                                                                                                               |
| ---------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `provider` | string          | The `name` of the provider.                                                                                                              |
| `request`  | object          | The `ProviderRequest` of `@foreman-ts/protocol`: `model`, `system`, `messages`, `tools`, `maxTokens`, `temperature`.                     |
| `chunks`   | array           | The `ProviderChunk` values of the answer: `text-delta`, `thinking-delta`, `thinking-signature`, `tool-call`, `usage`, `finish`, `error`. |
| `aborted`  | `true`, or none | The signal stopped the stream after these chunks.                                                                                        |

`parseRecording` checks each session event with `parseEvent` of `@foreman-ts/protocol`: a
`tool.result` event as an event of a client, each other event as an event of the server.

## Run evals

```ts
import { formatReport, maxCostUsd, runEvals, textContains, toolCalled } from '@foreman-ts/evals'

const report = await runEvals({
  provider: new ReplayProvider(recording),
  model: 'claude-sonnet-5-5',
  config: { tools },
  cases: [
    {
      name: 'weather',
      input: 'Weather in Oslo?',
      checks: [textContains('sunny'), toolCalled('weather', { city: 'Oslo' }), maxCostUsd(0.01)],
    },
  ],
})
console.log(formatReport(report))
process.exitCode = report.pass ? 0 : 1
```

The target is a provider and a model (the runner makes a `LoopAgent` with `config`), or
`agent`: one `Agent`, or a function that gives the agent of each case (for example with the
recording of that case). A case has `input` (the user message, or the full history with the
user message last), `checks`, and an optional `approve` for `ask` tools. The runner runs the
cases in order, one turn each, with the turn id `eval-<n>`.

The checks:

| Check                                     | Passes when                                                 |
| ----------------------------------------- | ----------------------------------------------------------- |
| `textContains(text or pattern)`           | The text of the answers contains it.                        |
| `textExcludes(text or pattern)`           | The text does not contain it.                               |
| `toolCalled(name, args?)`                 | The model called the tool; each field of `args` is equal.   |
| `toolNotCalled(name)`                     | The model did not call the tool.                            |
| `turnState(state)`                        | The turn ended in the state (`done`, `error`, `cancelled`). |
| `maxSteps(n)`                             | The turn made at most `n` requests to the model.            |
| `maxInputTokens(n)`, `maxOutputTokens(n)` | The turn used at most `n` tokens.                           |
| `maxCostUsd(n)`                           | The turn cost at most `n` US dollars.                       |
| `maxDurationMs(n)`                        | The case took at most `n` milliseconds.                     |
| `llmJudge({ provider, model, rubric })`   | A judge model says that the answer meets the rubric.        |
| `check(name, run => true or 'reason')`    | Your own test of the `CaseRun`. It can be async.            |

A case passes when the turn has no error and each check passes. The report has, for each case,
the result of each check, the text, the tool calls, the state, the steps, the usage, the cost
and the time, and the totals of the run. `formatReport` gives it as text.

The cost comes from the `price` of the config, or from `MODEL_PRICES` of `@foreman-ts/core`
for a known model (ADR 0066).

## The LLM judge

`llmJudge` sends the rubric, the conversation, the tool calls and the answer to a judge model
(temperature 0), and reads the first JSON object of its answer: `{"pass": …, "reason": …}`. An
answer with no verdict, or an error of the judge, fails the check. The cost of the judge comes
from `price` or `MODEL_PRICES`. It is in `costUsd` of the check and in `judgeCostUsd` of the
report, not in the cost of the case.

## A config of plain data: `runEval`

`runEval(config)` takes the cases with checks as data, so a tool (`foreman eval`) can read them
from a file. The target is the same as for `runEvals`. `judge: { provider, model }` is the
model of the `judge` checks. `approve: true` on a case approves each `ask` call.

```ts
import { runEval } from '@foreman-ts/evals'

const report = await runEval({
  provider,
  model: 'claude-sonnet-5-5',
  judge: { provider, model: 'claude-haiku-5-5' },
  cases: [
    {
      name: 'weather',
      input: 'Weather in Oslo?',
      checks: [
        { type: 'textContains', pattern: 'sunny|cloudy', flags: 'i' },
        { type: 'toolCalled', name: 'weather', arguments: { city: 'Oslo' } },
        { type: 'maxCostUsd', max: 0.01 },
        { type: 'judge', rubric: 'The answer gives the weather of Oslo.' },
      ],
    },
  ],
})
```

| `type`                                                                         | Fields                                     |
| ------------------------------------------------------------------------------ | ------------------------------------------ |
| `textContains`, `textExcludes`                                                 | `text`, or `pattern` with optional `flags` |
| `toolCalled`                                                                   | `name`, optional `arguments`               |
| `toolNotCalled`                                                                | `name`                                     |
| `turnState`                                                                    | `state`                                    |
| `maxSteps`, `maxInputTokens`, `maxOutputTokens`, `maxCostUsd`, `maxDurationMs` | `max`                                      |
| `judge`                                                                        | `rubric`, optional `name`                  |

An unknown `type`, a missing field, or a `judge` check with no `judge` in the config throws
before a case runs.
