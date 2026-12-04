// A small glob matcher with no Node API, so that activation runs in the browser too
// (ADR 0022). It knows `**`, `*`, `?`, `{a,b}` and `[abc]` / `[!abc]`. A glob with no `/`
// matches the last part of the path, in any folder.

function escape(char: string): string {
  return /[.*+?^${}()|[\]\\/]/.test(char) ? `\\${char}` : char
}

function translate(glob: string): string {
  let out = ''
  let i = 0
  while (i < glob.length) {
    const char = glob.charAt(i)
    if (char === '*') {
      if (glob.charAt(i + 1) === '*') {
        const atStart = i === 0 || glob.charAt(i - 1) === '/'
        if (atStart && glob.charAt(i + 2) === '/') {
          out += '(?:.*/)?'
          i += 3
          continue
        }
        out += '.*'
        i += 2
        continue
      }
      out += '[^/]*'
    } else if (char === '?') {
      out += '[^/]'
    } else if (char === '[') {
      const end = glob.indexOf(']', i + 2)
      if (end === -1) {
        out += '\\['
      } else {
        let set = glob.slice(i + 1, end)
        if (set.startsWith('!')) set = `^${set.slice(1)}`
        out += `[${set.replaceAll('\\', '\\\\')}]`
        i = end
      }
    } else if (char === '{') {
      const end = glob.indexOf('}', i)
      if (end === -1) {
        out += '\\{'
      } else {
        const options = glob.slice(i + 1, end).split(',')
        out += `(?:${options.map(translate).join('|')})`
        i = end
      }
    } else {
      out += escape(char)
    }
    i += 1
  }
  return out
}

function clean(path: string): string {
  return path.replaceAll('\\', '/').replace(/^\.\//, '')
}

const cache = new Map<string, RegExp>()

/** Converts a glob to a regular expression that matches a whole relative path. */
export function globToRegExp(glob: string): RegExp {
  const cached = cache.get(glob)
  if (cached) return cached
  const pattern = clean(glob)
  const source = pattern.includes('/') ? translate(pattern) : `(?:.*/)?${translate(pattern)}`
  const regexp = new RegExp(`^${source}$`)
  cache.set(glob, regexp)
  return regexp
}

/** True when the relative path matches the glob. */
export function matchGlob(glob: string, path: string): boolean {
  return globToRegExp(glob).test(clean(path))
}
