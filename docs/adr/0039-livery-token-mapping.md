# 0039: The token mapping of a livery onto Joinery

Status: accepted, 2026-12-04. Milestone M6.

## Context

A livery has ten colors for light and for dark, fonts, a radius and a density (ADR 0006).
Joinery uses the shadcn tokens, and its `.dark` class gives the dark theme. The speech
indicator (ADR 0005) reads its colors from the livery.

## Decision

- **Colors.** Each livery color sets one or more Joinery tokens (`TOKEN_MAP`):
  - `background`: `--background`, `--card`, `--popover`, `--sidebar`;
  - `foreground`: `--foreground`, `--card-foreground`, `--popover-foreground`,
    `--secondary-foreground`, `--sidebar-foreground`;
  - `primary`, `primaryForeground`: `--primary`, `--primary-foreground` and the sidebar ones;
  - `muted`: `--muted`, `--secondary`; `mutedForeground`: `--muted-foreground`;
  - `accent`, `accentForeground`: `--accent`, `--accent-foreground` and the sidebar ones;
  - `border`: `--border`, `--input`, `--sidebar-border`; `ring`: `--ring`, `--sidebar-ring`.

  A color that the livery does not give keeps the value of the Joinery theme.

- **Fonts.** `body`, `heading` and `mono` set `--font-sans`, `--font-heading` and
  `--font-mono`.
- **Radius.** `none`, `small`, `medium`, `large` and `full` set `--radius` to `0px`, `0.375rem`,
  `0.625rem` (the Joinery default), `1rem` and `9999px`. Joinery computes `--radius-sm` to
  `--radius-4xl` on `:root`, so the livery sets them again with the same factors.
- **Density.** Joinery has no density token. `compact`, `comfortable` and `spacious` set
  `--foreman-density` (`0.75`, `1`, `1.25`) and `--foreman-space` (`0.75rem`, `1rem`,
  `1.25rem`). Foreman components read them.
- **Light and dark.** `liveryCss(livery, selector)` writes two rules: the light values on the
  selector, and the dark values on `.dark <selector>` and `<selector>.dark`.
  `<Foreman::Livery>` puts the style sheet in a style element in its own element, with a
  selector on a unique `data-foreman-livery` id. It also sets the background color, the text
  color and the font of its element from the tokens.
- **The persona.** `<Foreman::Livery>` sets `--foreman-accent`, `--foreman-indicator-color`
  (the accent of the persona) and `--foreman-indicator-track` (`var(--muted)`) for the persona
  of `@agent`, or of the first persona of the livery. A persona with no accent gets
  `var(--primary)`, and one with no indicator gets `orb`.
- **Safety.** A livery can come from the registry or the skill store, so the check of a livery
  refuses a color, a font or an accent that contains `;`, `{`, `}`, `<`, `>`, `\` or `/*`.
  `liveryCss` checks the livery first, so no value can end its rule or the style element.

## Consequences

- A host with a strict Content Security Policy must allow inline style elements
  (`style-src 'unsafe-inline'` or a nonce). A later change can use constructed style sheets.
- `contrastIssues` checks the text pairs of a livery with hex colors (4.5:1). The example
  liveries and the default livery pass it, and their stories pass the axe audit in light and
  dark.
