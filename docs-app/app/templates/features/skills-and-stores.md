# Skills and stores

A skill is a folder in the Agent Skills format: a `SKILL.md` file with frontmatter, and other
files. Foreman adds optional fields: `tools`, `rules`, `livery`, `model`, `triggers` and
`pinned`. `@foreman-ts/skills` has the model, activation and the format codecs. It runs on a
server and in a browser.

```ts
import { parseSkill, validateSkill } from '@foreman-ts/skills'

const skill = parseSkill({ name: 'pdf-forms', description: 'Fill PDF forms.', body: '...' })
const result = validateSkill({ name: 'Bad Name' })
```

`result` is `{ ok: false, issues: [{ path: '/name', ... }] }`.

## Activation

```ts
import { activateSkills, activeSkillsText, loadSkillRunner, skillIndex } from '@foreman-ts/skills'

const activations = activateSkills(
  skills,
  { files: ['a.pdf'], route: 'admin.users', message, agent },
  { toggles: { billing: false }, pinned: ['house-style'] },
)
const index = skillIndex(activations)
const text = activeSkillsText(activations)
const tool = loadSkillRunner(() => activations)
```

Each skill gets a state: `pinned`, `triggered`, `available` or `off`. A pin of an admin wins
over a toggle of the user, and a toggle wins over a trigger. A trigger matches a glob of a file,
a route and its child routes, a keyword (a whole word), or an agent id.

| Value   | What it has                                                           |
| ------- | --------------------------------------------------------------------- |
| `index` | The name and the description of each skill that is on, for the prompt |
| `text`  | The full text of the pinned and the triggered skills                  |
| `tool`  | The `load_skill` tool with its `run`, for the tools of an agent       |

The model calls `load_skill` with a `name`, and an optional `file` of the skill folder. A
skill that is off or unknown gives an error result. A function as the argument reads the
activations at each call, so a toggle between turns applies. The Node server gives
`load_skill` to each `LoopAgent` that has a skill index.

In the chat, `<SkillsPanel>` shows the skills, the pins and the triggers. A toggle applies only
to its session: see [chat and turns](chat-and-turns.md).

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

const encoded = cursorRule.encode(skill)
const back = cursorRule.decode(encoded.value, { path: encoded.path })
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
import { indexedDbSkillStore } from '@foreman-ts/store-browser'

const browser = await indexedDbSkillStore({ database: 'foreman-skills' })
await browser.put({ name: 'pdf-forms', description: 'Fill PDF forms.', body: '...' })
const versions = await browser.versions('pdf-forms')
```

On Node, a folder store has the same API:

```ts
import { folderSkillStore } from '@foreman-ts/store-fs'

const folder = folderSkillStore({ dir: '.agents/skills' })
await folder.put({ name: 'pdf-forms', description: 'Fill PDF forms.', body: '...' })
```

A package gives skills to `npmSkillStore` with `"foreman": { "skills": "skills" }` in its
`package.json`. The folder, git and npm stores are for Node only.

Each store runs the contract suite of `@foreman-ts/skills/contract`. Run it on your own store:

```ts
import { skillStoreContract } from '@foreman-ts/skills/contract'

for (const c of skillStoreContract({ writable: true, versions: true, create })) it(c.name, c.run)
```
