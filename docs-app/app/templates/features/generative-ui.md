# Generative UI

The thread renders the parts of each message:

- `text`: markdown, rendered by a small Joinery renderer of the Marquetry markdown tree
  (ADR 0032).
- `ui`: a Marquetry spec, rendered with the Marquetry `Render` component and a catalog.
- `file`: an attachment, as a link.
- `tool-call`: a reference to a tool call of the turn.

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

The default catalog and registry are the Joinery ones of `@ember-marquetry/joinery`. Give your
own to `<Chat>` or `<Thread>`:

```gts
<Chat @session={{this.session}} @catalog={{this.catalog}} @registry={{this.registry}} />
```

## Where ui parts come from

A message resource holds the parts. The loop of `@foreman-ts/core` writes text parts only. **No
built-in path lets a model write a ui part yet.** A host can write a message with a ui part, for
example from a tool of the server. Gaps in Marquetry go upstream as issues, not forks.
