#!/usr/bin/env node
/**
 * scripts/ai-e2e.mjs
 * Ultra-condensed Playwright E2E test runner for AI pairing sessions and CI.
 * Suppresses passing streams and prints concise single-line success summaries
 * or isolated failure diffs.
 *
 * Usage:
 *   node scripts/ai-e2e.mjs
 *   node scripts/ai-e2e.mjs tests/e2e/home.spec.ts
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'

const rawArgs = process.argv.slice(2)
const isWindows = process.platform === 'win32'
const binExt = isWindows ? '.cmd' : ''
const pwBin = existsSync(`./node_modules/.bin/playwright${binExt}`) ? `./node_modules/.bin/playwright${binExt}` : 'playwright'

const pwArgs = ['test', '--reporter=line']
for (const arg of rawArgs) {
	pwArgs.push(arg)
}

const proc = spawn(pwBin, pwArgs, {
	stdio: ['ignore', 'pipe', 'pipe'],
	shell: isWindows,
	env: {
		...process.env,
		FORCE_COLOR: '0',
		NO_COLOR: '1'
	}
})

let stdout = ''
let stderr = ''

proc.stdout.on('data', d => {
	stdout += d.toString()
})

proc.stderr.on('data', d => {
	stderr += d.toString()
})

proc.on('close', code => {
	const output = (stdout + '\n' + stderr).trim()

	if (code === 0) {
		const match = output.match(/(\d+\s+passed[^\n]*)/i)
		const summary = match ? match[1].trim() : 'All E2E tests passed'
		console.log(`✔ E2E tests passed: ${summary}`)
		process.exit(0)
	}

	console.log(`✖ E2E test suite failed (exit code ${code})\n`)

	const lines = output.split('\n')
	const failureStartIdx = lines.findIndex(l => /^\s*\d+\)\s+\[chromium\]/i.test(l) || l.includes('Error:'))

	if (failureStartIdx !== -1) {
		const failureLines = lines.slice(failureStartIdx)
		const maxLines = 100
		const truncated = failureLines.slice(0, maxLines)
		console.log(truncated.join('\n').trim())
		if (failureLines.length > maxLines) {
			console.log(`\n... (${failureLines.length - maxLines} more failure lines truncated)`)
		}
	} else {
		console.log(lines.slice(-50).join('\n').trim())
	}

	process.exit(code || 1)
})

