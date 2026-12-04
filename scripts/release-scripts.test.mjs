import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { spawnSync } from 'node:child_process'
import {
  accessSync,
  constants,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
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

/**
 * Runs a script with `--dry-run`. A dry run prints the commands and runs none of them. The ship
 * script releases this checkout (FOREMAN_DIR), because CI has no ~/dev/foreman.
 */
function dryRun(script) {
  return execFileSync('bash', [script, '--dry-run'], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, FOREMAN_DIR: ROOT },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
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
      out.includes(
        `npx -y npm@latest trust github ${name} --repo joegaudet/foreman --file release.yml --allow-publish --yes`,
      ),
      `the setup script trusts ${name}`,
    )
  }
  assert.ok(out.includes('npm org ls foreman-ts'), 'the setup script checks the npm org')
})

test('a trust that fails does not stop the setup script (E409: the package is trusted)', () => {
  const text = readFileSync(SETUP, 'utf8')
  assert.match(text, /--allow-publish --yes \|\|/)
})

test('the setup script gives the same workflow and environment as the publish jobs', () => {
  const out = dryRun(SETUP)
  const release = readFileSync(join(ROOT, '.github/workflows/release.yml'), 'utf8')
  const environment = release.match(/^ {4}environment: (\S+)$/m)[1]
  assert.match(out, /foreman-harness: .*rubygems\.org/)
  assert.match(out, /foreman-rails: .*rubygems\.org/)
  assert.match(out, /foreman-fastapi: .*pypi\.org/)
  assert.ok(
    out.includes(`environment ${environment}`),
    `the PyPI page gets environment ${environment}`,
  )
  assert.ok(out.includes('workflow release.yml'))
  assert.match(out, /RUBYGEMS_OWNER_ID/)
  assert.match(out, /GitHub Actions/, 'the setup script gives the Pages source')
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

test('the ship script marks the draft PRs ready before it merges them, as joegaudet', () => {
  const out = dryRun(SHIP)
  for (const repo of ['joegaudet/joegaudet.github.io', 'joegaudet/jig']) {
    const ready = out.indexOf(`gh pr ready feat/joe/foreman --repo ${repo}`)
    const merge = out.indexOf(`gh pr merge feat/joe/foreman --repo ${repo}`)
    assert.ok(ready >= 0 && merge > ready, repo)
  }
  assert.match(readFileSync(SHIP, 'utf8'), /gh auth token --user joegaudet/)
})

test('the ship script runs the release check first, and a dry run only warns', () => {
  const out = dryRun(SHIP)
  const check = out.indexOf(`node ${ROOT}/scripts/release-check.mjs ${ROOT}`)
  const release = out.indexOf('oss-release/release.sh')
  assert.ok(check >= 0 && check < release, 'the check comes before the release')
})

test('a real run of the ship script stops before the release while a package needs .vendor/', () => {
  // A throwaway repo that needs the vendor link, and a throwaway HOME: if the check let the run
  // through, the commands would find no release.sh and no gh login.
  const repo = mkdtempSync(join(tmpdir(), 'ship-foreman-'))
  const home = mkdtempSync(join(tmpdir(), 'ship-foreman-home-'))
  try {
    mkdirSync(join(repo, 'scripts'))
    mkdirSync(join(repo, 'packages', 'server'), { recursive: true })
    writeFileSync(
      join(repo, 'scripts', 'release-check.mjs'),
      readFileSync(join(ROOT, 'scripts/release-check.mjs')),
    )
    writeFileSync(
      join(repo, 'vendor-link.json'),
      JSON.stringify({ sources: { dovetail: { packages: ['@dovetail-ts/server'] } } }),
    )
    writeFileSync(
      join(repo, 'packages', 'server', 'package.json'),
      JSON.stringify({ name: '@foreman-ts/server', dependencies: { '@dovetail-ts/server': '^1' } }),
    )
    const run = spawnSync('bash', [SHIP], {
      encoding: 'utf8',
      env: { ...process.env, FOREMAN_DIR: repo, HOME: home },
    })
    const output = run.stdout + run.stderr
    assert.notEqual(run.status, 0)
    assert.match(output, /ship-dovetail\.sh/)
    assert.doesNotMatch(output, /oss-release\/release\.sh/)
  } finally {
    rmSync(repo, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true })
  }
})
