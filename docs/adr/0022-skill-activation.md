# 0022: Skill activation

Status: accepted, 2026-12-04. Milestone M2. It adds to ADR 0007 and ADR 0009.

## Context

ADR 0007 asks for progressive disclosure through a `load_skill` tool, user toggles, triggers
(glob, route, keyword, agent) and admin pinning. ADR 0009 asks for a stable prompt prefix
(system, rules, skill index, tools) for the prompt cache.

## Decision

- **Four states.** `activateSkills(skills, context, settings)` gives each skill, in name order,
  one state: `pinned`, `triggered`, `available` or `off`. A pin (the `pinned` field, or the
  admin list `settings.pinned`) wins over a toggle. A toggle (`settings.toggles`) wins over a
  trigger. A skill is on when the user did not toggle it, unless `settings.defaultOn` is
  false.
- **The prompt.** `skillIndex` lists the name and the description of each skill that is not
  off. A trigger does not change the index, so the cached prefix stays the same.
  `activeSkillsText` gives the full text of the pinned and the triggered skills, in
  `<skill name="...">` blocks, for the part of the prompt after the cached prefix.
- **The tool.** `loadSkillTool()` gives the `load_skill` tool (`ProviderTool`). Its arguments
  are `name` and an optional `file` (a file of the skill folder). The schema has no `enum` of
  names, so the tool definition does not change when a toggle changes. `loadSkill` refuses a
  skill that is off.
- **Triggers.**
  - `glob`: matches a relative path of `context.files`. The matcher is in the package (no Node
    API): `**`, `*`, `?`, `{a,b}` and `[abc]`. A glob with no `/` matches the file name in any
    folder (as in `.gitignore`).
  - `route`: matches the route and its child routes: `admin` matches `admin.users`, `/admin`
    matches `/admin/users`.
  - `keyword`: matches a whole word or phrase of `context.message`, in any case.
  - `agent`: matches `context.agent`.

## Consequences

The user toggles and the admin pins are data of the caller (the registry, the server or a
Switchyard machine in the UI). This package only computes the states.
