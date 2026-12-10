---
'@foreman-ts/voice': minor
---

Add `endOnSilence: { ms, level }` to `clipSpeechToText`. The microphone stays open: each pause after speech sends the clip to the transcriber and starts a new clip. `VoiceSession` gives the text to `onTranscript` and stays `listening`. A stop sends the clip in progress if it has speech. Silence with no speech sends nothing.
