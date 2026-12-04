# 0032: Markdown, gen-UI parts and form steps on Marquetry

Status: accepted, 2026-12-04. Milestone M4.

## Context

Decisions 2 and 5 say that Foreman renders text as Marquetry markdown and gen-UI parts with
the Marquetry renderer. `@ember-marquetry/markdown` parses streamed text into a tree with no
HTML, but its renderer is in `@ember-marquetry/chat`, which is not a dependency (ADR 0002: the
thread is our own). A human step of the kind `form` needs a form, and `ApprovalAttributes` has
only `prompt` and `options`.

## Decision

- **Markdown.** `Markdown` parses the text with `parseMarkdown` of `@ember-marquetry/markdown`
  and renders each block and inline node from data, with the Joinery tokens. A URL that the
  parser refuses stays text. Links open with `rel="noopener noreferrer nofollow"`. A heading is
  `role="heading"` with `aria-level`, so the heading levels of the page do not change.
- **Gen-UI parts.** A `ui` part goes through `toSpec` (a check of its shape) and renders with
  `<Render>` of `@ember-marquetry/ember`. The default catalog and registry are those of
  `@ember-marquetry/joinery`; `@catalog` and `@registry` of `Chat`, `Thread` and `Turn` change
  them, so a catalog that a host has works with no change.
- **Form steps.** For a `form` step, `options` are the names of the fields. `formSpec` makes a
  Marquetry spec with one Joinery `Input` for each field, bound to `/answers/<field>`. The
  answer is an object of the values.
- **Choice steps.** For a `choice` step, `options` are the choices, one button each.

## Consequences

The markdown renderer is a small copy of work that `@ember-marquetry/chat` does. When that
package can render a markdown tree alone, Foreman can use it (a Marquetry issue). The form step
does not use `@ember-formwright/ember` or `@ember-marquetry/formwright` directly, because they
are not dependencies of `@foreman-ts/ember`; a richer form (types, validation) needs a protocol
field for a form schema.
