// The check that ties the code samples of the guide to the guide tests (ADR 0181). Each `ts`,
// `gts` and `js` sample of a page must be in a guide test of the page: its lines, in the same
// order, with other lines between them. So a test can put the rest in a test function, with the
// setup that the sample does not show. An import line of a sample matches when the test imports
// each of its names from the same module, in any import line.

/** The languages of the samples that a guide test must hold. */
export const CHECKED_LANGUAGES = ['ts', 'gts', 'js'] as const

export interface Sample {
  language: string
  /** The trimmed lines of the sample that are not empty. */
  lines: string[]
}

/** The fenced code blocks of a markdown page. */
export function samplesOf(markdown: string): Sample[] {
  const fence = /^```(\w*)[^\n]*\n([\s\S]*?)^```/gm
  return [...markdown.matchAll(fence)].map(match => ({
    language: match[1] ?? '',
    lines: linesOf(match[2] ?? ''),
  }))
}

/** The trimmed lines of a text that are not empty. */
export function linesOf(text: string): string[] {
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(line => line !== '')
}

/** The module and the names of a one-line import, or null for a line that is not one. */
export function importOf(line: string): { module: string; names: string[] } | null {
  const match = /^import\s+(?:type\s+)?(.*?)\s*(?:from\s+)?'([^']+)'$/.exec(line)
  if (match === null) return null
  const names = (match[1] ?? '')
    .replace(/[{}]/g, ',')
    .split(',')
    .map(name => name.replace(/^type\s+/, '').trim())
    .filter(name => name !== '')
  return { module: match[2] ?? '', names }
}

/** The names that `source` imports from each module. */
function importsOf(source: string[]): Map<string, Set<string>> {
  const imports = new Map<string, Set<string>>()
  for (const line of source) {
    const found = importOf(line)
    if (found === null) continue
    const names = imports.get(found.module) ?? new Set<string>()
    for (const name of found.names) names.add(name)
    imports.set(found.module, names)
  }
  return imports
}

/**
 * True when `source` holds `sample`: each import of the sample, and each other line in the same
 * order.
 */
export function holds(source: string[], sample: string[]): boolean {
  const imports = importsOf(source)
  const lines: string[] = []
  for (const line of sample) {
    const found = importOf(line)
    if (found === null) {
      lines.push(line)
      continue
    }
    const names = imports.get(found.module)
    if (names === undefined || !found.names.every(name => names.has(name))) return false
  }
  let at = 0
  for (const line of source) {
    if (at < lines.length && line === lines[at]) at += 1
  }
  return at === lines.length
}

/**
 * The guide tests of a page: the files under `tests/guide/` whose path starts with the path of
 * the page. `features/memory.md` has `features/memory-test.ts`, `features/memory.node.mts`, and
 * so on.
 */
export function testsOf(page: string, files: Record<string, string>): string[] {
  const stem = page.replace(/\.md$/, '')
  return Object.keys(files).filter(file => {
    const rest = file.startsWith(stem) ? file.slice(stem.length) : null
    return rest !== null && /^[-.]/.test(rest)
  })
}

/** The checked samples of a page that no guide test of the page holds. */
export function untested(page: string, markdown: string, files: Record<string, string>): Sample[] {
  const sources = testsOf(page, files).map(file => linesOf(files[file] ?? ''))
  return samplesOf(markdown)
    .filter(sample => (CHECKED_LANGUAGES as readonly string[]).includes(sample.language))
    .filter(sample => !sources.some(source => holds(source, sample.lines)))
}
