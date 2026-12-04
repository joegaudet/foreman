import { defineConfig } from 'tsup'

// JS only: `tsc --build` writes the declarations next to it. Each SDK is a subpath, and the SDKs
// stay external (optional peer dependencies).
export default defineConfig({
  entry: ['src/index.ts', 'src/claude.ts', 'src/ai.ts', 'src/langgraph.ts', 'src/openai-agents.ts'],
  // ESM only: every target loads it, Node 22 included (`require(esm)`).
  format: ['esm'],
  target: 'es2022',
  dts: false,
  sourcemap: true,
  clean: false,
  treeshake: true,
})
