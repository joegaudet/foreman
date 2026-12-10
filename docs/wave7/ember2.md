# Wave 7d: ember2

- [ADR 0183](../adr/0183-local-connection-runs-the-full-chat.md): `LocalConnection` does
  multi-agent turns, the mode, edit, regenerate, all message parts, form steps and approval
  answers other than `approve`.
- [ADR 0184](../adr/0184-demo-scenes-on-local-connection.md): the demo scenes run on
  `LocalConnection`; `RecordedConnection` stays for the gen-UI scene only.
- [ADR 0185](../adr/0185-thinking-and-tool-result-parts.md): `<Turn>` shows `thinking` parts
  (collapsed) and `tool-result` parts of calls that the turn does not have.
- [ADR 0186](../adr/0186-outbox-keeps-attachments.md): the offline outbox keeps the
  attachments of a queued message.
- [ADR 0187](../adr/0187-voice-button-without-style-attributes.md): `<VoiceButton>` binds no
  `style` attribute.
- [ADR 0188](../adr/0188-chat-block-yields-errors.md): the block of `<Chat>` yields
  `commandError` and `streamError`.

## Not done

- `LocalConnection` does not upload files, turn skills on or off, or run tools of the client.
- The gen-UI scene of the demo stays on `RecordedConnection` (ADR 0184).
