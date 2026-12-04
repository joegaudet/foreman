// The fakes of @foreman-ts/test-support for the voice stories. The stories are in app/, and
// app/ code does not import test-support (ember/no-test-support-import), so they get the
// fakes from here, as the Machines/Turn story gets its harness from tests/machines.
export {
  FakeAmplitudeSource,
  FakePcmMicrophone,
  FakePcmPlayer,
  FakeSpeechToText,
  FakeTextToSpeech,
  FakeWebSocket,
  RECORDED_PHRASE,
} from '@foreman-ts/test-support'
