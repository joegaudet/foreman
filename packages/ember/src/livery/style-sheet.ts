// A style element that a strict Content Security Policy accepts (ADR 0146). The modifier makes
// the element, sets the `nonce` attribute first and the CSS text next, then adds it to the
// host. The nonce is an attribute before the text, so the browser checks the text against it.
// Glimmer sets `nonce={{…}}` in a template as a property, which a harness cannot read.
import { modifier } from 'ember-modifier'

export interface StyleSheetNamed {
  /** The nonce of the CSP. With no nonce, the host must allow inline style elements. */
  nonce?: string | undefined
  /** The test id of the style element: `data-test-<testId>`. */
  testId?: string
}

/** `{{styleSheet css nonce=@nonce testId='livery-style'}}`: a style element in the host. */
export const styleSheet = modifier(
  (host: HTMLElement, [css]: [string], { nonce, testId }: StyleSheetNamed) => {
    const style = host.ownerDocument.createElement('style')
    if (nonce !== undefined) style.setAttribute('nonce', nonce)
    if (testId !== undefined) style.setAttribute(`data-test-${testId}`, '')
    style.textContent = css
    host.prepend(style)
    return () => style.remove()
  },
)
