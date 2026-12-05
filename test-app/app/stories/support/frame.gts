// A box for the launcher stories. `contain: layout` (in story.css) makes it the containing
// block of the fixed parts of a launcher, so a bubble or a side panel stays inside the story.
import type { TOC } from '@ember/component/template-only'
import './story.css'

const Frame: TOC<{ Blocks: { default: [] }; Element: HTMLDivElement }> = <template>
  <div class="story-frame" ...attributes>
    {{yield}}
  </div>
</template>

export default Frame
