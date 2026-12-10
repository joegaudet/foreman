# Generative UI

The thread renders the parts of each message:

| Part          | What the thread shows                                                              |
| ------------- | ---------------------------------------------------------------------------------- |
| `text`        | Markdown, with a small Joinery renderer of the Marquetry markdown tree (ADR 0032). |
| `ui`          | A Marquetry spec, with the Marquetry `Render` component and a catalog.             |
| `file`        | An attachment, as a link.                                                          |
| `tool-call`   | Nothing. The turn shows each tool call of the turn with `<ToolCall>`.              |
| `thinking`    | The text, collapsed. The `Thinking` toggle opens it (ADR 0185).                    |
| `tool-result` | The result or the error, when the turn has no tool call with that id (ADR 0185).   |

## A ui part

A `ui` part holds a spec of Ember Marquetry: `root`, `elements` and `state`.

```json
{
  "type": "ui",
  "spec": {
    "root": "done",
    "elements": {
      "done": { "type": "Badge", "props": { "text": "Plan ready", "variant": "secondary" } }
    }
  }
}
```

This part comes from the story `Ember/Chat/Conversation`.

`toSpec` of `@foreman-ts/ember` checks the shape. The Marquetry renderer and its catalog check
each element and each prop again when they render. An element type that the catalog does not
have does not render.

## The catalog

The default catalog and registry are the Joinery ones of `@ember-marquetry/joinery`. To use
your own, give `@catalog` and `@registry` to `<Chat>` or `<Thread>`.

## Where ui parts come from

A message resource holds the parts. The loop of `@foreman-ts/core` writes no ui part. **No
built-in path lets a model write a ui part yet.** A host can write a message with a ui part,
for example from a tool of the server. Report a gap of Marquetry as an issue of Marquetry.
