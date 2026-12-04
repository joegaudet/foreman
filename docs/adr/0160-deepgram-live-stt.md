# 0160: Deepgram live streaming speech to text

Status: accepted, 2026-12-04. Wave 7b, `voice`. It adds to ADR 0036.

## Context

ADR 0036 had Deepgram only as a clip transcriber (`POST /v1/listen`). A live stream shows the
words while the user speaks.

## Decision

- `deepgramLive({ apiKey, microphone })` is a `SpeechToText`. It opens
  `wss://api.deepgram.com/v1/listen` with `model=nova-3`, `encoding=linear16`,
  `sample_rate=16000`, `channels=1`, `interim_results=true`, `smart_format=true` and the
  language. The key goes in the subprotocols `token` and the key, because a browser cannot
  set headers on a WebSocket.
- It opens the socket first, then starts the `PcmMicrophone` (the same interface as the
  duplex mode). It sends each chunk as a binary message (a copy, because a worklet can use
  its buffer again). `WebSocketLike.send` now takes binary data too.
- A `Results` message with `is_final: false` gives a partial transcript; one with
  `is_final: true` gives a final transcript. The text is the final results so far, joined
  with a space, then the interim result.
- It sends `{"type":"KeepAlive"}` on an interval (5 s by default) while the microphone is
  open. `stop()` stops the microphone, sends `{"type":"CloseStream"}`, and waits for the
  close of the socket or for a grace time (3 s by default). Then it gives the final text.
- `FakeWebSocket` keeps the binary messages in `binary`, apart from the text in `sent`.

## Consequences

The URL, the subprotocols and the `KeepAlive` and `CloseStream` messages agree with the
Deepgram documents (checked on 2026-12-04). The result messages are the recorded fixture
`RECORDED_DEEPGRAM_STREAM`, written by hand. The live script `test:live:voice` must check
them.
