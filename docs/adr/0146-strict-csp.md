# 0146: Foreman under a strict Content Security Policy

Status: accepted, 2026-12-04. Wave 7b, `ember`. It changes ADRs 0038 and 0039.

## Context

`<Livery>` and `<Launcher>` wrote `<style>` elements, and `<Turn>` bound `style` with
`htmlSafe`. A strict CSP refuses an inline style element with no nonce, and a `style`
attribute (`style-src-attr`). A nonce does not permit a `style` attribute.

## Decision

- `<Livery>` and `<Launcher>` take `@nonce`. The `styleSheet` modifier makes the style
  element, sets the `nonce` attribute first, then the CSS text, and puts it at the start of the
  element of the component. Glimmer sets `nonce={{…}}` in a template as a property, which a
  harness cannot read, so the modifier sets the attribute.
- `<Turn>` sets `--foreman-accent` with `element.style.setProperty` in a modifier. A CSP does
  not refuse a CSSOM write.
- `LiveryHarness.styleNonce()` and `LauncherHarness.styleNonce()` read the nonce.
- The voice agent does the same for `<SpeechIndicator>`.

## Consequences

With no `@nonce`, the host must still allow inline style elements. No test runs a page with a
real CSP. The Turn change has no test that fails without it, because the DOM shows the same
`style` attribute after a CSSOM write.
