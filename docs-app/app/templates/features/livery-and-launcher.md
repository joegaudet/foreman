# Livery and launcher

A livery gives a chat a brand: theme tokens for light and dark, a persona for each agent, and
the launcher shell. `@foreman-ts/livery` has the JSON Schema, the checks and the token
mapping. `<Livery>` and `<Launcher>` are in `@foreman-ts/ember`.

## A livery file

A livery is YAML or JSON (ADR 0145).

```yaml
name: harbor
tokens:
  light: { primary: '#0f766e', primaryForeground: '#ffffff' }
  dark: { primary: '#2dd4bf', primaryForeground: '#042f2e' }
  radius: large
  density: comfortable
personas:
  - agent: concierge
    name: Harbor Desk
    accent: '#0d9488'
    greeting: Welcome aboard. What can I help you find?
    voice: alloy
    indicator: orb
launcher: { mode: bubble, header: Harbor Desk }
```

```ts
import { parseLivery, toLivery } from '@foreman-ts/livery'

const result = parseLivery(text) // YAML or JSON
if (!result.ok) console.log(result.issues) // [{ path: '/launcher/mode', message: '…' }]
const livery = toLivery(text) // throws InvalidLiveryError
```

The check makes no code at run time, so it works under a strict Content Security Policy. A
livery value must not contain `; { } < > \` or `/*`.

## Apply it

```gts
import { Chat, Launcher, Livery } from '@foreman-ts/ember'

const Branded = <template>
  <Livery @livery={{livery}} @agent='concierge' @nonce={{nonce}} as |l|>
    <Launcher @options={{l.launcher}} @nonce={{nonce}}>
      <Chat @session={{session}} />
    </Launcher>
  </Livery>
</template>
```

`@livery` takes a livery, or its YAML or JSON text. `<Livery>` writes a style sheet that sets
the Joinery tokens on its element, for light and for `.dark`. It yields the `livery`, the
`persona`, all `personas`, `personaFor(agent)` and the `launcher` options. With no `@livery`,
it applies `defaultLivery`: the Workbench tokens with a stone primary and an amber accent.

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

## A strict Content Security Policy

`<Livery>` and `<Launcher>` each write one style element. Give `@nonce` the nonce of the page,
and the element gets it (ADR 0146). With no nonce, the CSP of the host must allow inline style
elements. `<Turn>` sets the accent of a persona through the CSSOM, which a CSP allows.
