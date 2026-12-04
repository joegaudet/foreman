// A box for the launcher stories. `contain: layout` makes it the containing block of the
// fixed parts of a launcher, so a bubble or a side panel stays inside the story.
import type { TOC } from '@ember/component/template-only'

const Frame: TOC<{ Blocks: { default: [] }; Element: HTMLDivElement }> = <template>
  <div
    style="position: relative; contain: layout; overflow: hidden; height: 36rem; border: 1px solid var(--border)"
    ...attributes
  >
    {{yield}}
  </div>
</template>

export default Frame
