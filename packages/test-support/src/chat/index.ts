// The chat harnesses and fakes of @foreman-ts/test-support.
export { FakeChatConnection } from './fake-connection'
export type {
  FakeChatConnectionOptions,
  FakeChatSink,
  FakeCommand,
  FakeEvent,
  FakeTurn,
} from './fake-connection'
export {
  AgentPickerHarness,
  ApprovalHarness,
  ChatHarness,
  ComposerHarness,
  ConnectionHarness,
  MarkdownHarness,
  PresenceHarness,
  SkillsPanelHarness,
  ThreadHarness,
  ToolCallHarness,
  TurnBarHarness,
  TurnHarness,
} from './harnesses'
