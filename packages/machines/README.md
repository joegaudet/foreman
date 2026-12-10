# @foreman-ts/machines

The Switchyard machines of Foreman (ADR 0003): `SessionMachine`, `TurnMachine` and
`ToolCallMachine`. The server and the client use the same definitions. No DOM and no Node API.

```ts
import { TurnMachine, TurnStates } from '@foreman-ts/machines'

const turn = new TurnMachine()
turn.stream()
turn.requestTool('call-1')
turn.matches(TurnStates.AwaitingTool) // true
```

The server sends each machine event over Dovetail. A client checks it with `parseEvent` and
applies it to its copy with `applyMachineEvent(machine, event)`.

In Ember, `machine(this, new TurnMachine())` from `@switchyard-ts/ember` tracks the state. The
story `Machines/TurnMachine/Tool and approval` in `test-app` shows this.

The tests check each machine against the contract in `@foreman-ts/protocol`, and the
Switchyard model tests reach each state and take each transition.
