// The voice harnesses and fakes of @foreman-ts/test-support (M5).
export {
  RECORDED_AUDIO,
  RECORDED_DEEPGRAM_STREAM,
  RECORDED_PHRASE,
  RECORDED_TRANSCRIPTS,
  RECORDED_WEB_SPEECH,
} from './recorded-transcripts'
export {
  FAKE_OFFER_SDP,
  FakeAmplitudeSource,
  FakeDataChannel,
  FakeMediaQuery,
  FakeMediaStream,
  FakePcmMicrophone,
  FakePcmPlayer,
  FakePeerConnection,
  FakeSpeechToText,
  FakeTextToSpeech,
  FakeWebSocket,
  ManualFrames,
} from './fakes'
export type { FakeSpeechToTextOptions, FakeTextToSpeechOptions } from './fakes'
export { SpeechIndicatorHarness, VoiceButtonHarness } from './harnesses'
