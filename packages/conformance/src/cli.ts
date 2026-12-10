#!/usr/bin/env node
// `pnpm test:live:conformance <url>`: runs the suite against a server that runs. It is not a
// step of the gate, because it needs a server (docs/gate.md).
import { loadCases } from './cases'
import { runSuite } from './runner'

const baseUrl = process.argv[2] ?? process.env['FOREMAN_CONFORMANCE_URL']
if (!baseUrl) {
  console.error('usage: pnpm test:live:conformance <server URL> (or FOREMAN_CONFORMANCE_URL)')
  process.exit(2)
}
const report = await runSuite(loadCases(), { baseUrl })
for (const result of report.results)
  console.log(
    result.ok
      ? `pass  ${result.id}`
      : `FAIL  ${result.id}: step ${result.step}: ${result.path}: ${result.message}`,
  )
console.log(`${report.passed} passed, ${report.failed} failed`)
process.exit(report.failed === 0 ? 0 : 1)
