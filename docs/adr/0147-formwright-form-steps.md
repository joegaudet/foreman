# 0147: Form steps are Formwright forms

Status: accepted, 2026-12-04. Wave 7b, `ember`. It changes ADR 0032.

## Decision

- `formSpec(fields)` gives a Marquetry `Form` (`@ember-marquetry/formwright`) with a required
  `Field` for each name. The model is `/answers`, and the path of each field is its place
  (`f0`, `f1`…), because a name can have a dot. `formAnswers` maps the paths back to the names.
- A valid submit writes the model to the state, then starts the action `answer` with the
  answers. A submit with an empty field shows the Formwright errors and sends nothing.
- `<Approval>` merges the Joinery and Formwright catalogs and registries, with a small catalog
  that declares `answer`. It calls `setupMarquetryForms()` when its module loads. In
  Formwright 1.3, `registerControl` and `registerLayout` only set a map entry, so a second
  call (for example `setupJoineryForms()` of the host) does not fail. The call replaces a host
  control or layout that has the same name as a Joinery one.
- `ApprovalHarness.fill` finds a field by the accessible name of its text box, because the
  label also shows a `*` for a required field. `ApprovalHarness.formErrors()` reads the errors.

## Consequences

Each field of a form step is required, because the protocol gives only the names of the
fields (`options`).
