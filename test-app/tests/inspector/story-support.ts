// The harnesses and fakes for the inspector stories (app/stories/inspector). A story is app
// code, so it imports them from this test file, as the chat stories do.
export {
  FakeChatConnection,
  InspectorEventsHarness,
  InspectorHarness,
  InspectorMachinesHarness,
  InspectorSummaryHarness,
  InspectorTurnHarness,
  InspectorTurnsHarness,
  ThreadHarness,
  TimedEvents,
} from '@foreman-ts/test-support'
