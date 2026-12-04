# 0056: The config file of `foreman apply`

Status: accepted, 2026-12-04. Milestone M9. Decision 21.

## Context

Decision 21 says that `foreman apply -f foreman.config.(ts|json|yaml)` registers many
resources from one file. The plan does not give the format of the file, how apply finds a
resource that is already there, or how it loads a `.ts` file.

## Decision

- **The format.** The file has one list for each kind: `providers`, `tools`, `rules`,
  `liveries`, `skills`, `mcpServers`, `hooks`, `agents`. Each item is an entry (ADR 0055): the
  attributes, each relationship as a name or an id, and an optional `file` (a `SKILL.md`, a
  livery file, or JSON or YAML) that gives the other fields. A path is relative to the config
  file. An unknown key or field is an error. `defineConfig` and the `ForemanConfig` type help
  an editor check a `.ts` file.
- **The order.** Apply does the kinds in this order: providers, tools, rules, liveries,
  skills, MCP servers, hooks, agents. So an agent can name a provider, skills and tools, and a
  skill can name a livery, of the same file.
- **Idempotent.** A resource is the same resource when it has the same kind and name. Apply
  creates a resource that is not there. It updates (PATCH) a resource when one value of the
  entry is different: an attribute (deep equality), or the ids of a relationship. It does not
  touch a resource that is the same. So a second run of the same file changes nothing, and a
  skill keeps its version. Two entries with the same name in one kind are an error. Apply does
  not remove a resource that the file does not name (no prune).
- **Loading.** `.json`, `.yaml` and `.yml` are data. `.ts`, `.mts`, `.js` and `.mjs` are
  modules: the CLI imports the file, and takes the default export (an object, or a function
  that gives one, which can be async). Node 24 strips the types of a `.ts` file by itself, so
  the CLI has no TypeScript loader. A `.ts` config must use only erasable syntax, and an import
  of `@foreman-ts/cli` in it must be `import type`. A test runs Node in a child process to load
  a `.ts` config with its own type stripping. A failed load of a `.ts` file says that it needs
  Node 22.18 or later.
- **Output.** One line for each entry (`created tool read_file`), then the counts
  (`1 created, 0 updated, 7 unchanged.`).

## Consequences

`foreman dev -f` and `foreman bridge --register` use the same apply. A prune option and a dry
run can come later. A dry run cannot find a relationship to a resource that the same run makes.
