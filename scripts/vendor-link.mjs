#!/usr/bin/env node
// The vendor link: packages that are not on npm yet (docs/plan.md, "Dependencies that are not
// on npm yet"). For each source of vendor-link.json, the script:
//
//   1. fetches the pinned commit into .vendor/src/<source>,
//   2. installs and builds the packages of the list (and their dependencies) with the pnpm of
//      the source,
//   3. packs each package (`pnpm pack`, so `workspace:*` becomes a version), and unpacks it
//      into .vendor/<source>/<name>.
//
// The overrides of pnpm-workspace.yaml point at those folders. Run it before `pnpm install`:
//
//   node scripts/vendor-link.mjs           # skips a source that is already at its pin
//   node scripts/vendor-link.mjs --force   # builds again
//
// It needs git and the network. It uses only Node built-ins, because it runs before the
// install.
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Checks the shape of a config, and returns it. With no argument, reads vendor-link.json. */
export function readConfig(
  config = JSON.parse(readFileSync(join(ROOT, 'vendor-link.json'), 'utf8')),
) {
  for (const [name, source] of Object.entries(config.sources ?? {})) {
    for (const key of ['repository', 'branch', 'commit'])
      if (typeof source[key] !== 'string') throw new Error(`vendor-link: ${name} has no ${key}`)
    if (!/^[0-9a-f]{40}$/.test(source.commit))
      throw new Error(`vendor-link: the commit of ${name} must be a full commit SHA`)
    if (!Array.isArray(source.packages) || source.packages.length === 0)
      throw new Error(`vendor-link: ${name} has no packages`)
  }
  return config
}

/** The pin of Dovetail. */
export const PIN = readConfig().sources.dovetail.commit

/** The folder of a vendored package, relative to the root: `.vendor/dovetail/core`. */
export function vendorDir(source, packageName) {
  return `.vendor/${source}/${packageName.split('/').at(-1)}`
}

/** The overrides that pnpm-workspace.yaml must have for the sources of `config`. */
export function expectedOverrides(config) {
  const overrides = {}
  for (const [source, { packages }] of Object.entries(config.sources))
    for (const name of packages) overrides[name] = `file:./${vendorDir(source, name)}`
  return overrides
}

/**
 * The dependencies with `prefix` of the packed packages that are not packed too, as
 * `<dependency> (of <package>)`. Each one must go in the list of vendor-link.json.
 */
export function checkClosure(packed, prefix) {
  const missing = []
  for (const [name, manifest] of Object.entries(packed))
    for (const dependency of Object.keys(manifest.dependencies ?? {}))
      if (dependency.startsWith(prefix) && !(dependency in packed))
        missing.push(`${dependency} (of ${name})`)
  return missing
}

// The build runs one package at a time. In parallel, `tsc --build --force` in two packages
// writes the declarations of a shared dependency at the same time, and the build fails.
export function buildArgs(filters) {
  return ['--workspace-concurrency=1', ...filters, 'run', 'build']
}

const run = (command, args, cwd) =>
  execFileSync(command, args, { cwd, stdio: ['ignore', 'inherit', 'inherit'] })

/** The folder of each package of a pnpm workspace, by name. */
function workspacePackages(checkout) {
  const folders = {}
  for (const entry of readdirSync(join(checkout, 'packages'), { withFileTypes: true })) {
    const manifest = join(checkout, 'packages', entry.name, 'package.json')
    if (entry.isDirectory() && existsSync(manifest))
      folders[JSON.parse(readFileSync(manifest, 'utf8')).name] = join(
        checkout,
        'packages',
        entry.name,
      )
  }
  return folders
}

function linkSource(name, source, force) {
  const stamp = join(ROOT, '.vendor', name, '.commit')
  const present = source.packages.every(pkg => existsSync(join(ROOT, vendorDir(name, pkg))))
  if (
    !force &&
    present &&
    existsSync(stamp) &&
    readFileSync(stamp, 'utf8').trim() === source.commit
  ) {
    console.log(`vendor-link: ${name} is at ${source.commit}`)
    return
  }
  const checkout = join(ROOT, '.vendor', 'src', name)
  mkdirSync(checkout, { recursive: true })
  if (!existsSync(join(checkout, '.git'))) {
    run('git', ['init', '--quiet'], checkout)
    run('git', ['remote', 'add', 'origin', source.repository], checkout)
  }
  console.log(`vendor-link: fetch ${source.repository} ${source.commit}`)
  run('git', ['fetch', '--quiet', '--depth', '1', 'origin', source.commit], checkout)
  run('git', ['checkout', '--quiet', '--force', source.commit], checkout)
  run('git', ['clean', '--quiet', '-fdx', '-e', 'node_modules'], checkout)

  // The pnpm of the source, so its lockfile installs as it is.
  const manager = JSON.parse(readFileSync(join(checkout, 'package.json'), 'utf8')).packageManager
  const pnpm = ['--yes', manager ?? 'pnpm']
  const filters = source.packages.flatMap(pkg => ['--filter', `${pkg}...`])
  run('npx', [...pnpm, 'install', '--frozen-lockfile', ...filters], checkout)
  run('npx', [...pnpm, ...buildArgs(filters)], checkout)

  const folders = workspacePackages(checkout)
  const packed = {}
  const out = mkdtempSync(join(tmpdir(), `vendor-${name}-`))
  for (const pkg of source.packages) {
    if (!folders[pkg]) throw new Error(`vendor-link: ${name} has no package ${pkg}`)
    const before = new Set(readdirSync(out))
    run('npx', [...pnpm, 'pack', '--pack-destination', out], folders[pkg])
    const tarball = readdirSync(out).find(file => !before.has(file) && file.endsWith('.tgz'))
    if (!tarball) throw new Error(`vendor-link: pnpm pack wrote no tarball for ${pkg}`)
    const target = join(ROOT, vendorDir(name, pkg))
    rmSync(target, { recursive: true, force: true })
    mkdirSync(target, { recursive: true })
    run('tar', ['xzf', join(out, tarball), '-C', target, '--strip-components=1'], ROOT)
    packed[pkg] = JSON.parse(readFileSync(join(target, 'package.json'), 'utf8'))
  }
  rmSync(out, { recursive: true, force: true })
  const scope = `${source.packages[0].split('/')[0]}/`
  const missing = checkClosure(packed, scope)
  if (missing.length > 0)
    throw new Error(`vendor-link: add these packages to vendor-link.json: ${missing.join(', ')}`)
  writeFileSync(stamp, `${source.commit}\n`)
  console.log(
    `vendor-link: ${name} ${source.commit}: ${source.packages.length} packages in .vendor/${name}`,
  )
}

function main() {
  const config = readConfig()
  const force = process.argv.includes('--force')
  for (const [name, source] of Object.entries(config.sources)) linkSource(name, source, force)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
