#!/usr/bin/env node
/**
 * scripts/ai-check.mjs
 * Ultra-condensed diagnostic runner for AI pairing sessions and CI.
 * Filters out verbose compiler trees, call-stacks, and banners, returning only
 * concise, actionable TypeScript compiler errors (<30 tokens).
 *
 * Usage:
 *   node scripts/ai-check.mjs
 *   node scripts/ai-check.mjs -p apps/showcase/tsconfig.json
 *   node scripts/ai-check.mjs --tsc
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'

const rawArgs = process.argv.slice(2)
const useTscOnly = rawArgs.includes('--tsc')
const filteredArgs = rawArgs.filter(arg => arg !== '--tsc' && arg !== '--vue')

// Choose binary: prefer vue-tsc if available and not explicitly forced to --tsc
let cmd = useTscOnly ? 'tsc' : 'vue-tsc'

// Check if local node_modules/.bin exists for direct or npx execution
const isWindows = process.platform === 'win32'
const binExt = isWindows ? '.cmd' : ''
const localBin = `./node_modules/.bin/${cmd}${binExt}`

const execCmd = existsSync(localBin) ? localBin : cmd
const args = ['--noEmit', '--pretty', 'false', ...filteredArgs]

const proc = spawn(execCmd, args, {
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: process.platform === 'win32'
})

let stdout = ''
let stderr = ''

proc.stdout.on('data', (d) => { stdout += d.toString() })
proc.stderr.on('data', (d) => { stderr += d.toString() })

proc.on('close', (code) => {
  if (code === 0) {
    console.log('✔ Typecheck passed (0 errors)')
    process.exit(0)
  }

  // Intercept and condense TypeScript errors
  const lines = (stdout + '\n' + stderr).split('\n')
  const errors = lines
    .map(line => line.trim())
    .filter(line => /(?:error\s+TS\d+:|:\s*error\s+TS\d+:)/.test(line) || /error TS\d+:/.test(line))
    .slice(0, 15) // Limit to top 15 errors to keep token footprint ultra small

  if (errors.length > 0) {
    console.log(`Found ${errors.length} error(s):`)
    errors.forEach(err => console.log(err))
  } else {
    // Fallback if compiler returned non-zero but errors weren't formatted as standard TS
    const fallbackLines = lines
      .map(l => l.trim())
      .filter(Boolean)
      .slice(0, 10)
    console.log(fallbackLines.join('\n') || `Typecheck failed with exit code ${code}`)
  }

  process.exit(code || 1)
})
