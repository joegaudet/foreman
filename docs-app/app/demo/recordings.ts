// The recorded answers of the demo (decision 28, ADR 0075). Each one is a recording in the
// format of `@foreman-ts/evals` (version 1). `ReplayProvider` plays it, so the demo needs no
// network and no key. The recordings are written by hand in the documented format. They do not
// come from a live model.
import { parseRecording } from '@foreman-ts/evals'
import type { Recording } from '@foreman-ts/evals'
import type { ProviderTool } from '@foreman-ts/protocol'

/** The model name of the recordings. The cost of a turn uses its list price. */
export const DEMO_MODEL = 'claude-sonnet-5-5'

/** The tool of the weather recording. */
export const WEATHER_TOOL: ProviderTool = {
  name: 'weather',
  description: 'Gives the weather of a city.',
  inputSchema: {
    type: 'object',
    properties: { city: { type: 'string' } },
    required: ['city'],
  },
}

/** What the demo `weather` tool gives. It is fixed data, not a live service. */
export function demoWeather(city: string): { city: string; sky: string; celsius: number } {
  return { city, sky: 'sunny', celsius: 4 }
}

const user = (text: string) => ({
  role: 'user' as const,
  content: [{ type: 'text' as const, text }],
})

/** A recorded prompt: the text of the button, and the recording that answers it. */
export interface DemoPrompt {
  prompt: string
  recording: Recording
}

const weather = parseRecording({
  format: 'foreman-recording',
  version: 1,
  name: 'weather',
  recordedAt: '2026-12-04T10:00:00.000Z',
  exchanges: [
    {
      provider: 'anthropic',
      request: { model: DEMO_MODEL, messages: [user('Weather in Oslo?')], tools: [WEATHER_TOOL] },
      chunks: [
        { type: 'text-delta', text: 'Let me look.' },
        { type: 'tool-call', id: 'c1', name: 'weather', arguments: { city: 'Oslo' } },
        { type: 'usage', inputTokens: 300, outputTokens: 20, cacheWriteTokens: 250 },
        { type: 'finish', reason: 'tool-use' },
      ],
    },
    {
      provider: 'anthropic',
      request: { model: DEMO_MODEL, messages: [user('Weather in Oslo?')], tools: [WEATHER_TOOL] },
      chunks: [
        { type: 'text-delta', text: 'It is sunny' },
        { type: 'text-delta', text: ' in Oslo, 4 °C.' },
        { type: 'usage', inputTokens: 340, outputTokens: 12, cacheReadTokens: 250 },
        { type: 'finish', reason: 'stop' },
      ],
    },
  ],
  events: [],
})

const about = parseRecording({
  format: 'foreman-recording',
  version: 1,
  name: 'about',
  recordedAt: '2026-12-04T10:00:00.000Z',
  exchanges: [
    {
      provider: 'anthropic',
      request: { model: DEMO_MODEL, messages: [user('What is Foreman?')] },
      chunks: [
        { type: 'text-delta', text: 'Foreman is the **agent harness** of the Ember Workbench. ' },
        { type: 'text-delta', text: 'It connects model providers, open-weight models, ' },
        { type: 'text-delta', text: 'agent protocols, agent SDKs and CLI agents to an Ember app.' },
        { type: 'text-delta', text: '\n\n- A turn-based chat on Joinery\n- Voice in and out\n' },
        { type: 'text-delta', text: '- A livery for your brand\n- Skills, a registry and a CLI' },
        { type: 'usage', inputTokens: 120, outputTokens: 60 },
        { type: 'finish', reason: 'stop' },
      ],
    },
  ],
  events: [],
})

const note = parseRecording({
  format: 'foreman-recording',
  version: 1,
  name: 'note',
  recordedAt: '2026-12-04T10:00:00.000Z',
  exchanges: [
    {
      provider: 'anthropic',
      request: { model: DEMO_MODEL, messages: [user('…')] },
      chunks: [
        { type: 'text-delta', text: 'This demo plays recorded answers. ' },
        { type: 'text-delta', text: 'Select a prompt below, or select a live source ' },
        { type: 'text-delta', text: 'and add your own key to ask anything.' },
        { type: 'usage', inputTokens: 40, outputTokens: 24 },
        { type: 'finish', reason: 'stop' },
      ],
    },
  ],
  events: [],
})

/** The prompts that have a recorded answer, in the order of the buttons. */
export const DEMO_PROMPTS: readonly DemoPrompt[] = [
  { prompt: 'Weather in Oslo?', recording: weather },
  { prompt: 'What is Foreman?', recording: about },
]

/** The recording of a message: the recording of its prompt, or the note about replay mode. */
export function recordingFor(text: string): Recording {
  const wanted = text.trim().toLowerCase()
  return DEMO_PROMPTS.find(entry => entry.prompt.toLowerCase() === wanted)?.recording ?? note
}
