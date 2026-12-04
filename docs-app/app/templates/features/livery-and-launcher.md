# Livery and launcher

A livery gives a chat a brand: theme tokens for light and dark, a persona for each agent, and
the launcher shell. `@foreman-ts/livery` has the JSON Schema, the checks and the token
mapping. `<Livery>` and `<Launcher>` are in `@foreman-ts/ember`.

## A livery file

```json
{
  "name": "harbor",
  "tokens": {
    "light": { "primary": "#0f766e", "primaryForeground": "#ffffff" },
    "dark": { "primary": "#2dd4bf", "primaryForeground": "#042f2e" },
    "radius": "large",
    "density": "comfortable"
  },
  "personas": [
    {
      "agent": "concierge",
      "name": "Harbor Desk",
      "accent": "#0d9488",
      "greeting": "Welcome aboard. What can I help you find?",
      "voice": "alloy",
      "indicator": "orb"
    }
  ],
  "launcher": { "mode": "bubble", "header": "Harbor Desk" }
}
```

```ts
import { parseLivery, toLivery } from '@foreman-ts/livery'

const result = parseLivery(jsonText)
if (!result.ok) console.log(result.issues) // [{ path: '/launcher/mode', message: '…' }]
const livery = toLivery(jsonText) // throws InvalidLiveryError
```

**The package reads JSON only.** YAML liveries are not done (ADR 0040). A livery value must not
contain `; { } < > \` or `/*`.

## Apply it

```gts
import { Chat, Launcher, Livery } from '@foreman-ts/ember'

<template>
  <Livery @livery={{this.livery}} @agent='concierge' as |l|>
    <Launcher @options={{l.launcher}}>
      <Chat @session={{this.session}} />
    </Launcher>
  </Livery>
</template>
```

`<Livery>` writes a style sheet that sets the Joinery tokens on its element, for light and for
`.dark`. It yields the `livery`, the `persona`, all `personas`, `personaFor(agent)` and the
`launcher` options. With no `@livery`, it applies `defaultLivery`: the Workbench tokens with a
stone primary and an amber accent.

`exampleLiveries` has one livery for each launcher mode. `contrastIssues(livery)` reports each
text color under 4.5:1 on its background.

## The launcher

`<Launcher>` has four modes: `bubble`, `side-panel`, `full-page` and `inline`. A bubble and a
side panel have a trigger that opens and closes the panel. The launcher machine
(`LauncherMachine`: `closed`, `open`, `embedded`) holds the state.

## Personas

`resolvePersona(livery, agent)` gives the `Persona` of an agent: `name`, `initials`, `avatar`,
`accent`, `greeting`, `voice` and `indicator`. A `ChatAgent` takes the persona, so the thread
shows its name and accent.

`<Livery>` and `<Launcher>` write inline styles. A host with a strict CSP must allow them.
