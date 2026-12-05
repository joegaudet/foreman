import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { SkillsPanel } from '@foreman-ts/ember'
import { SkillsPanelHarness } from '@foreman-ts/test-support'
import { setupSession } from './setup.ts'
import type { Setup } from './setup.ts'

module('Chat | SkillsPanel', function (hooks) {
  setupRenderingTest(hooks)
  let s: Setup
  hooks.beforeEach(function () {
    s = setupSession()
  })
  hooks.afterEach(function () {
    s.session.stop()
  })

  test('lists the skills, with the pinned and the triggered skills', async function () {
    const session = s.session
    await render(<template><SkillsPanel @session={{session}} /></template>)
    const panel = new SkillsPanelHarness(ember())
    await panel.skills.should.eql(['House style', 'SQL helper', 'Ember expert'])
    await panel.pinned.should.eql(['House style'])
    await panel.triggered.should.eql(['Ember expert'])
    await panel.isEnabled('House style').should.equal(true)
    await panel.isEnabled('SQL helper').should.equal(false)
  })

  test('turns a skill on and off', async function () {
    const session = s.session
    await render(<template><SkillsPanel @session={{session}} /></template>)
    const panel = new SkillsPanelHarness(ember())
    await panel.toggle('SQL helper')
    await panel.isEnabled('SQL helper').should.equal(true)
    await s.server.lastCommand.should.eql({
      type: 'skill',
      skill: 'sql',
      enabled: true,
      skills: { enabled: ['SQL helper'], disabled: [] },
    })
    await panel.toggle('SQL helper')
    await panel.isEnabled('SQL helper').should.equal(false)
    await s.server.lastCommand.should.eql({
      type: 'skill',
      skill: 'sql',
      enabled: false,
      skills: { enabled: [], disabled: ['SQL helper'] },
    })
  })

  test('shows the skills that the session turns on and off for itself', async function () {
    const session = s.session
    await render(<template><SkillsPanel @session={{session}} /></template>)
    const panel = new SkillsPanelHarness(ember())
    await s.fake.resource({
      type: 'session',
      id: 's1',
      attributes: {
        skills: { enabled: ['SQL helper'], disabled: ['Ember expert', 'House style'] },
      },
    })
    await panel.isEnabled('SQL helper').should.equal(true)
    await panel.isEnabled('Ember expert').should.equal(false)
    await panel.isEnabled('House style').should.equal(true)
    await panel.toggle('Ember expert')
    await s.server.lastCommand.should.deep.include({
      skills: { enabled: ['SQL helper', 'Ember expert'], disabled: ['House style'] },
    })
  })

  test('keeps a pinned skill on', async function () {
    const session = s.session
    await render(<template><SkillsPanel @session={{session}} /></template>)
    const panel = new SkillsPanelHarness(ember())
    await panel.canToggle('House style').should.equal(false)
    await panel.canToggle('SQL helper').should.equal(true)
  })

  test('rolls back a change that the server refused', async function () {
    const session = s.session
    await render(<template><SkillsPanel @session={{session}} /></template>)
    const panel = new SkillsPanelHarness(ember())
    s.fake.refuseNext('You cannot change this skill.')
    await panel.toggle('SQL helper')
    await panel.isEnabled('SQL helper').should.equal(false)
  })
})
