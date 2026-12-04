// The release check (ADR 0190): no release while a published package needs the vendor link.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { readRepo, vendorProblems } from './release-check.mjs'

const SCRIPT = join(import.meta.dirname, 'release-check.mjs')

const config = {
  sources: {
    dovetail: { packages: ['@dovetail-ts/core', '@dovetail-ts/server'] },
  },
}
const pkg = (name, fields = {}) => ({ manifest: { name, version: '0.1.0', ...fields } })

test('with no vendor link, nothing stops the release', () => {
  const packages = [pkg('@foreman-ts/server', { dependencies: { '@dovetail-ts/server': '^1' } })]
  assert.deepEqual(vendorProblems({ config: undefined, packages, native: [] }), [])
  assert.deepEqual(vendorProblems({ config: { sources: {} }, packages, native: [] }), [])
})

test('a public package that installs a vendored package stops the release', () => {
  const problems = vendorProblems({
    config,
    packages: [
      pkg('@foreman-ts/server', { dependencies: { '@dovetail-ts/server': '^1.0.0' } }),
      pkg('@foreman-ts/ember', { peerDependencies: { '@dovetail-ts/core': '^1.0.0' } }),
      pkg('@foreman-ts/cli', { optionalDependencies: { '@dovetail-ts/core': '^1.0.0' } }),
    ],
    native: [],
  })
  assert.deepEqual(problems, [
    '@foreman-ts/server depends on @dovetail-ts/server, which comes from .vendor/ (vendor-link.json)',
    '@foreman-ts/ember depends on @dovetail-ts/core, which comes from .vendor/ (vendor-link.json)',
    '@foreman-ts/cli depends on @dovetail-ts/core, which comes from .vendor/ (vendor-link.json)',
  ])
})

test('a dev dependency on a vendored package, or a private package, does not stop the release', () => {
  const problems = vendorProblems({
    config,
    packages: [
      pkg('@foreman-ts/core', { devDependencies: { '@dovetail-ts/core': '^1.0.0' } }),
      pkg('demo', { private: true, dependencies: { '@dovetail-ts/core': '^1.0.0' } }),
    ],
    native: [],
  })
  assert.deepEqual(problems, [])
})

test('a gem or Python package that takes a dependency from .vendor/ stops the release', () => {
  const problems = vendorProblems({
    config: undefined,
    packages: [],
    native: [
      { path: 'ruby/foreman-rails/Gemfile', text: 'gem "dovetail", path: "../../.vendor/src/x"\n' },
      { path: 'ruby/foreman-harness/Gemfile', text: 'gem "rake"\n' },
      { path: 'python/foreman-fastapi/pyproject.toml', text: 'dependencies = []\n' },
    ],
  })
  assert.deepEqual(problems, ['ruby/foreman-rails/Gemfile takes a dependency from .vendor/'])
})

test('a comment that names .vendor/ does not stop the release', () => {
  const problems = vendorProblems({
    config: undefined,
    packages: [],
    native: [
      {
        path: 'ruby/foreman-rails/Gemfile',
        text: '# Dovetail came from\n  # .vendor/src/dovetail (ADR 0050).\ngem "dovetail-rails", "~> 1.0"\n',
      },
    ],
  })
  assert.deepEqual(problems, [])
})

/** Runs the check as a command on a throwaway repo. */
function runOn(files) {
  const root = mkdtempSync(join(tmpdir(), 'release-check-'))
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(root, path, '..'), { recursive: true })
      writeFileSync(join(root, path), typeof text === 'string' ? text : JSON.stringify(text))
    }
    const run = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' })
    return { status: run.status, output: run.stdout + run.stderr, repo: readRepo(root) }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('the command stops with the problems and the steps that clear them', () => {
  const { status, output, repo } = runOn({
    'vendor-link.json': config,
    'packages/server/package.json': {
      name: '@foreman-ts/server',
      dependencies: { '@dovetail-ts/server': '^1.0.0' },
    },
    'packages/stray/README.md': 'a folder with no package.json',
    'ruby/foreman-rails/Gemfile': 'gem "dovetail-rails", path: "../../.vendor/src/dovetail"\n',
  })
  assert.equal(repo.packages.length, 1)
  assert.equal(status, 1)
  assert.match(output, /@foreman-ts\/server depends on @dovetail-ts\/server/)
  assert.match(output, /ruby\/foreman-rails\/Gemfile takes a dependency from \.vendor\//)
  assert.match(output, /~\/dev\/ship-dovetail\.sh/)
  assert.match(output, /ADR 0190/)
})

test('the command passes a repo with no vendor link', () => {
  const { status, output } = runOn({
    'packages/server/package.json': {
      name: '@foreman-ts/server',
      dependencies: { '@dovetail-ts/server': '^1.0.0' },
    },
    'ruby/foreman-rails/Gemfile': 'gem "dovetail-rails", "~> 1.0"\n',
  })
  assert.equal(status, 0, output)
})
