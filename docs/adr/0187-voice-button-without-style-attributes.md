# 0187: VoiceButton binds no style attribute

Status: accepted, 2026-12-04. Wave 7d, `ember2`. It completes ADR 0146.

## Decision

The layout of `<VoiceButton>` and the color of its error come from the classes
`foreman-voice-button` and `foreman-voice-error` in `chat.css`, not from `style` attributes. A
strict Content Security Policy refuses a `style` attribute (`style-src-attr`).
`VoiceButtonHarness.styleAttributes()` reads them, and a test checks that there are none.
