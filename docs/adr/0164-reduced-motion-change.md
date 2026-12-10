# 0164: A change of prefers-reduced-motion while the indicator shows

Status: accepted, 2026-12-04. Wave 7b, `voice`. It changes ADR 0037 ("Reduced motion").

## Decision

- With no `@reducedMotion`, `<SpeechIndicator>` reads the media query
  `(prefers-reduced-motion: reduce)` once, and listens to its `change` event. A tracked field
  keeps the value, and a destructor removes the listener.
- The draw modifier takes the motion as an argument, so a change stops the frames and shows
  the fixed level of the state, or starts the frames again.
- `@matchMedia` replaces `window.matchMedia`. `FakeMediaQuery` in test-support is a media
  query that the test changes with `set`.
- `@reducedMotion={{true}}` or `{{false}}` still fixes the motion.

## Consequences

The tracked field holds a setting of the user, not a status of the component, so it does not
go through a Switchyard machine.
