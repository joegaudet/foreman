# The gate

M0 writes this file. It must list each step of `pnpm gate`, in order, with its command and what
it checks, and the opt-in live test scripts that the gate does not run.

Expected steps: `format`, `build`, `lint`, `typecheck`, `unit`, `ember`, `guide`, `ruby`,
`python`, `conformance`. `scripts/gate.test.mjs` checks that CI runs only `pnpm gate`.
