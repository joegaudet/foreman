import { defineConfig } from 'vitest/config'
import { harnessedDecorators } from '@harnessed-ts/core/vite'

// The opt-in live tests of the voice adapters: `pnpm test:live:voice`, `test:live:voice-realtime`
// and `test:live:voice-local` in this package. They need the network, and the first two need a
// key. The gate does not run them (docs/gate.md, "Opt-in live tests").
const root = `${import.meta.dirname}/../..`

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@foreman-ts\/([\w-]+)$/, replacement: `${root}/packages/$1/src/index.ts` },
      { find: /^@foreman-ts\/([\w-]+)\/([\w-]+)$/, replacement: `${root}/packages/$1/src/$2.ts` },
    ],
  },
  // The harnesses of test-support use TC39 decorators.
  plugins: [harnessedDecorators({ include: /\/packages\/[\w-]+\/.*\.ts$/ })],
  test: {
    root: import.meta.dirname,
    include: ['tests/live/**/*.live.ts'],
    testTimeout: 120_000,
  },
})
