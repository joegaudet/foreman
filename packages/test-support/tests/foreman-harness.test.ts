// @vitest-environment jsdom
import { afterEach, describe, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { dom as domEnv } from '@harnessed-ts/dom'
import { Harness, testId } from '@harnessed-ts/core'
import '@harnessed-ts/should/register'
import { ForemanHarness } from '../src/index.ts'

/** A harness the way M4 writes one: a subclass with its own host. */
@Harness({ host: testId('turn') })
class TurnHarness extends ForemanHarness {}

const dom = () => domEnv({ user: userEvent.setup() })

const show = (html: string) => {
  document.body.innerHTML = html
}

describe('ForemanHarness', () => {
  afterEach(() => show(''))

  it('reads the machine state and the text of the host of a subclass', async () => {
    show('<article data-testid="turn" data-state="streaming"> Hello there </article>')
    const turn = new TurnHarness(dom())
    await turn.state.should.equal('streaming')
    await turn.text.should.equal('Hello there')
  })

  it('gives null for a host with no state', async () => {
    show('<article data-testid="turn">Hello</article>')
    await new TurnHarness(dom()).state.should.be.null()
  })

  it('reads any host with `at`, and is absent when the host is not there', async () => {
    show('<div data-testid="tool-call" data-state="awaitingApproval">search</div>')
    const call = ForemanHarness.at(dom(), testId('tool-call'))
    await call.state.should.equal('awaitingApproval')
    await ForemanHarness.at(dom(), testId('composer')).should.be.absent()
  })

  it('finds its own host by default', async () => {
    show('<section data-testid="foreman" data-state="idle">Foreman</section>')
    await new ForemanHarness(dom()).state.should.equal('idle')
  })
})
