#!/usr/bin/env node
// `pnpm preflight`: reports the tools that the gate needs, before the first run. It uses only
// Node built-ins, so it runs before `pnpm install`.
//
//   node scripts/preflight.mjs
//
// It fails when a required tool is missing or too old. Docker is optional: only the opt-in
// live tests (docs/gate.md) need it.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/** The checks, in order. `minimum` is the oldest version that the gate accepts. */
export const CHECKS = [
  { name: 'Node', minimum: '24.0.0', required: true },
  { name: 'pnpm', minimum: '10.0.0', required: true },
  { name: 'Ruby', minimum: '3.3.0', required: true },
  { name: 'Python', minimum: '3.11.0', required: true },
  { name: 'Chrome', required: true },
  { name: 'Docker', required: false },
  { name: 'Vendor link', required: true },
]

/** The first version number (two or more parts) in the output of a tool, or null. */
export function readVersion(output) {
  return /(\d+\.\d+(?:\.\d+)*)/.exec(output)?.[1] ?? null
}

function atLeast(version, minimum) {
  const a = version.split('.').map(Number)
  const b = minimum.split('.').map(Number)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0)
    if (diff !== 0) return diff > 0
  }
  return true
}

/** The result of a check for a version that was found (or null). */
export function evaluate(check, version) {
  if (version === null)
    return check.required
      ? { name: check.name, ok: false, detail: 'not found' }
      : { name: check.name, ok: true, detail: 'not found (only the opt-in live tests need it)' }
  if (check.minimum && !atLeast(version, check.minimum))
    return {
      name: check.name,
      ok: false,
      detail: `${version}; Foreman needs ${check.minimum} or newer`,
    }
  return { name: check.name, ok: true, detail: version }
}

/**
 * The Chrome of the Ember tests: CHROME_BIN, or a Playwright Chromium in /opt/pw-browsers (as
 * testem.cjs finds it), or null. CI uses the Chrome of the runner.
 */
export function findChrome(env = process.env, exists = existsSync, list = readdirSync) {
  if (env.CHROME_BIN) return env.CHROME_BIN
  const root = '/opt/pw-browsers'
  let folders
  try {
    folders = list(root)
  } catch {
    return null
  }
  for (const folder of folders
    .filter(name => name.startsWith('chromium'))
    .sort()
    .reverse())
    for (const binary of ['chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome']) {
      const path = join(root, folder, binary)
      if (exists(path)) return path
    }
  return null
}

/** The text of the report, and whether each check passed. */
export function report(results) {
  return {
    text: results.map(r => `${r.ok ? 'ok  ' : 'FAIL'}  ${r.name}: ${r.detail}`).join('\n'),
    ok: results.every(r => r.ok),
  }
}

function versionOf(command, args = ['--version']) {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  if (result.error || result.status !== 0) return null
  return readVersion(`${result.stdout}${result.stderr}`)
}

function chromeVersion() {
  const chrome = findChrome()
  if (chrome) return versionOf(chrome)
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const version = versionOf(name)
    if (version) return version
  }
  return null
}

/** The pin of vendor-link.json when .vendor/ has it, or null. */
function vendorLink() {
  const config = JSON.parse(readFileSync(join(ROOT, 'vendor-link.json'), 'utf8'))
  for (const [name, source] of Object.entries(config.sources)) {
    const stamp = join(ROOT, '.vendor', name, '.commit')
    if (!existsSync(stamp) || readFileSync(stamp, 'utf8').trim() !== source.commit) return null
  }
  return Object.values(config.sources)
    .map(source => source.commit.slice(0, 12))
    .join(', ')
}

function main() {
  const found = {
    Node: process.versions.node,
    pnpm: versionOf('pnpm'),
    Ruby: versionOf('ruby'),
    Python: versionOf('python3'),
    Chrome: chromeVersion(),
    Docker: versionOf('docker'),
  }
  const results = CHECKS.map(check => {
    if (check.name !== 'Vendor link') return evaluate(check, found[check.name])
    const pin = vendorLink()
    return pin
      ? { name: check.name, ok: true, detail: `at ${pin}` }
      : { name: check.name, ok: false, detail: 'run `node scripts/vendor-link.mjs`' }
  })
  const { text, ok } = report(results)
  console.log(text)
  process.exit(ok ? 0 : 1)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
