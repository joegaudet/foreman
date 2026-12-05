// The promises of the release workflows, checked: nothing publishes on a push or a merge. Only a
// pushed v* tag (release.yml, from the release kit) publishes, after the tag check and the release
// check (ADR 0190).
// pages.yml deploys the site, the guide and the stories, and publishes no package.
//
// The root has no YAML parser, so these tests read the workflow files as text, one top-level key
// or job at a time, with the comments removed. The model is the same test of Marquetry.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const ROOT = join(import.meta.dirname, '..')
const WORKFLOWS = join(ROOT, '.github', 'workflows')
const read = file => readFileSync(join(WORKFLOWS, file), 'utf8')

/** The text without YAML comments (a `#` at the start of a line or after whitespace). */
const uncommented = source =>
  source
    .split('\n')
    .map(line => line.replace(/(^|\s)#.*$/, ''))
    .filter(line => line.trim())
    .join('\n')

const depth = line => line.match(/^ */)[0].length

/** The lines of `key:` at the given indent, up to the next line that is not nested under it. */
function block(source, key, indent = '') {
  const lines = uncommented(source).split('\n')
  const start = lines.findIndex(line => new RegExp(`^${indent}${key}:( |$)`).test(line))
  assert.notEqual(start, -1, `\`${indent}${key}:\` is in the workflow`)
  const end = lines.findIndex((line, i) => i > start && depth(line) <= indent.length)
  return lines.slice(start, end === -1 ? undefined : end).join('\n')
}

/** The names directly under a block's key (one indent level deeper). */
const childKeys = (text, indent) =>
  text
    .split('\n')
    .slice(1)
    .map(line => line.match(new RegExp(`^${indent}([\\w-]+):`))?.[1])
    .filter(Boolean)

const job = (source, name) => block(source, name, '  ')
const TAG_ONLY = /^ {4}if: startsWith\(github\.ref, 'refs\/tags\/v'\)$/m

// The commands that put a package on a registry.
const PUBLISHES =
  /\bpnpm (run )?release\b|\bnpm publish\b|\bchangeset publish\b|scripts\/(release-kit\/)?publish\.mjs|\bgem push\b|gh-action-pypi-publish|\btwine\b|\buv publish\b/

test('release.yml runs on pushes to main and v* tags, nothing else', () => {
  const on = block(read('release.yml'), 'on')
  assert.deepEqual(childKeys(on, '  '), ['push'])
  assert.match(on, /branches: \[main\]/)
  assert.match(on, /tags: \['v\*'\]/)
})

test('release.yml is the workflow of the release kit, with the npm, PyPI and RubyGems jobs', () => {
  assert.deepEqual(childKeys(block(read('release.yml'), 'jobs'), '  '), [
    'version',
    'tag',
    'npm',
    'pypi-build',
    'pypi',
    'rubygems-build',
    'rubygems',
  ])
})

// The vendor link has no step in release.yml: main has no vendor-link.json, and
// scripts/ship-foreman.sh stops before the merge while the release check fails (ADR 0190).
test('the npm publish runs after the tag check, over OIDC, with the release check in the build', () => {
  const npm = job(read('release.yml'), 'npm')
  assert.match(npm, /^ {4}needs: tag$/m)
  assert.match(npm, /id-token: write/)
  const order = [
    'pnpm install --frozen-lockfile',
    'run: pnpm build:release',
    'node scripts/release-kit/publish.mjs',
    'gh release create',
  ].map(step => npm.indexOf(step))
  assert.ok(
    order.every(i => i !== -1),
    `each step is in the npm job: ${order}`,
  )
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
    'the steps are in order',
  )
  assert.match(job(read('release.yml'), 'tag'), TAG_ONLY)
})

test("release.yml's version job only opens the version PR, and needs the release App", () => {
  const version = job(read('release.yml'), 'version')
  assert.match(
    version,
    /^ {4}if: github\.ref == 'refs\/heads\/main' && vars\.RELEASE_APP_CLIENT_ID != ''$/m,
  )
  assert.match(version, /github-token: \$\{\{ steps\.app-token\.outputs\.token \}\}/)
  assert.doesNotMatch(version, PUBLISHES)
  assert.doesNotMatch(version, /publish/)
})

test('the release check (prepack:native) runs before the PyPI and the gem builds', () => {
  for (const [name, build] of [
    ['pypi-build', 'python -m build'],
    ['rubygems-build', 'gem build'],
  ]) {
    const text = job(read('release.yml'), name)
    const check = text.indexOf('run: pnpm prepack:native')
    assert.ok(check !== -1 && check < text.indexOf(build), name)
  }
})

test('the gem build builds foreman-harness before foreman-rails', () => {
  const build = job(read('release.yml'), 'rubygems-build')
  assert.ok(build.indexOf('ruby/foreman-harness') < build.indexOf('ruby/foreman-rails'))
})

test('the PyPI build builds python/foreman-fastapi', () => {
  assert.match(job(read('release.yml'), 'pypi-build'), /python -m build .* python\/foreman-fastapi/)
})

test('each action of the release and pages workflows is pinned to a commit', () => {
  for (const file of ['release.yml', 'pages.yml']) {
    const uses = [...uncommented(read(file)).matchAll(/uses: (\S+)/g)].map(m => m[1])
    assert.ok(uses.length > 0, file)
    for (const action of uses) assert.match(action, /@[0-9a-f]{40}$/, `${file}: ${action}`)
  }
})

test('pages.yml deploys docs/site with the guide and the stories, and publishes nothing', () => {
  const source = read('pages.yml')
  const on = block(source, 'on')
  assert.deepEqual(childKeys(on, '  '), ['push', 'workflow_dispatch'])
  assert.match(on, /branches: \[main\]/)
  const deploy = job(source, 'deploy')
  const order = [
    'node scripts/vendor-link.mjs',
    'pnpm install --frozen-lockfile',
    'pnpm build',
    'pnpm site:build',
    'path: docs/site',
  ].map(step => deploy.indexOf(step))
  assert.ok(
    order.every(i => i !== -1),
    `each step is in the deploy job: ${order}`,
  )
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
  )
  assert.doesNotMatch(deploy, /cache: pnpm/)
})

