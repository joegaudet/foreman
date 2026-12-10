import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Makes an empty temporary folder. */
export async function tempDir(prefix: string): Promise<string> {
  return mkdtemp(join(tmpdir(), `foreman-${prefix}-`))
}

export async function removeDir(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true })
}

/** Makes a local git repository with a test identity and no signing. */
export async function tempRepo(): Promise<string> {
  const dir = await tempDir('git')
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir })
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Foreman Test')
  git('config', 'user.email', 'test@example.com')
  git('config', 'commit.gpgsign', 'false')
  return dir
}

export function gitLog(dir: string): string[] {
  return execFileSync('git', ['log', '--format=%s'], { cwd: dir, encoding: 'utf8' })
    .split('\n')
    .filter(line => line !== '')
}
