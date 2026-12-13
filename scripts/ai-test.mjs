#!/usr/bin/env node
/**
 * scripts/ai-test.mjs
 * Ultra-condensed test runner for AI pairing sessions and CI.
 * Filters out massive passing test logs, terminal animations, and progress frames,
 * returning only concise, actionable test summaries or failure diffs (<50 tokens on pass).
 *
 * Usage:
 *   node scripts/ai-test.mjs
 *   node scripts/ai-test.mjs packages/katlux-mcp/tests/tools.spec.ts
 *   node scripts/ai-test.mjs --changed
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'

const rawArgs = process.argv.slice(2)

// Choose vitest binary: prefer local node_modules/.bin
const isWindows = process.platform === 'win32'
const binExt = isWindows ? '.cmd' : ''
const localBin = `./node_modules/.bin/vitest${binExt}`
const execCmd = existsSync(localBin) ? localBin : 'vitest'

const isChanged = rawArgs.some(arg => arg === '--changed' || arg.startsWith('--changed='))

// Build arguments: ensure --run and --reporter=agent unless caller specified another reporter
const args = ['run']

const hasReporter = rawArgs.some(arg => arg.startsWith('--reporter'))
if (!hasReporter) {
	args.push('--reporter=agent')
}

// Pass through all user arguments (filtering out redundant 'run')
for (const arg of rawArgs) {
	if (arg !== 'run') {
		args.push(arg)
	}
}

const proc = spawn(execCmd, args, {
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
	const output = stdout + '\n' + stderr

	if (code === 0) {
		const testsMatch = output.match(/Tests\s+([^\n]+)/i)
		const hasNoTests = output.includes('No test files found') || output.includes('No tests found')
		const allSkipped = Boolean(testsMatch && /\bskipped\b/i.test(testsMatch[1]) && !/\bpassed\b/i.test(testsMatch[1]))

		if (hasNoTests || (isChanged && allSkipped)) {
			if (isChanged) {
				console.error('⚠ Warning: --changed ran 0 active tests (0 passed). Run a targeted test file or full suite to verify.')
				process.exit(1)
			}
			console.warn('⚠ No tests found for specified filter (0 run)')
			process.exit(0)
		}

		// Extract clean summary
		const filesMatch = output.match(/Test Files\s+([^\n]+)/i)
		const durationMatch = output.match(/Duration\s+([^\n]+)/i)

		const files = filesMatch ? filesMatch[1].trim() : 'passed'
		const tests = testsMatch ? testsMatch[1].trim() : 'passed'
		const duration = durationMatch ? durationMatch[1].trim() : ''

		console.log(`✔ Tests passed: ${files} | ${tests}${duration ? ` (${duration})` : ''}`)
		process.exit(0)
	}

	// Non-zero exit: isolate failure diffs
	console.log(`✖ Test suite failed (exit code ${code})\n`)

	// Split by failed test dividers or isolate failing section
	const lines = output.split('\n')
	const failureStartIdx = lines.findIndex(l => l.includes('Failed Tests') || l.startsWith(' FAIL '))

	if (failureStartIdx !== -1) {
		const failureLines = lines.slice(failureStartIdx)
		
		// Stop before trailing environment duration dump if possible
		const summaryIdx = failureLines.findIndex((l, idx) => idx > 5 && (l.includes('Test Files') || l.includes('Start at')))
		const relevantLines = summaryIdx !== -1 ? failureLines.slice(0, summaryIdx) : failureLines

		// Limit failure output to avoid flooding context
		const maxLines = 80
		const truncated = relevantLines.slice(0, maxLines)
		console.log(truncated.join('\n').trim())

		if (relevantLines.length > maxLines) {
			console.log(`\n... [output truncated for token efficiency: ${relevantLines.length - maxLines} lines omitted. Run specific test file to inspect full trace]`)
		}
	} else {
		// Fallback: print last 30 lines
		const fallbackLines = lines
			.map(l => l.trim())
			.filter(Boolean)
			.slice(-30)
		console.log(fallbackLines.join('\n'))
	}

	process.exit(code || 1)
})
