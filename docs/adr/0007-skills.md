# 0007: Skills, stores and formats

Status: accepted, 2026-12-03. Decisions 14 to 17.

## Decision

- The Agent Skills format (a folder with `SKILL.md`, frontmatter and files) is native. Foreman
  adds optional frontmatter fields: `tools`, `rules`, `livery`, `model`, `triggers`, `pinned`.
- Stores: folder and git; Postgres and SQLite with versions; a JSON:API registry and npm
  packages; IndexedDB and memory. Every store passes one store contract suite.
- Codecs read and write `SKILL.md`, Cursor `.mdc`, `AGENTS.md`, `CLAUDE.md`, Copilot
  instructions, MCP prompts and tools, JSON and YAML. Each codec has round-trip tests. A field
  that a format cannot hold is reported, not dropped in silence.
- Activation: the prompt holds only names and descriptions; the agent calls `load_skill`. Users
  toggle skills. Triggers match a glob, a route, a keyword or an agent. Admins pin skills.
