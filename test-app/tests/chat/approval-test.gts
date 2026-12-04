import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Thread } from '@foreman-ts/ember'
import { ThreadHarness } from '@foreman-ts/test-support'
import { setupSession } from './setup.ts'
import type { Setup } from './setup.ts'

/** An agent turn that waits for a person, with one approval resource. */
async function humanStep(
  s: Setup,
  approval: { kind: 'approval' | 'form' | 'choice'; prompt: string; options: string[] | null },
) {
  await s.fake.agentTurn({ id: 'a1', by: 'coder', state: 'pending' })
  await s.fake.turn$('a1', 'stream')
  await s.fake.turn$('a1', 'requestTool', 'c1')
  await s.fake.resource(
    {
      type: 'tool-call',
      id: 'c1',
      attributes: { name: 'deploy', arguments: { env: 'prod' }, state: 'proposed' },
      relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
    },
    {
      type: 'approval',
      id: 'p1',
      attributes: { ...approval, state: 'pending', answer: null },
      relationships: {
        turn: { data: { type: 'turn', id: 'a1' } },
        toolCall: { data: { type: 'tool-call', id: 'c1' } },
      },
    },
  )
  await s.fake.toolCall$('c1', 'requestApproval')
  await s.fake.turn$('a1', 'requestHuman', approval.kind)
}

module('Chat | Approval', function (hooks) {
  setupRenderingTest(hooks)
  let s: Setup
  hooks.beforeEach(function () {
    s = setupSession()
  })
  hooks.afterEach(function () {
    s.session.stop()
  })

  test('approves a tool call', async function () {
    const session = s.session
    await render(<template><Thread @session={{session}} /></template>)
    await humanStep(s, { kind: 'approval', prompt: 'Deploy to prod?', options: null })
    const turn = new ThreadHarness(ember()).turns.nth(0)
    await turn.state.should.equal('awaitingHuman')
    await turn.status.should.equal('Waiting for you')
    await turn.toolCalls.state.should.equal('awaitingApproval')
    const approval = turn.approvals
    await approval.kind.should.equal('approval')
    await approval.state.should.equal('open')
    await approval.prompt.should.equal('Deploy to prod?')
    await approval.approve()
    await s.server.lastCommand.should.eql({ type: 'answer', approval: 'p1', answer: 'approve' })
    await approval.state.should.equal('answered')
    await approval.answered.should.equal('Answered.')
    await approval.isOpen.should.equal(false)
  })

  test('denies a tool call', async function () {
    const session = s.session
    await render(<template><Thread @session={{session}} /></template>)
    await humanStep(s, { kind: 'approval', prompt: 'Deploy to prod?', options: null })
    const approval = new ThreadHarness(ember()).turns.nth(0).approvals
    await approval.deny()
    await s.server.lastCommand.should.eql({ type: 'answer', approval: 'p1', answer: 'deny' })
    await s.fake.toolCall$('c1', 'deny', 'user')
    await new ThreadHarness(ember()).turns.nth(0).toolCalls.state.should.equal('denied')
    await new ThreadHarness(ember()).turns.nth(0).toolCalls.reason.should.equal('user')
  })

  test('sends a choice', async function () {
    const session = s.session
    await render(<template><Thread @session={{session}} /></template>)
    await humanStep(s, { kind: 'choice', prompt: 'Which region?', options: ['eu-west', 'us-east'] })
    const approval = new ThreadHarness(ember()).turns.nth(0).approvals
    await approval.kind.should.equal('choice')
    await approval.choices.should.eql(['eu-west', 'us-east'])
    await approval.choose('us-east')
    await s.server.lastCommand.should.eql({ type: 'answer', approval: 'p1', answer: 'us-east' })
    await approval.state.should.equal('answered')
  })

  test('sends a form that Marquetry renders', async function () {
    const session = s.session
    await render(<template><Thread @session={{session}} /></template>)
    await humanStep(s, {
      kind: 'form',
      prompt: 'Give the release data.',
      options: ['Version', 'Notes'],
    })
    const approval = new ThreadHarness(ember()).turns.nth(0).approvals
    await approval.kind.should.equal('form')
    await approval.fill('Version', '1.2.0')
    await approval.fill('Notes', 'Fixes')
    await approval.submit()
    await s.server.lastCommand.should.eql({
      type: 'answer',
      approval: 'p1',
      answer: { Version: '1.2.0', Notes: 'Fixes' },
    })
    await approval.state.should.equal('answered')
  })

  test('sends no form with an empty field, and shows the field errors (Formwright)', async function () {
    const session = s.session
    await render(<template><Thread @session={{session}} /></template>)
    await humanStep(s, { kind: 'form', prompt: 'Give the version.', options: ['Version'] })
    const approval = new ThreadHarness(ember()).turns.nth(0).approvals
    await approval.submit()
    await approval.formErrors.should.have.length(1)
    await s.server.commandTypes.should.eql([])
    await approval.state.should.equal('open')
    await approval.fill('Version', '2.0.0')
    await approval.submit()
    await s.server.lastCommand.should.eql({
      type: 'answer',
      approval: 'p1',
      answer: { Version: '2.0.0' },
    })
  })

  test('shows a failure to send, and sends again', async function () {
    const session = s.session
    await render(<template><Thread @session={{session}} /></template>)
    await humanStep(s, { kind: 'approval', prompt: 'Deploy to prod?', options: null })
    const approval = new ThreadHarness(ember()).turns.nth(0).approvals
    s.fake.refuseNext('The server is not available.')
    await approval.approve()
    await approval.state.should.equal('failed')
    await approval.error.should.equal('The server is not available.')
    await approval.approve()
    await approval.state.should.equal('answered')
  })

  test('closes when another person answers first', async function () {
    const session = s.session
    await render(<template><Thread @session={{session}} /></template>)
    await humanStep(s, { kind: 'approval', prompt: 'Deploy to prod?', options: null })
    await s.fake.resource({
      type: 'approval',
      id: 'p1',
      attributes: {
        kind: 'approval',
        state: 'answered',
        prompt: 'Deploy to prod?',
        options: null,
        answer: 'approve',
      },
      relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
    })
    const approval = new ThreadHarness(ember()).turns.nth(0).approvals
    await approval.state.should.equal('answered')
    await approval.isOpen.should.equal(false)
  })
})
