// The box of each story: the background and the text color of the theme, with a padding and a
// gap. It loads the layout classes of the stories (story.css), so no story writes an inline
// style.
import type { TOC } from '@ember/component/template-only'
import './story.css'

const Canvas: TOC<{ Blocks: { default: [] }; Element: HTMLElement }> = <template>
  <section class="story-canvas" ...attributes>
    {{yield}}
  </section>
</template>

export default Canvas
