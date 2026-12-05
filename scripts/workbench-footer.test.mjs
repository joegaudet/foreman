// The site shows the shared Ember Workbench footer. Its settings are in workbench-footer.json;
// `node scripts/workbench-footer/footer.mjs` writes it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { check } from './workbench-footer/footer.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

test('the Ember Workbench footer is current on each page', () => {
  assert.deepEqual(check(ROOT), [])
})
