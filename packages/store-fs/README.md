# @foreman-ts/store-fs

Foreman skill stores on a folder and on a git repository (ADR 0007, ADR 0024). Node only.
Both pass the store contract suite of `@foreman-ts/skills/contract`.

```ts
import { folderSkillStore, gitSkillStore } from '@foreman-ts/store-fs'

const folder = folderSkillStore({ dir: '.agents/skills' })
await folder.put({ name: 'pdf-forms', description: 'Fill PDF forms.', body: '...' })
// writes .agents/skills/pdf-forms/SKILL.md

const git = await gitSkillStore({ dir: '.', folder: 'skills', author: { name, email } })
await git.put(skill) // one commit: "Add skill pdf-forms"
await git.versions('pdf-forms') // [{ version: 1, commit, updatedAt }]
await git.get('pdf-forms', { version: 1 })
```

- **The folder store.** Each skill is a folder `<dir>/<name>/` with `SKILL.md` and its other
  files, in the Agent Skills format. The name in `SKILL.md` must be the name of the folder. A
  `put` writes a new folder and then replaces the old one, so files that the skill does not
  have go. The store does not follow symbolic links. It has no versions: each skill has
  version 1.
- **The git store.** The same files, in a git repository. Each `put` or `delete` that changes
  a skill makes one commit with only the folder of that skill. The versions of a skill are the
  commits that changed its folder, oldest first; a commit that deletes the skill is not a
  version. It runs the `git` CLI, one command at a time. With `init: true`, it runs
  `git init` when the folder is not in a repository.
- `readSkillFolder` and `writeSkillFolder` read and write one skill folder.

The files of a skill are text (UTF-8). The tests use temporary folders and local
repositories. They need no network.
