import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parse } from 'yaml'
import {
  PIN,
  buildArgs,
  checkClosure,
  expectedOverrides,
  readConfig,
  vendorDir,
} from './vendor-link.mjs'

const config = readConfig()

test('Dovetail is pinned to the first commit of the plan', () => {
  const dovetail = config.sources.dovetail
  assert.equal(dovetail.commit, '3eca71d4a6196a04c264725704b1a1dc995f32e7')
  assert.equal(dovetail.branch, 'feat/joe/dovetail-v1')
  assert.equal(dovetail.repository, 'https://github.com/joegaudet/dovetail.git')
  assert.match(PIN, /^[0-9a-f]{40}$/)
})

test('each vendored package goes into a folder of .vendor', () => {
  assert.equal(vendorDir('dovetail', '@dovetail-ts/core'), '.vendor/dovetail/core')
  assert.equal(vendorDir('dovetail', '@dovetail-ts/transport-ws'), '.vendor/dovetail/transport-ws')
})

test('the overrides of pnpm-workspace.yaml point at the vendored folders, and only there', () => {
  const workspace = parse(readFileSync(new URL('../pnpm-workspace.yaml', import.meta.url), 'utf8'))
  const vendored = Object.fromEntries(
    Object.entries(workspace.overrides ?? {}).filter(([, target]) =>
      String(target).includes('.vendor/'),
    ),
  )
  assert.deepEqual(vendored, expectedOverrides(config))
  assert.deepEqual(expectedOverrides({ sources: { a: { packages: ['@a-ts/x'] } } }), {
    '@a-ts/x': 'file:./.vendor/a/x',
  })
})

test('the closure check finds a dependency of a vendored package that is not vendored', () => {
  const packed = {
    '@dovetail-ts/core': { dependencies: { '@dovetail-ts/crdt': '0.0.0', idb: '^8.0.4' } },
  }
  assert.deepEqual(checkClosure(packed, '@dovetail-ts/'), [
    '@dovetail-ts/crdt (of @dovetail-ts/core)',
  ])
  assert.deepEqual(
    checkClosure({ ...packed, '@dovetail-ts/crdt': { dependencies: {} } }, '@dovetail-ts/'),
    [],
  )
})

test('readConfig refuses a commit that is not a full SHA', () => {
  assert.throws(
    () =>
      readConfig({
        sources: { x: { repository: 'r', branch: 'b', commit: 'main', packages: ['@x/y'] } },
      }),
    /full commit SHA/,
  )
})

test('the source builds one package at a time, so that two tsc --build runs do not write the same files', () => {
  const args = buildArgs(['--filter', '@dovetail-ts/core...'])
  assert.deepEqual(args, [
    '--workspace-concurrency=1',
    '--filter',
    '@dovetail-ts/core...',
    'run',
    'build',
  ])
})
