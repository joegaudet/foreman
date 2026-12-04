# @foreman-ts/livery

The livery of Foreman (ADR 0006): the JSON Schema, the checks, the token mapping onto Joinery,
and personas. The package depends only on `@foreman-ts/protocol`.

## Check a livery

```ts
import { parseLivery, toLivery, validateLivery } from '@foreman-ts/livery'

const result = parseLivery(jsonText) // or validateLivery(value)
if (!result.ok) console.log(result.issues) // [{ path: '/launcher/mode', message: '…' }]

const livery = toLivery(jsonText) // throws InvalidLiveryError
```

`liverySchema` is the schema of `@foreman-ts/protocol` (ADR 0013). `parseLivery` and `toLivery`
read YAML or JSON text. The check makes no code at run time, so it works under a strict Content
Security Policy (ADR 0145).

## Apply the tokens

`liveryCss(livery, selector)` gives a style sheet. It sets the Joinery tokens on the selector
for light, and inside `.dark` for dark (ADR 0039). `liveryProperties(livery)` gives the same
custom properties as objects. In Ember, use `<Livery>` of `@foreman-ts/ember`.

## Personas

`resolvePersona(livery, agent)` gives the `Persona` of an agent: `agent`, `name`, `initials`,
`avatar`, `accent`, `greeting`, `voice` and `indicator`. An agent with no persona gets its id
as its name, the accent `var(--primary)` and the `orb` indicator. `personaProperties(persona)`
gives `--foreman-accent`, `--foreman-indicator-color` and `--foreman-indicator-track`.

## The default livery and the examples

`defaultLivery` uses the Workbench tokens and the Foreman colors (stone and amber).
`exampleLiveries` has one livery for each launcher mode. `contrastIssues(livery)` reports
each text color under 4.5:1 on its background.
