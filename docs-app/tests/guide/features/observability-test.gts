// The samples of features/observability.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { render, settled } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Chat, ChatSession } from '@foreman-ts/ember'
import { Inspector } from '@foreman-ts/inspector'
import {
  FakeChatConnection,
  FakeProvider,
  InspectorHarness,
  TimedEvents,
} from '@foreman-ts/test-support'
import { LoopAgent } from '@foreman-ts/core'
import { ReplayProvider, SessionRecorder } from '@foreman-ts/evals'
import { parseRecording, stringifyRecording } from '@foreman-ts/evals'
import { formatReport, runEval } from '@foreman-ts/evals'
import { setupRenderingTest } from 'docs-app/tests/helpers'
import { turnOf, value } from 'docs-app/tests/helpers/values'

const user = { id: 'ana', name: 'Ana' }
const agents = [{ id: 'planner', name: 'Planner' }]

module('Guide | features/observability', function (hooks) {
  setupRenderingTest(hooks)

  test('the inspector shows the prompt and the latency of a turn', async function () {
    const connection = new FakeChatConnection({ session: 's1', settle: settled })
    const session = new ChatSession({ id: 's1', user, connection, agents }).start()
    const Debug = <template>
      <Chat @session={{session}} />
      <Inspector @session={{session}} />
    </template>
    await render(Debug)

    const clock = new TimedEvents(connection)
    await connection.userTurn({ id: 'u1', by: 'ana', text: 'Name a color.' })
    await connection.agentTurn({ id: 'a1', by: 'planner', parent: 'u1', state: 'pending' })
    await clock.advance(200).turn$('a1', 'stream')
    await clock.advance(1300).turn$('a1', 'finish')

    const inspector = new InspectorHarness(ember())
    await inspector.turns.rows.nth(1).cells.should.deep.include({ latency: '1.3 s' })
    await inspector.turns.open(1)
    await inspector.turn.promptMessages.should.eql(['Ana: Name a color.'])
    session.stop()
  })

  test('a recording replays a session with no network', async function () {
    const provider = new FakeProvider([FakeProvider.text('Sunny in Oslo.')])
    const recorder = new SessionRecorder({ name: 'weather' })
    const recorded = recorder.provider(provider)
    await turnOf(
      new LoopAgent({ name: 'helper', provider: recorded, model: 'test' }).run({
        turnId: 't1',
        history: [],
      }),
    ).text.should.equal('Sunny in Oslo.')
    const text = stringifyRecording(recorder.recording())
    const replay = new ReplayProvider(parseRecording(text))
    const agent = new LoopAgent({ name: 'helper', provider: replay, model: 'test' })
    await turnOf(agent.run({ turnId: 't1', history: [] })).text.should.equal('Sunny in Oslo.')
  })

  test('runEval runs cases with checks as data and a judge', async function () {
    const provider = new FakeProvider([
      FakeProvider.text('It is sunny in Oslo.', { usage: { inputTokens: 20, outputTokens: 6 } }),
    ])
    const judge = new FakeProvider([FakeProvider.text('{"pass": true, "reason": "It does."}')])
    const report = await runEval({
      provider,
      model: 'claude-sonnet-5-5',
      judge: { provider: judge, model: 'claude-haiku-5-5' },
      cases: [
        {
          name: 'weather',
          input: 'Weather in Oslo?',
          checks: [
            { type: 'textContains', text: 'sunny' },
            { type: 'maxCostUsd', max: 0.01 },
            { type: 'judge', rubric: 'The answer gives the weather of Oslo.' },
          ],
        },
      ],
    })
    const text = formatReport(report)
    await value(() => report.pass).read.should.true()
    await value(() => report.cases[0]?.checks.length).read.should.equal(3)
    await value(() => text).read.should.include('weather')
  })
})
