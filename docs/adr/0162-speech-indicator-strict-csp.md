# 0162: The SpeechIndicator under a strict Content Security Policy

Status: accepted, 2026-12-04. Wave 7b, `voice`. It follows ADR 0146 and changes ADR 0037.

## Decision

- `<SpeechIndicator>` binds no `style` attribute and uses no `htmlSafe`. All of its CSS is in
  one style element that the `styleSheet` modifier of ADR 0146 makes, with `@nonce`.
- Rules on the data attributes (`data-state`, `data-preset`, `data-motion`) give the color of
  the state, the width of the waveform and the transitions. Classes
  (`foreman-speech-indicator-*`) mark the parts of the presets. The names of the custom
  properties do not change.
- The level, the bands and the wave change on each frame through the CSSOM
  (`style.setProperty`) and the `points` attribute, as before. A CSP does not refuse them.
- `SpeechIndicatorHarness.styleNonce()` reads the nonce.
- The style element is in the element of the indicator, so the text of that element now has
  the CSS. The livery story reads the text of the host component instead.

## Consequences

Each indicator has its own style element. Two parts are still not clean under a strict CSP,
and they are outside this ADR: `SwitchyardAnnouncer` of `@switchyard-ts/ember` binds `style`
for its hidden live region, and `<VoiceButton>` has two literal `style` attributes. No test
runs a page with a real CSP.