test('site:build puts the guide and the stories in docs/site, with the /foreman/ bases', () => {
  const scripts = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts
  assert.match(scripts['site:build'], /pnpm guide:build/)
  assert.match(
    scripts['site:build'],
    /FOREMAN_STORIES_BASE=\/foreman\/stories\/ pnpm stories:build/,
  )
  assert.match(scripts['site:build'], /cp -R test-app\/dist-jig docs\/site\/stories/)
})

test('the root scripts publish through the release kit and run the release check first', () => {
  const scripts = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts
  assert.equal(
    scripts['build:release'],
    'node scripts/release-check.mjs && pnpm build && node scripts/legal-files.mjs',
  )
  assert.equal(scripts.release, 'pnpm build:release && node scripts/release-kit/publish.mjs')
  assert.equal(scripts['prepack:native'], 'node scripts/release-check.mjs')
})

test('no other workflow publishes', () => {
  const others = readdirSync(WORKFLOWS).filter(
    file => /\.ya?ml$/.test(file) && file !== 'release.yml',
  )
  for (const file of others)
    assert.doesNotMatch(uncommented(read(file)), PUBLISHES, `${file} must not publish`)
})

// The tag check of release.yml, run as the workflow runs it, in a throwaway workspace.
function checkTag(version, packages) {
  const lines = read('release.yml').split('\n')
  const start = lines.findIndex(line => line.includes("<<'JS'"))
  const end = lines.findIndex((line, i) => i > start && line.trim() === 'JS')
  assert.ok(start !== -1 && end !== -1, "the tag check of release.yml is a <<'JS' heredoc")
  const body = lines.slice(start + 1, end)
  const indent = Math.min(...body.filter(l => l.trim()).map(l => l.match(/^ */)[0].length))

  const root = mkdtempSync(join(tmpdir(), 'release-tag-'))
  try {
    writeFileSync(join(root, 'check.cjs'), body.map(l => l.slice(indent)).join('\n'))
    for (const [dir, manifest] of Object.entries(packages)) {
      mkdirSync(join(root, 'packages', dir), { recursive: true })
      writeFileSync(join(root, 'packages', dir, 'package.json'), JSON.stringify(manifest))
    }
    mkdirSync(join(root, 'packages', 'stray'), { recursive: true })
    const run = spawnSync(process.execPath, ['check.cjs', version], { cwd: root, encoding: 'utf8' })
    return { status: run.status, output: run.stdout + run.stderr }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test("the tag check passes when each public package has the tag's version", () => {
  const { status } = checkTag('0.1.0', {
    core: { name: '@foreman-ts/core', version: '0.1.0' },
    ember: { name: '@foreman-ts/ember', version: '0.1.0' },
    demo: { name: 'demo', version: '0.0.0', private: true },
  })
  assert.equal(status, 0)
})

test('the tag check names each public package whose version is different', () => {
  const { status, output } = checkTag('0.2.0', {
    core: { name: '@foreman-ts/core', version: '0.2.0' },
    ember: { name: '@foreman-ts/ember', version: '0.1.0' },
  })
  assert.equal(status, 1)
  assert.match(output, /::error::@foreman-ts\/ember is 0\.1\.0, tag is v0\.2\.0/)
  assert.doesNotMatch(output, /@foreman-ts\/core is/)
})
