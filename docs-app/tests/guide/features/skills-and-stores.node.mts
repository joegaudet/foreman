// The Node-only sample of features/skills-and-stores.md (ADR 0181): the folder store.
// ember-tsc checks its types; nothing runs it.
import { folderSkillStore } from '@foreman-ts/store-fs'

const folder = folderSkillStore({ dir: '.agents/skills' })
await folder.put({ name: 'pdf-forms', description: 'Fill PDF forms.', body: '...' })
