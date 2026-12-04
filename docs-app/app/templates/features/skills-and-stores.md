# Skills and stores

A skill is a folder in the Agent Skills format: a `SKILL.md` file with frontmatter, and other
files. Foreman adds optional fields: `tools`, `rules`, `livery`, `model`, `triggers` and
`pinned`. `@foreman-ts/skills` has the model, activation and the format codecs. It runs on a
server and in a browser.

```ts
import { parseSkill, validateSkill } from '@foreman-ts/skills'

const skill = parseSkill({ name: 'pdf-forms', description: 'Fill PDF forms.', body: '...' })
validateSkill({ name: 'Bad Name' }) // { ok: false, issues: [{ path: '/name', ... }] }
```

## Activation

```ts
import {
  activateSkills,
  activeSkillsText,
  loadSkill,
  loadSkillTool,
  skillIndex,
} from '@foreman-ts/skills'

const activations = activateSkills(
  skills,
  { files: ['a.pdf'], route: 'admin.users', message, agent },
  { toggles: { billing: false }, pinned: ['house-style'] },
)
skillIndex(activations) // names and descriptions, for the prompt
activeSkillsText(activations) // the full text of the pinned and the triggered skills
loadSkillTool() // the definition of the load_skill tool
loadSkill(activations, { name: 'billing' }) // the result of a load_skill call
```

Each skill gets a state: `pinned`, `triggered`, `available` or `off`. A pin of an admin wins
over a toggle of the user, and a toggle wins over a trigger. A trigger matches a glob of a file,
a route and its child routes, a keyword (a whole word), or an agent id.

In the chat, `<SkillsPanel>` shows the skills, the pins and the triggers, and toggles a skill.
The server has no route for a skill toggle of one session yet.

## The formats

Each codec has `encode(skill)` and `decode(value, options)`. `encode` gives
`{ value, lost, path }`. `lost` lists the fields that the format cannot hold.

| Subpath                        | Codecs                                           | Format                                                 |
| ------------------------------ | ------------------------------------------------ | ------------------------------------------------------ |
| `@foreman-ts/skills/skill-md`  | `skillMd`, `toFolder`, `fromFolder`              | `SKILL.md` and its folder                              |
| `@foreman-ts/skills/cursor`    | `cursorRule`                                     | Cursor rules, `.cursor/rules/*.mdc`                    |
| `@foreman-ts/skills/agents-md` | `agentsMd`                                       | `AGENTS.md`                                            |
| `@foreman-ts/skills/claude-md` | `claudeMd`                                       | `CLAUDE.md`                                            |
| `@foreman-ts/skills/copilot`   | `copilotInstructions`, `copilotPathInstructions` | `.github/copilot-instructions.md`, `*.instructions.md` |
| `@foreman-ts/skills/mcp`       | `mcpPrompt`, `mcpTool`                           | MCP prompts and tools                                  |
| `@foreman-ts/skills/json`      | `json`                                           | JSON                                                   |
| `@foreman-ts/skills/yaml`      | `yaml`                                           | YAML                                                   |

```ts
import { cursorRule } from '@foreman-ts/skills/cursor'

const { value, lost, path } = cursorRule.encode(skill)
const back = cursorRule.decode(value, { path })
```

## The stores

`SkillStore` has `list`, `get`, `put`, `delete`, and `versions` when the store keeps versions.

| Package                     | Store                                      | Versions          |
| --------------------------- | ------------------------------------------ | ----------------- |
| `@foreman-ts/store-fs`      | `folderSkillStore`, `gitSkillStore`        | Git: one a commit |
| `@foreman-ts/store-sql`     | `sqlSkillStore` (SQLite, PGlite, `pg`)     | Yes               |
| `@foreman-ts/store-http`    | `httpSkillStore`, `npmSkillStore` (`/npm`) | No                |
| `@foreman-ts/store-browser` | `indexedDbSkillStore`, `memorySkillStore`  | Yes               |

```ts
import { folderSkillStore } from '@foreman-ts/store-fs'
import { indexedDbSkillStore } from '@foreman-ts/store-browser'

const folder = folderSkillStore({ dir: '.agents/skills' })
await folder.put({ name: 'pdf-forms', description: 'Fill PDF forms.', body: '...' })

const browser = await indexedDbSkillStore({ database: 'foreman-skills' })
await browser.versions('pdf-forms') // [{ version: 1, updatedAt }]
```

A package gives skills to `npmSkillStore` with `"foreman": { "skills": "skills" }` in its
`package.json`. The folder, git and npm stores are for Node only.

Each store runs the contract suite of `@foreman-ts/skills/contract`. Run it on your own store:

```ts
import { skillStoreContract } from '@foreman-ts/skills/contract'

for (const c of skillStoreContract({ writable: true, versions: true, create })) it(c.name, c.run)
```
