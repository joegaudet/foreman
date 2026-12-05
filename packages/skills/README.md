# @foreman-ts/skills

The skill model of Foreman (ADR 0007): the model and its JSON Schema, activation, the format
codecs and the `SkillStore` interface. It has no DOM API and no Node API, so it runs on a
server and in a browser.

## The model

A skill is the Agent Skills folder format: a `SKILL.md` file with frontmatter, and the other
files of the folder. Foreman adds optional fields: `tools`, `rules`, `livery`, `model`,
`triggers` and `pinned`. `skillSchema` is the JSON Schema of `@foreman-ts/protocol`.

```ts
import { parseSkill, validateSkill } from '@foreman-ts/skills'

const skill = parseSkill({ name: 'pdf-forms', description: 'Fill PDF forms.', body: '...' })
validateSkill({ name: 'Bad Name' }) // { ok: false, issues: [{ path: '/name', ... }, ...] }
```

`files` holds the other files of the folder as text, by relative path. A path cannot leave
the folder and cannot be `SKILL.md`.

## Activation

```ts
import {
  activateSkills,
  activeSkillsText,
  loadSkill,
  loadSkillRunner,
  loadSkillTool,
  skillIndex,
} from '@foreman-ts/skills'

const activations = activateSkills(
  skills,
  { files: ['a.pdf'], route: 'admin.users', message, agent },
  {
    toggles: { billing: false }, // the user
    pinned: ['house-style'], // the admin
  },
)
skillIndex(activations) // names and descriptions, for the prompt
activeSkillsText(activations) // the full text of the pinned and the triggered skills
loadSkillTool() // the definition of the load_skill tool
loadSkill(activations, { name: 'billing' }) // the result of a load_skill call
loadSkillRunner(() => activations) // the load_skill tool with its run, for the tools of an agent
```

Each skill gets a state: `pinned`, `triggered`, `available` or `off`. A pin wins over a
toggle, and a toggle wins over a trigger. A trigger matches a glob of a file, a route (and
its child routes), a keyword (a whole word, in any case) or an agent id.

## The codecs

Each format is a subpath. Each codec has `encode(skill)` and `decode(value, options)`.
`encode` gives `{ value, lost, path }`: `lost` lists the fields that the format cannot hold.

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

const { value, lost, path } = cursorRule.encode(skill) // lost: ['tools', 'model', ...]
const back = cursorRule.decode(value, { path })
```

## Stores

`SkillStore` has `list`, `get`, `put`, `delete`, and `versions` when the store keeps
versions. The store packages are `@foreman-ts/store-fs`, `@foreman-ts/store-sql`,
`@foreman-ts/store-http` and `@foreman-ts/store-browser`.

Each store runs the contract suite of `@foreman-ts/skills/contract`. The suite does not
depend on a test runner:

```ts
import { skillStoreContract } from '@foreman-ts/skills/contract'

for (const c of skillStoreContract({ writable: true, versions: true, create })) it(c.name, c.run)
```
