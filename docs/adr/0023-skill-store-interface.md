# 0023: The SkillStore interface and the store contract

Status: accepted, 2026-12-04. Milestone M2. It adds to ADR 0007.

## Context

ADR 0007 asks for many skill stores and one store contract suite that each store passes. The
registry (M3) and the CLI (M9) use the stores through one interface.

## Decision

- **The interface.** `SkillStore` is in `@foreman-ts/skills`:
  - `capabilities`: `writable`, and `fields` when the store keeps only some skill fields.
  - `list()`: the current skills in name order (`name`, `description`, `version`,
    `updatedAt`).
  - `get(name, { version? })`: a `StoredSkill` (`skill`, `version`, `updatedAt`) or
    undefined. A name that is not a valid skill name gives undefined.
  - `put(skill)`: validates, then adds or replaces. It gives the stored skill, and `lost` when
    the store drops fields.
  - `delete(name)`: true when the store had the skill.
  - `versions(name)`: only on a store that keeps versions. The versions, oldest first.
- **Versions are whole numbers.** The first `put` gives version 1, and each change adds 1. A
  `put` with the same content makes no new version. A delete keeps the history, so a later
  `put` continues the numbers. The git store counts commits, so its numbers are the same kind.
  A store with no versions gives version 1 (the folder and npm stores) or the version of the
  server (the HTTP store). This agrees with `version` of the skill resource (an integer, 1 or
  more).
- **Errors.** `InvalidSkillError` for a skill that is not valid, `ReadOnlyStoreError` for a
  write to a read-only store, `SkillStoreError` for a failure of the backend.
- **The contract suite.** `@foreman-ts/skills/contract` gives `skillStoreContract({ writable,
versions, create, dispose })`, a list of `{ name, run }` cases. It does not depend on a test
  runner. `create(seed)` makes a store that holds the seed skills. The write cases run only on
  a writable store, the version cases only on a writable store with versions, and a read-only
  store gets a case that checks that `put` and `delete` throw. When the store has `fields`, a
  case compares only those fields. The suite is a public subpath, so a store outside the repo
  can run it too.

## Consequences

A new store is done when it passes the contract suite. A change to the interface starts in
`@foreman-ts/skills` and the suite shows each store that must change.
