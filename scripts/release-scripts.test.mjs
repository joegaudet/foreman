import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { accessSync, constants, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const ROOT = join(import.meta.dirname, '..')
const SETUP = join(ROOT, 'scripts/setup-foreman.sh')
const SHIP = join(ROOT, 'scripts/ship-foreman.sh')

/** The names of the packages that go to npm: each package that is not private. */
function publicPackages() {
  return readdirSync(join(ROOT, 'packages'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry =>
      JSON.parse(readFileSync(join(ROOT, 'packages', entry.name, 'package.json'), 'utf8')),
    )
    .filter(pkg => pkg.private !== true)
    .map(pkg => pkg.name)
    .sort()
}

/** Runs a script with `--dry-run`. A dry run prints the commands and runs none of them. */
function dryRun(script) {
  return execFileSync('bash', [script, '--dry-run'], { cwd: ROOT, encoding: 'utf8' })
}

for (const script of [SETUP, SHIP]) {
  test(`${script.replace(`${ROOT}/`, '')} is an executable bash script with strict mode`, () => {
    accessSync(script, constants.X_OK)
    const text = readFileSync(script, 'utf8')
    assert.match(text, /^#!\/usr\/bin\/env bash\n/)
    assert.match(text, /\nset -euo pipefail\n/)
    execFileSync('bash', ['-n', script])
  })
}

test('the setup script makes trusted publishing for each public package', () => {
  const out = dryRun(SETUP)
  const names = publicPackages()
  assert.ok(names.length > 20, 'Foreman has more than 20 public packages')
  for (const name of names) {
    assert.ok(name.startsWith('@foreman-ts/'), `${name} is in the foreman-ts scope`)
    assert.ok(
      out.includes(`npm trust github ${name} --repo joegaudet/foreman --file release.yml --yes`),
      `the setup script trusts ${name}`,
    )
  }
  assert.ok(out.includes('npm org ls foreman-ts'), 'the setup script checks the npm org')
})

test('the ship script releases the branch and then the site, and changes nothing in a dry run', () => {
  const out = dryRun(SHIP)
  const release = out.indexOf(
    'bash ~/.claude/skills/oss-release/release.sh --merge feat/joe/foreman-v1',
  )
  const site = out.indexOf(
    'bash ~/.claude/skills/release-workbench/release-workbench.sh --no-release',
  )
  assert.ok(release >= 0, 'the ship script runs the release of feat/joe/foreman-v1')
  assert.ok(site > release, 'the ship script updates the site after the release')
  assert.ok(out.includes('joegaudet/joegaudet.github.io'), 'the ship script merges the site PR')
  assert.ok(out.includes('joegaudet/jig'), 'the ship script merges the Jig PR')
})
