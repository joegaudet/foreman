import { defineConfig } from 'vitest/config'
import { harnessedDecorators } from '@harnessed-ts/core/vite'

// The opt-in live test of this adapter (`pnpm test:live:agent-sdk` in this package), with
// the environment of tests/live. The gate does not run it (docs/gate.md, "Opt-in live tests").
const root = `${import.meta.dirname}/../..`

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@foreman-ts\/([\w-]+)$/, replacement: `${root}/packages/$1/src/index.ts` },
      { find: /^@foreman-ts\/([\w-]+)\/([\w-]+)$/, replacement: `${root}/packages/$1/src/$2.ts` },
    ],
  },
  // The Switchyard machines of core use TC39 decorators.
  plugins: [harnessedDecorators({ include: /\/packages\/[\w-]+\/.*\.ts$/ })],
  test: {
    root: import.meta.dirname,
    include: ['tests/live/**/*.live.ts'],
    testTimeout: 120_000,
  },
})
