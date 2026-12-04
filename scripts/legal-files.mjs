// The legal files of each published package: the LICENSE of the root. The root file is the only
// copy in git. Each public package lists it in `files`, and scripts/publish.mjs copies it in for
// the pack (`withLegalFiles`). The packages have no `prepack` for this, so the copy is in the
// publish script. scripts/legal-files.test.mjs checks each public package.
import { copyFileSync, existsSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/** The files that each published package gets from the root. */
export const LEGAL_FILES = ['LICENSE']

/**
 * Copies the legal files of the root into `packageDir`, runs `fn`, then removes the copies. A
 * file that the package has of its own stays as it is.
 */
export async function withLegalFiles(packageDir, fn, root = ROOT) {
  const copied = LEGAL_FILES.filter(file => !existsSync(join(packageDir, file)))
  for (const file of copied) copyFileSync(join(root, file), join(packageDir, file))
  try {
    return await fn()
  } finally {
    for (const file of copied) rmSync(join(packageDir, file), { force: true })
  }
}
