// The fakes of @foreman-ts/test-support for the voice stories. The stories are in app/, and
// app/ code does not import test-support (ember/no-test-support-import), so they get the
// fakes from here, as the turn machine story gets its harness from tests/machines.
export {
  FakeAmplitudeSource,
  FakeMediaQuery,
  FakeMediaStream,
  FakePcmMicrophone,
  FakePcmPlayer,
  FakePeerConnection,
  FakeSpeechToText,
  FakeTextToSpeech,
  FakeWebSocket,
  RECORDED_DEEPGRAM_STREAM,
  RECORDED_PHRASE,
  RecordedFetch,
} from '@foreman-ts/test-support'
