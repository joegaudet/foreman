# 0035: The voice machine is in @foreman-ts/voice

Status: accepted, 2026-12-04. Milestone M5. It adds to ADR 0003 and ADR 0005.

## Context

ADR 0003 puts the session, turn and tool-call machines in `@foreman-ts/machines`, because the
server and the client share them and the protocol sends their events. The voice state
(listening, thinking, speaking) is only on the client. The server does not send voice events,
and the protocol has no voice machine.

## Decision

- `VoiceMachine` is a Switchyard machine in `@foreman-ts/voice`, not in `@foreman-ts/machines`.
  `@foreman-ts/protocol` does not list it, and `parseEvent` does not accept its events.
- States: `idle`, `connecting`, `listening`, `thinking`, `speaking`, `error`. Events: `listen`,
  `connect`, `connected`, `transcribe`, `finish`, `speak`, `finishSpeaking`, `bargeIn`,
  `disconnect`, `cancel`, `fail(message)`, `reset`.
- Context: `duplex` (a realtime session is open), `error`, and `bargeIns` (a count). In
  duplex, `finish` and `finishSpeaking` go back to `listening`, and `speak` is also possible
  from `listening`. Turn by turn, they go back to `idle`.
- `VoiceSession` is the controller. It drives the machine with the adapters: speech to text
  and text to speech turn by turn, or a realtime model in duplex. Its `onTranscript` hook gets
  each final transcript and can give a reply to speak. The machine is `thinking` while the
  hook runs.
- The amplitude is not machine state. It changes on each animation frame. `VoiceSession`
  gives one amplitude source that reads the microphone while the machine listens, the output
  while it speaks, and silence in the other states.
- The model tests of Switchyard cover the machine (`packages/voice/tests/machine.test.ts`).

## Consequences

The voice components depend on `@foreman-ts/voice` only. If the server must know the voice
state later (for example for presence), the machine moves to the protocol with a new ADR.
