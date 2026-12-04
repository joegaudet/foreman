// The version of the package, for `--version`, the workbench plugin and the Dovetail hello.
// `../package.json` is the same file from `src` (the tests) and from `dist` (the build).
import { readFileSync } from 'node:fs'
import { isObject } from './api'

const pkg: unknown = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

export const VERSION: string =
  isObject(pkg) && typeof pkg['version'] === 'string' ? pkg['version'] : '0.0.0'
