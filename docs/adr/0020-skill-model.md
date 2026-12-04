# 0020: The skill model in TypeScript

Status: accepted, 2026-12-04. Milestone M2. It adds to ADR 0007 and ADR 0013.

## Context

ADR 0007 makes the Agent Skills folder the native format. ADR 0013 puts the skill JSON Schema
in `@foreman-ts/protocol`. `@foreman-ts/skills` needs one TypeScript shape for a skill that
each codec and each store uses.

## Decision

- **One flat shape.** `Skill` is the frontmatter fields (`SkillMeta`), `body` (the Markdown
  after the frontmatter) and `files` (the other files of the folder). A type check makes
  `SkillMeta` and the schema have the same fields.
- **Files are text.** `files` maps a relative POSIX path to the text of the file. A path
  cannot be empty, cannot start with `/`, cannot have `\`, `.` or `..` parts, and cannot be
  `SKILL.md`. So a store on a folder cannot write outside the folder. Binary files are not in
  M2.
- **Validation.** `validateSkill` checks the frontmatter with Ajv (`ajv/dist/2020.js`, strict
  mode, all errors) against `skillSchema`. It gives each problem with a JSON pointer.
  `parseSkill` throws `InvalidSkillError` with the list.
- **The canonical order.** `canonicalSkill` puts the fields in schema order, then `body`, then
  `files` (by path), and removes undefined fields and an empty `files`. Each codec writes this
  order, so a text round trip gives the same text.
- **YAML, not gray-matter.** The frontmatter is split with one regular expression and read
  with `yaml` (YAML 1.2). `gray-matter` uses js-yaml 3 (YAML 1.1 reads `yes` as true), needs
  the Node `Buffer`, and keeps a cache of results. The skills package must run in a browser.
  `gray-matter` stays in the root dependencies; no package uses it now.

## Consequences

A skill with a binary file needs a change to `files`. A new frontmatter field starts in
`skillSchema`, and the type check then shows that `SkillMeta` must change.
