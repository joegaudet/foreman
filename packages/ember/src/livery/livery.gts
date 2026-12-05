// <Livery>: applies a livery (ADR 0006, ADR 0039). It writes a style sheet that sets the
// Joinery tokens on its element, for light and for dark (`.dark`), and the custom properties
// of the persona. It yields the resolved personas and the launcher options to its block.
import Component from '@glimmer/component'
import { hash } from '@ember/helper'
import { guidFor } from '@ember/object/internals'
import {
  defaultLivery,
  liveryCss,
  personaProperties,
  resolvePersona,
  resolvePersonas,
  toLivery,
} from '@foreman-ts/livery'
import type { LauncherOptions, Livery as LiveryFile, Persona } from '@foreman-ts/livery'
import { styleSheet } from './style-sheet.ts'

/** What a livery yields to its block. */
export interface LiveryYield {
  livery: LiveryFile
  /** The persona of `@agent`, or of the first persona of the livery. */
  persona: Persona
  /** Each persona of the livery. */
  personas: Persona[]
  /** The persona of any agent. */
  personaFor: (agent: string) => Persona
  /** The launcher options, for `<Launcher @options={{l.launcher}}>`. */
  launcher: LauncherOptions
}

export interface LiverySignature {
  Args: {
    /** A livery, or its YAML or JSON text. Default: the Foreman livery. It throws when it is not valid. */
    livery?: LiveryFile | string
    /** The id of the agent whose persona the livery yields and whose accent it sets. */
    agent?: string
    /** The nonce of a strict Content Security Policy, for the style element (ADR 0146). */
    nonce?: string
  }
  Blocks: { default: [LiveryYield] }
  Element: HTMLDivElement
}

export default class Livery extends Component<LiverySignature> {
  id = guidFor(this)

  get livery(): LiveryFile {
    const input = this.args.livery
    return input === undefined ? defaultLivery : toLivery(input)
  }

  get personas(): Persona[] {
    return resolvePersonas(this.livery)
  }

  get persona(): Persona {
    const agent = this.args.agent ?? this.livery.personas?.[0]?.agent ?? 'agent'
    return resolvePersona(this.livery, agent)
  }

  personaFor = (agent: string): Persona => resolvePersona(this.livery, agent)

  get selector(): string {
    return `[data-foreman-livery="${this.id}"]`
  }

  /** The style sheet: the tokens, the persona, and the colors and font of the element. */
  get css(): string {
    const persona = Object.entries(personaProperties(this.persona)).map(
      ([name, value]) => `  ${name}: ${value};`,
    )
    return [
      liveryCss(this.livery, this.selector),
      `${this.selector} {`,
      ...persona,
      '  background-color: var(--background);',
      '  color: var(--foreground);',
      '  font-family: var(--font-sans, inherit);',
      '}',
      '',
    ].join('\n')
  }

  <template>
    <div
      class='foreman-livery'
      data-test-livery
      data-livery={{this.livery.name}}
      data-foreman-livery={{this.id}}
      {{styleSheet this.css nonce=@nonce testId='livery-style'}}
      ...attributes
    >
      <div class='foreman-livery__content' data-test-livery-content>
        {{yield
          (hash
            livery=this.livery
            persona=this.persona
            personas=this.personas
            personaFor=this.personaFor
            launcher=this.livery.launcher
          )
        }}
      </div>
    </div>
  </template>
}
