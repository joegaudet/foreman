import { defineConfig } from 'vitest/config'

// The opt-in live test of the pgvector memory store: `pnpm test:live:postgres` in this package, with
// FOREMAN_PG_URL. The gate does not run it (docs/gate.md, "Opt-in live tests").
const root = `${import.meta.dirname}/../..`

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@foreman-ts\/([\w-]+)$/, replacement: `${root}/packages/$1/src/index.ts` },
      { find: /^@foreman-ts\/([\w-]+)\/([\w-]+)$/, replacement: `${root}/packages/$1/src/$2.ts` },
    ],
  },
  test: {
    root: import.meta.dirname,
    include: ['tests/live/**/*.live.ts'],
    testTimeout: 30_000,
  },
})
