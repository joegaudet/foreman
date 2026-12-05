import { defineConfig } from 'vitest/config'
import { harnessedDecorators } from '@harnessed-ts/core/vite'

// Vitest runs the unit tests of every package (`packages/*/tests/**/*.test.ts`). Render tests
// run in QUnit, in `test-app`. Add a `// @vitest-environment jsdom` line to a test file that
// needs a DOM.
const root = import.meta.dirname

export default defineConfig({
  resolve: {
    alias: [
      // A test imports the source of the other packages, not their build.
      {
        find: /^@foreman-ts\/([\w-]+)$/,
        replacement: `${root}/packages/$1/src/index.ts`,
      },
      {
        find: /^@foreman-ts\/([\w-]+)\/([\w-]+)$/,
        replacement: `${root}/packages/$1/src/$2.ts`,
      },
    ],
  },
  plugins: [
    // TC39 decorators and `accessor` fields: the Switchyard machines and the Harnessed
    // harnesses.
    harnessedDecorators({ include: /\/packages\/[\w-]+\/.*\.ts$/ }),
  ],
  test: {
    include: ['packages/*/tests/**/*.test.ts'],
  },
})
