# 0021: The skill format codecs

Status: accepted, 2026-12-04. Milestone M2. It adds to ADR 0007.

## Context

ADR 0007 asks for codecs that read and write `SKILL.md`, Cursor `.mdc`, `AGENTS.md`,
`CLAUDE.md`, Copilot instructions, MCP prompts and tools, JSON and YAML, and says that a field
that a format cannot hold is reported, not dropped in silence.

## Decision

- **One shape.** A codec has `format`, `encode(skill)` and `decode(value, options)`. `encode`
  gives `{ value, lost, path }`. `lost` lists the fields that the format cannot hold, in schema
  order. `path` is the usual path of the file. `decode` validates and throws
  `InvalidSkillError`. `options` give the `name`, the `description` or the `path` when the
  format does not hold them.
- **Subpaths.** Each format is a subpath of `@foreman-ts/skills`: `skill-md`, `cursor`,
  `agents-md`, `claude-md`, `copilot`, `mcp`, `json`, `yaml`.
- **Round trips.** Each codec has two round-trip tests: `decode(encode(skill))` gives the skill
  back (for a skill that the format can hold), and `encode(decode(text))` gives the text back
  (for text in the canonical layout).
- **The mappings.**
  - `SKILL.md`: all frontmatter fields and the body. `toFolder` and `fromFolder` also hold the
    files. A missing `name` comes from the folder name.
  - Cursor `.mdc`: `description`, `globs` (glob triggers, with commas) and `alwaysApply`
    (`pinned`). The name comes from the file name. Cursor writes frontmatter that is not
    always YAML (`globs: *.ts`), so the codec reads each `key: value` line itself, and reads a
    quoted value or a list with YAML.
  - `AGENTS.md` and `CLAUDE.md`: the file is the body. The default name is `agents` or
    `claude`. The default description is the first line of text. A file in a folder applies to
    that folder: `packages/web/AGENTS.md` gives the trigger `packages/web/**`, and a skill with
    only that trigger is written to that folder.
  - Copilot: `.github/copilot-instructions.md` is the body only.
    `.github/instructions/<name>.instructions.md` has `description` and `applyTo` (glob
    triggers, with commas).
  - MCP: a skill is a prompt (the body is one user text message) or a tool (the body is the
    text result of a call). The name and the description are MCP fields. The other fields go
    in `_meta` under the key `com.joegaudet.foreman/skill`, so nothing is lost. `decode`
    reads only text blocks.
  - JSON and YAML: the whole skill, in the canonical order. Nothing is lost.
- **Unknown fields on decode.** The Cursor and Copilot codecs ignore frontmatter keys that they
  do not know. The `SKILL.md`, JSON and YAML codecs refuse them, because the schema has
  `additionalProperties: false`.

## Consequences

A writer (the CLI, the registry) shows `lost` to the user before it writes a file in a format
that cannot hold the skill.
