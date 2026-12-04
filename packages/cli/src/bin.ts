#!/usr/bin/env node
// The foreman binary. It runs the program on the process and sets the exit code.
import { runCli } from './program'

process.exitCode = await runCli(process.argv.slice(2))
