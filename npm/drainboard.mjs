#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { constants } from 'node:os'

const name = `drainboard-${process.platform}-${process.arch}`
let binary
try {
  binary = createRequire(import.meta.url).resolve(`${name}/drainboard`)
} catch {
  console.error(`Drainboard has no build for ${process.platform} ${process.arch}. It runs on macOS (Apple silicon) and Linux (x64, arm64).`)
  process.exit(1)
}

const child = spawn(binary, process.argv.slice(2), { stdio: 'inherit' })
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill(signal))
child.on('error', (error) => {
  console.error(error.message)
  process.exit(1)
})
child.on('exit', (code, signal) => process.exit(code ?? 128 + constants.signals[signal]))
