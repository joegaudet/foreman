# 0163: OpenAI Realtime over WebRTC

Status: accepted, 2026-12-04. Wave 7b, `voice`. It changes ADR 0036 ("WebRTC is not done").

## Decision

- `openAIRealtimeWebRTC({ apiKey })` is a `RealtimeVoice`. It opens the microphone, adds its
  track to an `RTCPeerConnection`, makes the `oai-events` data channel, then makes the SDP
  offer. The order matters: with no data channel before the offer, the SDP has no data
  channel. It posts the offer to `https://api.openai.com/v1/realtime/calls` with
  `Content-Type: application/sdp` and `Authorization: Bearer <ephemeral key>`, and sets the
  answer. When the channel opens, it sends `session.update` with no audio format.
- The remote audio track plays in an audio element, and a Web Audio analyser on it is the
  output amplitude. The peer connection, `getUserMedia`, the analyser and the player are
  options, so tests use fakes.
- `RealtimeSession` has an optional `media` (`input` and `output` amplitude). A session with
  `media` carries its audio itself: `VoiceSession.connect` then needs no `pcmMicrophone` and
  no `pcmPlayer`, and reads the levels from `media`. The WebSocket adapters do not change.
- Two new events: `output-started` (`output_audio_buffer.started`) makes the machine speak,
  and `output-stopped` (`output_audio_buffer.stopped`) ends the speech. With `media`,
  `response-done` does not end the speech, because the audio still plays.
  `output_audio_buffer.cleared` gives `interrupted` (barge-in).
- On `input_audio_buffer.speech_started`, the server cuts the remote audio itself, so the
  adapter sends no `conversation.item.truncate`. A barge-in from the button sends
  `response.cancel` (while a response is active) and `output_audio_buffer.clear`.
- The OpenAI events that both transports share are in one function (`openAIEvent`), and the
  `session.update` is in `openAISessionUpdate`.

## Consequences

The endpoint, the data channel name and the `output_audio_buffer.*` events agree with the
OpenAI documents (checked on 2026-12-04). The model of the call comes from the ephemeral
token. Node has no `RTCPeerConnection`, so `test:live:voice-realtime` must run in a browser.
