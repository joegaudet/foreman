// <Foreman::ToolCall>: one tool call. Its state comes from the tool-call machine (ADR 0003):
// the arguments, a progress indicator while it runs, the result, the reason of a failure or a
// denial, and the handle of an output that the server cut (ADR 0009).
import type { TOC } from '@ember/component/template-only'
import { Badge, Spinner } from '@ember-joinery/ember'
import type { BadgeVariant } from '@ember-joinery/ember'
import type { ToolCallState } from '@foreman-ts/protocol'
import { formatJson } from './format.ts'
import type { ChatToolCall } from './session.ts'

const LABELS: Record<ToolCallState, string> = {
  proposed: 'Proposed',
  awaitingApproval: 'Needs approval',
  running: 'Running',
  succeeded: 'Done',
  failed: 'Failed',
  denied: 'Denied',
  cancelled: 'Stopped',
}

const VARIANTS: Record<ToolCallState, BadgeVariant> = {
  proposed: 'outline',
  awaitingApproval: 'default',
  running: 'secondary',
  succeeded: 'secondary',
  failed: 'destructive',
  denied: 'destructive',
  cancelled: 'outline',
}

const labelOf = (state: ToolCallState) => LABELS[state]
const variantOf = (state: ToolCallState) => VARIANTS[state]
const isRunning = (state: ToolCallState) => state === 'running'
const hasResult = (call: ChatToolCall) => call.state === 'succeeded' && call.result !== null

export interface ToolCallSignature {
  Args: {
    call: ChatToolCall
  }
  Element: HTMLElement
}

const ToolCall: TOC<ToolCallSignature> = <template>
  <section
    class='foreman-tool-call'
    aria-label='Tool call {{@call.name}}'
    data-state={{@call.state}}
    data-test-foreman-tool-call
    ...attributes
  >
    <header class='foreman-tool-call-header'>
      <code class='foreman-tool-name' data-test-foreman-tool-name>{{@call.name}}</code>
      <Badge @variant={{variantOf @call.state}}>{{labelOf @call.state}}</Badge>
      {{#if (isRunning @call.state)}}
        <Spinner @label='The tool runs' data-test-foreman-tool-progress />
      {{/if}}
    </header>
    <details class='foreman-tool-details'>
      <summary>Arguments</summary>
      <pre class='foreman-code' data-test-foreman-tool-arguments>{{formatJson
          @call.arguments
        }}</pre>
    </details>
    {{#if (hasResult @call)}}
      <pre class='foreman-code' data-test-foreman-tool-result>{{formatJson @call.result}}</pre>
    {{/if}}
    {{#if @call.trimmed}}
      <p class='foreman-muted'>
        The output is cut. The agent can get all of it with the handle
        <code data-test-foreman-tool-handle>{{@call.outputHandle}}</code>.
      </p>
    {{/if}}
    {{#if @call.reason}}
      <p class='foreman-error' data-test-foreman-tool-reason>{{@call.reason}}</p>
    {{/if}}
  </section>
</template>

export default ToolCall
