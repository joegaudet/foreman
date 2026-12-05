#!/usr/bin/env node
// The release check (ADR 0190). A published package must not need the vendor link: npm, RubyGems
// and PyPI do not have the packages of .vendor/, so an install of such a package fails. The check
// stops the release while a public package installs a package of vendor-link.json, or while a gem
// or the Python package takes a dependency from .vendor/.
//
//   node scripts/release-check.mjs [root]
//
// The `build:release` script (the build of release.yml, and the `release` script), the
// `prepack:native` script (oss-release runs it before the gems and the wheel) and
// scripts/ship-foreman.sh run it. It uses only Node built-ins.
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

// The fields that npm installs. A dev dependency does not get to a user.
const INSTALLED = ['dependencies', 'peerDependencies', 'optionalDependencies']
const NATIVE = [
  ['ruby', ['Gemfile']],
  ['python', ['pyproject.toml']],
]

/** One line for each reason that the release must stop. Empty means go. */
export function vendorProblems({ config, packages, native }) {
  const vendored = new Set(
    Object.values(config?.sources ?? {}).flatMap(source => source.packages ?? []),
  )
  const problems = []
  for (const { manifest } of packages) {
    if (manifest.private) continue
    const names = new Set(INSTALLED.flatMap(field => Object.keys(manifest[field] ?? {})))
    for (const name of names)
      if (vendored.has(name))
        problems.push(
          `${manifest.name} depends on ${name}, which comes from .vendor/ (vendor-link.json)`,
        )
  }
  // A comment line (Gemfile and TOML both use `#`) can name .vendor/ and take nothing from it.
  for (const { path, text } of native)
    if (text.split('\n').some(line => !line.trim().startsWith('#') && line.includes('.vendor/')))
      problems.push(`${path} takes a dependency from .vendor/`)
  return problems
}

/** The inputs of `vendorProblems`, read from a repo. */
export function readRepo(root = ROOT) {
  const configFile = join(root, 'vendor-link.json')
  const config = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')) : undefined
  const dirs = parent => (existsSync(join(root, parent)) ? readdirSync(join(root, parent)) : [])
  const packages = dirs('packages')
    .map(dir => join(root, 'packages', dir, 'package.json'))
    .filter(file => existsSync(file))
    .map(file => ({ manifest: JSON.parse(readFileSync(file, 'utf8')) }))
  const native = NATIVE.flatMap(([parent, files]) =>
    dirs(parent).flatMap(dir =>
      files
        .map(file => `${parent}/${dir}/${file}`)
        .filter(path => existsSync(join(root, path)))
        .map(path => ({ path, text: readFileSync(join(root, path), 'utf8') })),
    ),
  )
  return { config, packages, native }
}

// realpathSync: a path through a symlink (/var is /private/var on macOS) is still this script.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = vendorProblems(readRepo(resolve(process.argv[2] ?? ROOT)))
  if (problems.length) {
    console.error('Foreman cannot release while it needs the vendor link (ADR 0190):')
    for (const problem of problems) console.error(`  ✗ ${problem}`)
    console.error(
      [
        'Do these steps, then release again:',
        '  1. Release Dovetail (npm packages and gems): ~/dev/ship-dovetail.sh',
        '  2. Delete the vendor link: vendor-link.json, its scripts, its overrides and its CI step.',
        '  3. Change the Gemfiles to take the Dovetail gems from RubyGems.',
        '  4. Run pnpm install, and merge the change.',
      ].join('\n'),
    )
    process.exit(1)
  }
  console.log('release check: no published package needs the vendor link')
}
