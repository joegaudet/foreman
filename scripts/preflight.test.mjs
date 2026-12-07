import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CHECKS, evaluate, findChrome, readVersion, report } from './preflight.mjs'

test('it checks Node, pnpm, Ruby, Python, Chrome and Docker', () => {
  // Dovetail is on npm and RubyGems.org, so there is no vendor link to check (ADR 0190).
  assert.deepEqual(
    CHECKS.map(check => check.name),
    ['Node', 'pnpm', 'Ruby', 'Python', 'Chrome', 'Docker'],
  )
  assert.deepEqual(
    CHECKS.filter(check => !check.required).map(check => check.name),
    ['Docker'],
  )
})

test('it reads the version in the output of a tool', () => {
  assert.equal(readVersion('v24.11.1'), '24.11.1')
  assert.equal(readVersion('ruby 3.3.6 (2024-11-05 revision 75015d4c1f) [x86_64-linux]'), '3.3.6')
  assert.equal(readVersion('Python 3.11.18'), '3.11.18')
  assert.equal(readVersion('Chromium 143.0.7499.4'), '143.0.7499.4')
  assert.equal(readVersion('Docker version 28.1.1, build 4eba377'), '28.1.1')
  assert.equal(readVersion('no number here'), null)
})

test('it compares a version with the minimum', () => {
  const node = { name: 'Node', minimum: '24.0.0', required: true }
  assert.deepEqual(evaluate(node, '24.11.1'), { name: 'Node', ok: true, detail: '24.11.1' })
  assert.deepEqual(evaluate(node, '22.12.0'), {
    name: 'Node',
    ok: false,
    detail: '22.12.0; Foreman needs 24.0.0 or newer',
  })
  assert.deepEqual(evaluate(node, null), { name: 'Node', ok: false, detail: 'not found' })
  const docker = { name: 'Docker', required: false }
  assert.deepEqual(evaluate(docker, null), {
    name: 'Docker',
    ok: true,
    detail: 'not found (only the opt-in live tests need it)',
  })
})

test('it finds Chrome from CHROME_BIN, or a Playwright Chromium', () => {
  const exists = path => path === '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'
  const list = () => ['chromium-1243', 'ffmpeg-1011']
  assert.equal(
    findChrome({ CHROME_BIN: '/usr/bin/chrome' }, () => true, list),
    '/usr/bin/chrome',
  )
  assert.equal(findChrome({}, exists, list), '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome')
  assert.equal(
    findChrome(
      {},
      () => false,
      () => [],
    ),
    null,
  )
})

test('the report has one line for each check, and fails when a required check fails', () => {
  const { text, ok } = report([
    { name: 'Node', ok: true, detail: '24.11.1' },
    { name: 'Ruby', ok: false, detail: 'not found' },
  ])
  assert.equal(text, 'ok    Node: 24.11.1\nFAIL  Ruby: not found')
  assert.equal(ok, false)
  assert.equal(report([{ name: 'Node', ok: true, detail: 'x' }]).ok, true)
})
