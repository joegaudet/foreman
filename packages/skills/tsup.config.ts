import { defineConfig } from 'tsup'

// JS only: `tsc --build` writes the declarations next to it. Each codec is a subpath.
export default defineConfig({
  entry: [
    'src/index.ts',
    'src/skill-md.ts',
    'src/cursor.ts',
    'src/agents-md.ts',
    'src/claude-md.ts',
    'src/copilot.ts',
    'src/mcp.ts',
    'src/json.ts',
    'src/yaml.ts',
    'src/contract.ts',
  ],
  // ESM only: every target loads it, Node 22 included (`require(esm)`).
  format: ['esm'],
  target: 'es2022',
  dts: false,
  sourcemap: true,
  clean: false,
  treeshake: true,
})
