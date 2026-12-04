// Each published package carries the LICENSE of the root: its `files` list it, and
// scripts/publish.mjs copies it in for the pack and removes the copy after.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { LEGAL_FILES, ROOT, withLegalFiles } from './legal-files.mjs'

const packages = readdirSync(join(ROOT, 'packages'))
  .filter(dir => existsSync(join(ROOT, 'packages', dir, 'package.json')))
  .map(dir => JSON.parse(readFileSync(join(ROOT, 'packages', dir, 'package.json'), 'utf8')))
  .filter(manifest => !manifest.private)

test('the legal files are the LICENSE of the root', () => {
  assert.deepEqual(LEGAL_FILES, ['LICENSE'])
  assert.ok(packages.length > 20, `found ${packages.length}`)
})

for (const manifest of packages) {
  test(`${manifest.name} lists the legal files and the release fields`, () => {
    for (const file of LEGAL_FILES) assert.ok(manifest.files.includes(file), `"files" has ${file}`)
    assert.equal(manifest.license, 'MIT')
    assert.equal(manifest.publishConfig?.access, 'public')
    assert.equal(manifest.repository?.url, 'git+https://github.com/joegaudet/foreman.git')
  })
}

test('withLegalFiles copies the root files in for the call, and removes them after', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'foreman-legal-'))
  try {
    let seen
    await withLegalFiles(dir, () => {
      seen = readFileSync(join(dir, 'LICENSE'), 'utf8')
    })
    assert.equal(seen, readFileSync(join(ROOT, 'LICENSE'), 'utf8'))
    assert.equal(existsSync(join(dir, 'LICENSE')), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('withLegalFiles removes the copies when the call fails', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'foreman-legal-'))
  try {
    await assert.rejects(
      withLegalFiles(dir, () => {
        throw new Error('pack failed')
      }),
      /pack failed/,
    )
    assert.equal(existsSync(join(dir, 'LICENSE')), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('withLegalFiles keeps a LICENSE that the package has of its own', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'foreman-legal-'))
  try {
    writeFileSync(join(dir, 'LICENSE'), 'own')
    await withLegalFiles(dir, () => {})
    assert.equal(readFileSync(join(dir, 'LICENSE'), 'utf8'), 'own')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
