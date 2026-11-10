#!/usr/bin/env node
/**
 * scripts/ai-bdd.mjs
 * Ultra-condensed BDD test runner for AI pairing sessions and CI.
 * Filters out verbose passing step streams, returning only concise summaries
 * on success (<50 tokens) or isolated failure details on error.
 *
 * Usage:
 *   node scripts/ai-bdd.mjs
 *   node scripts/ai-bdd.mjs --grep "@datatable"
 *   node scripts/ai-bdd.mjs docs/features/blocks/charts.feature
 */

import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const rawArgs = process.argv.slice(2)
const isWindows = process.platform === 'win32'
const binExt = isWindows ? '.cmd' : ''

// 1. Run bddgen first
const bddgenBin = existsSync(`./node_modules/.bin/bddgen${binExt}`) ? `./node_modules/.bin/bddgen${binExt}` : 'bddgen'
const genResult = spawnSync(bddgenBin, ['-c', 'playwright.bdd.config.ts'], {
	stdio: 'pipe',
	shell: isWindows,
	encoding: 'utf-8',
	env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' }
})

if (genResult.status !== 0) {
	console.error('✖ bddgen code generation failed:')
	console.error(genResult.stderr || genResult.stdout)
	process.exit(genResult.status || 1)
}

// 2. Run playwright test
const pwBin = existsSync(`./node_modules/.bin/playwright${binExt}`) ? `./node_modules/.bin/playwright${binExt}` : 'playwright'
const pwArgs = ['test', '-c', 'playwright.bdd.config.ts', '--reporter=line']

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
		const summary = match ? match[1].trim() : 'All scenarios passed'
		console.log(`✔ BDD scenarios passed: ${summary}`)
		process.exit(0)
	}

	console.log(`✖ BDD test suite failed (exit code ${code})\n`)

	// Parse failure blocks from playwright output
	const failureRegex = /\s*(\d+\))\s+\[chromium\]\s+›\s+([^\n]+)([\s\S]*?)(?=(?:\s*\d+\)\s+\[chromium\])|(?:\s*\d+\s+failed)|$)/g
	const failures = []
	let match

	while ((match = failureRegex.exec(output)) !== null) {
		const num = match[1]
		const title = match[2].trim()
		const body = match[3]

		const errorMatch = body.match(/Error:\s*([^\n]+)/)
		const locatorMatch = body.match(/Locator:\s*([^\n]+)/)
		const receivedMatch = body.match(/Received:\s*([^\n]+)/)
		const atMatch = body.match(/at\s+([^\n]+steps[\\/][^\n]+\.ts:\d+)/)

		failures.push({
			num,
			title,
			error: errorMatch ? errorMatch[1].trim() : 'Assertion failed',
			locator: locatorMatch ? locatorMatch[1].trim() : null,
			received: receivedMatch ? receivedMatch[1].trim() : null,
			at: atMatch ? atMatch[1].trim() : null
		})
	}

	if (failures.length > 0) {
		console.log(`Found ${failures.length} failing scenario(s):`)
		for (const f of failures) {
			console.log(`\n${f.num} ${f.title}`)
			console.log(`   ${f.error}${f.received ? ` (Received: ${f.received})` : ''}`)
			if (f.locator) console.log(`   Locator: ${f.locator}`)
			if (f.at) console.log(`   Source: ${f.at}`)
		}
	} else {
		// Fallback to lines if regex didn't catch
		const lines = output.split('\n').filter(l => l.includes('Error:') || l.includes('failed') || l.includes('passed'))
		console.log(lines.slice(0, 40).join('\n'))
	}

	const totalMatch = output.match(/(\d+\s+failed[^\n]*)/i)
	if (totalMatch) {
		console.log(`\nSummary: ${totalMatch[1].trim()}`)
	}

	process.exit(code || 1)
})
