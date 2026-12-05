# @foreman-ts/inspector

The inspector panel of Foreman (decision 25). It shows the turns of a session, the prompt of
each turn, the cache hits, the tool calls, the tokens, the cost, the latency and the state of
each machine. It is a v2 Ember addon on Joinery and Switchyard.

## Use

Give the session to `<Inspector>`. A trace between the connection and the session is optional.
It adds the events, and a latency that counts the time before the turn starts:

```gts
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { ChatSession, Chat } from '@foreman-ts/ember'
import type { ChatConnection } from '@foreman-ts/ember'
import { Inspector, InspectorTrace } from '@foreman-ts/inspector'

export default class Debug extends Component<{ Args: { connection: ChatConnection } }> {
  trace = new InspectorTrace({ limit: 200 })
  session: ChatSession

  constructor(owner: Owner, args: { connection: ChatConnection }) {
    super(owner, args)
    this.session = ChatSession.for(this, {
      id: 'session-1',
      user: { id: 'ana', name: 'Ana' },
      connection: this.trace.wrap(args.connection),
    })
  }

  <template>
    <Chat @session={{this.session}} />
    <Inspector @session={{this.session}} @trace={{this.trace}} />
  </template>
}
```

With no trace, the inspector shows all the values and the times, but not the events. The times
then come from the session (ADR 0144).

## What it shows

- **Summary.** The state, the mode and the holder of the session machine, and the totals of the
  tokens, the cache reads and writes, the cache hit rate and the cost.
- **Turns.** One row for each turn: author, state of the turn machine, tokens, cache reads,
  cost and latency, and a total row. A button opens a turn.
- **One turn.** The fields of the turn, the time of the first token, the prompt (the messages
  of the history before the turn), the text, and each tool call with its state and latency.
- **Machines.** The state of the session, outbox and composer machines, and of each turn, tool
  call and human step.
- **Events.** The last session events, the newest first, the refused events and the last error
  of the stream.

The prompt shows the history that the client has. The server adds the system prompt, the
skills and the tools. The times come from a trace when the host gives one. Else they come from
`startedAt` and `endedAt` of the turn, and from the event times that `ChatSession` keeps
(ADR 0061, ADR 0144).

## Parts

The package exports `Inspector`, its parts (`InspectorSummary`, `InspectorTurns`,
`InspectorTurn`, `InspectorMachines`, `InspectorEvents`), `InspectorTrace`, `InspectorMachine`,
`Timeline` and the format functions.

## Tests

`InspectorHarness` of `@foreman-ts/test-support` reads the panel. `TimedEvents` sends session
events with a clock, so a test can check the latency:

```ts
const inspector = new InspectorHarness(ember())
await clock.advance(200).turn$('a1', 'stream')
await clock.advance(1300).turn$('a1', 'finish')
await inspector.turns.rows.nth(0).cells.should.include({ latency: '1.5 s' })
await inspector.turns.open(0)
await inspector.turn.promptMessages.should.eql(['Ana: Name a color.'])
```
