// The public API of @foreman-ts/voice (ADR 0005).
export { VOICE_STATES, VoiceMachine, VoiceStates } from './machine'
export type { VoiceState } from './machine'
export {
  PulseAmplitude,
  analyserAmplitude,
  mediaStreamAmplitude,
  silentAmplitude,
  switchAmplitude,
} from './amplitude'
export type {
  AmplitudeSource,
  AnalyserContext,
  AnalyserLike,
  ClosableAmplitude,
  PulseOptions,
} from './amplitude'
export type {
  AudioPlayer,
  AudioRecording,
  Fetch,
  ListenOptions,
  Microphone,
  Playback,
  SpeakOptions,
  SpeechSession,
  SpeechToText,
  Synthesizer,
  TextToSpeech,
  Transcriber,
  Transcript,
} from './types'
export {
  VoiceHttpError,
  deepgramSynthesizer,
  deepgramTranscriber,
  elevenLabsSynthesizer,
  elevenLabsTranscriber,
  kokoroSynthesizer,
  openAISynthesizer,
  openAITranscriber,
  piperSynthesizer,
  whisperCppTranscriber,
} from './http'
export type {
  DeepgramSynthesizerOptions,
  DeepgramTranscriberOptions,
  ElevenLabsSynthesizerOptions,
  ElevenLabsTranscriberOptions,
  LocalServerOptions,
  OpenAISynthesizerOptions,
  OpenAITranscriberOptions,
} from './http'
export { webSpeechRecognition, webSpeechSynthesis } from './web-speech'
export type {
  RecognitionLike,
  RecognitionResultEvent,
  RecognitionResultLike,
  SynthesisLike,
  UtteranceLike,
  WebSpeechRecognitionOptions,
  WebSpeechSynthesisOptions,
} from './web-speech'
export { clipSpeechToText, clipTextToSpeech, wasmTranscriber } from './clip'
export type { EndOnSilence, WasmSpeechModel, WasmTranscriberOptions } from './clip'
export { decodePcm16, encodePcm16, geminiLive, openAIRealtime } from './realtime'
export type {
  GeminiLiveOptions,
  OpenAIRealtimeOptions,
  OpenAISessionOptions,
  RealtimeConnectOptions,
  RealtimeEvent,
  RealtimeSession,
  RealtimeVoice,
  WebSocketFactory,
  WebSocketLike,
} from './realtime'
export { openAIRealtimeWebRTC } from './webrtc'
export type {
  DataChannelLike,
  MediaStreamLike,
  OpenAIRealtimeWebRTCOptions,
  PeerConnectionLike,
} from './webrtc'
export { deepgramLive } from './deepgram-live'
export type { DeepgramLiveOptions } from './deepgram-live'
export { VoiceSession } from './session'
export type {
  PcmCapture,
  PcmMicrophone,
  PcmPlayer,
  TranscriptHandler,
  VoiceSessionOptions,
} from './session'
export {
  browserMicrophone,
  browserPcmMicrophone,
  browserPcmPlayer,
  browserPlayer,
  floatToPcm16,
} from './browser'
export type {
  AudioBufferLike,
  AudioContextLike,
  BrowserMicrophoneOptions,
  BrowserPcmMicrophoneOptions,
  BrowserPlayerOptions,
  BufferSourceLike,
  RecorderLike,
  WorkletContextLike,
  WorkletNodeLike,
} from './browser'
