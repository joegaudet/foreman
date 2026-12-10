import { babel } from '@rollup/plugin-babel'
import { Addon } from '@embroider/addon-dev/rollup'

// A v2 addon, as in Marquetry: Babel compiles `.ts` and `.gts`, and `ember-tsc` writes the
// declarations.
const addon = new Addon({ srcDir: 'src', destDir: 'dist' })

export default {
  output: addon.output(),
  plugins: [
    addon.publicEntrypoints(['index.js']),
    addon.dependencies(),
    babel({
      extensions: ['.js', '.gjs', '.ts', '.gts'],
      babelHelpers: 'bundled',
      configFile: './babel.config.json',
    }),
    addon.gjs(),
    addon.declarations('declarations', 'ember-tsc --declaration'),
    addon.keepAssets(['**/*.css']),
    addon.clean(),
  ],
}
