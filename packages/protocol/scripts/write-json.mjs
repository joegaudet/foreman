#!/usr/bin/env node
// Writes the JSON copies of the OpenAPI document and the JSON Schemas into json/, from the
// build in dist/. Run `pnpm --filter @foreman-ts/protocol json` after a change to them. The
// unit tests fail when a copy is not current.
import { writeFileSync } from 'node:fs'
import { liverySchema, openapiDocument, skillSchema } from '../dist/index.js'

const files = {
  'openapi.json': openapiDocument(),
  'skill.schema.json': skillSchema,
  'livery.schema.json': liverySchema,
}
for (const [name, value] of Object.entries(files)) {
  writeFileSync(new URL(`../json/${name}`, import.meta.url), `${JSON.stringify(value, null, 2)}\n`)
  console.log(`json/${name}`)
}
