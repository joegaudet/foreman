// The voice harnesses and fakes of @foreman-ts/test-support (M5).
export {
  RECORDED_AUDIO,
  RECORDED_DEEPGRAM_STREAM,
  RECORDED_PHRASE,
  RECORDED_TRANSCRIPTS,
  RECORDED_WEB_SPEECH,
} from './recorded-transcripts'
export {
  FakeAmplitudeSource,
  FakePcmMicrophone,
  FakePcmPlayer,
  FakeSpeechToText,
  FakeTextToSpeech,
  FakeWebSocket,
  ManualFrames,
} from './fakes'
export type { FakeSpeechToTextOptions, FakeTextToSpeechOptions } from './fakes'
export { SpeechIndicatorHarness, VoiceButtonHarness } from './harnesses'
