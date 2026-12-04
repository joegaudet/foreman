import { describe, expect, it } from 'vitest'
import { ApprovalMachine, ComposerMachine, OutboxMachine } from '../../src/chat/machines.ts'

describe('OutboxMachine', () => {
  it('starts online, and queues messages only while offline', () => {
    const outbox = new OutboxMachine().start()
    expect(outbox.state.value).toBe('online')
    expect(outbox.can.enqueue).toBe(false)
    outbox.disconnect()
    expect(outbox.state.value).toBe('offline')
    outbox.enqueue({ id: 'q1', text: 'Hello', attachments: [] })
    outbox.enqueue({ id: 'q2', text: 'Again', attachments: [] })
    expect(outbox.queue.map(message => message.text)).toEqual(['Hello', 'Again'])
  })

  it('drains the queue after it connects again', () => {
    const outbox = new OutboxMachine().start()
    outbox.disconnect()
    outbox.enqueue({ id: 'q1', text: 'Hello', attachments: [] })
    expect(outbox.can.drain).toBe(false)
    outbox.connect()
    expect(outbox.state.value).toBe('online')
    expect(outbox.queue).toHaveLength(1)
    outbox.drain()
    expect(outbox.queue).toEqual([])
  })
})

describe('ApprovalMachine', () => {
  it('sends an answer, then is answered', () => {
    const approval = new ApprovalMachine().start()
    expect(approval.state.value).toBe('open')
    approval.submit()
    expect(approval.state.value).toBe('sending')
    approval.confirm()
    expect(approval.state.value).toBe('answered')
  })

  it('keeps the message of a failure, and can send again', () => {
    const approval = new ApprovalMachine().start()
    approval.submit()
    approval.fail('The server refused the answer.')
    expect(approval.state.value).toBe('failed')
    expect(approval.error).toBe('The server refused the answer.')
    approval.submit()
    expect(approval.state.value).toBe('sending')
    expect(approval.error).toBeNull()
  })

  it('is answered when another person answers first', () => {
    const approval = new ApprovalMachine().start()
    approval.confirm()
    expect(approval.state.value).toBe('answered')
    expect(approval.can.submit).toBe(false)
  })
})

describe('ComposerMachine', () => {
  it('composes a new message, or edits one turn', () => {
    const composer = new ComposerMachine().start()
    expect(composer.state.value).toBe('compose')
    composer.edit('u1')
    expect(composer.state.value).toBe('editing')
    expect(composer.editOf).toBe('u1')
    composer.done()
    expect(composer.state.value).toBe('compose')
    expect(composer.editOf).toBeNull()
  })
})
