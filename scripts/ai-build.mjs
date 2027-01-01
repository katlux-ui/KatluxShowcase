#!/usr/bin/env node
/**
 * scripts/ai-build.mjs
 * Ultra-condensed build runner for AI pairing sessions and CI.
 * Suppresses verbose bundler/unbuild progress logs and prints only
 * concise summaries, warnings, and actionable errors.
 *
 * Usage:
 *   node scripts/ai-build.mjs              # Build all packages + showcase
 *   node scripts/ai-build.mjs --packages   # Build workspace packages only
 *   node scripts/ai-build.mjs --showcase   # Build @katlux/showcase only
 */

import { spawn } from 'node:child_process'

const rawArgs = process.argv.slice(2)
const isWindows = process.platform === 'win32'
const npmCmd = isWindows ? 'npm.cmd' : 'npm'

const PACKAGES_ONLY = rawArgs.includes('--packages')
const SHOWCASE_ONLY = rawArgs.includes('--showcase')

if (PACKAGES_ONLY && SHOWCASE_ONLY) {
	console.error('✖ Invalid flags: cannot combine --packages and --showcase')
	process.exit(1)
}

// eslint-disable-next-line no-control-regex -- Strip ANSI escape sequences from build output
const ANSI_RE = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g
const WARNING_RE = /\b(?:WARN(?:ING)?|\[warn\])\b|⚠/i
const ERROR_RE = /\b(?:ERROR|FAIL(?:ED)?|ERR!|SyntaxError|TypeError|ReferenceError|RollupError|Build failed)\b|✖|■/i
const NOISE_RE = /^(?:npm (?:notice|warn deprecated)|ℹ|Σ|[└├│][\s─]|WARN(?:ING)?\s*$|\[?\d{1,2}:\d{2}:\d{2}\s*[AP]M\]?\s*$)/i

function cleanLines(text) {
	return text
		.replace(ANSI_RE, '')
		.split('\n')
		.map((line) => line.trimEnd())
		.filter((line) => line.trim().length > 0)
}

function extractWarnings(lines) {
	const seen = new Set()
	const warnings = []
	for (const line of lines) {
		const trimmed = line.trim()
		if (NOISE_RE.test(trimmed)) continue
		if (WARNING_RE.test(trimmed) && !seen.has(trimmed)) {
			seen.add(trimmed)
			warnings.push(trimmed)
		}
	}
	return warnings
}

function extractErrors(lines) {
	const result = []
	const seen = new Set()
	for (let i = 0; i < lines.length; i++) {
		const trimmed = lines[i].trim()
		if (!ERROR_RE.test(trimmed)) continue
		const start = Math.max(0, i)
		const end = Math.min(lines.length, i + 4)
		for (let j = start; j < end; j++) {
			const ctx = lines[j].trim()
			if (!ctx || NOISE_RE.test(ctx) || seen.has(ctx)) continue
			seen.add(ctx)
			result.push(ctx)
		}
	}
	return result.length > 0 ? result : lines.map((l) => l.trim()).filter((l) => l && !NOISE_RE.test(l)).slice(-30)
}

function runNpmScript(label, scriptName) {
	return new Promise((resolve) => {
		const startedAt = Date.now()
		const proc = spawn(npmCmd, ['run', scriptName], {
			stdio: ['ignore', 'pipe', 'pipe'],
			shell: isWindows,
			env: {
				...process.env,
				FORCE_COLOR: '0',
				NO_COLOR: '1',
			},
		})

		let output = ''
		proc.stdout.on('data', (d) => { output += d.toString() })
		proc.stderr.on('data', (d) => { output += d.toString() })

		proc.on('close', (code) => {
			resolve({
				label,
				scriptName,
				code: code ?? 1,
				durationSec: ((Date.now() - startedAt) / 1000).toFixed(1),
				lines: cleanLines(output),
			})
		})
	})
}

const steps = []
if (!SHOWCASE_ONLY) steps.push({ label: 'packages', scriptName: 'build:packages' })
if (!PACKAGES_ONLY) steps.push({ label: 'showcase', scriptName: 'build:showcase' })

const totalStart = Date.now()
const allWarnings = []

for (const step of steps) {
	const res = await runNpmScript(step.label, step.scriptName)
	const warnings = extractWarnings(res.lines)
	for (const w of warnings) {
		allWarnings.push(`[${res.label}] ${w}`)
	}

	if (res.code !== 0) {
		console.error(`✖ Build failed in ${res.label} (exit code ${res.code}, ${res.durationSec}s)\n`)
		const errors = extractErrors(res.lines)
		const maxErrors = 60
		console.error(errors.slice(0, maxErrors).join('\n'))
		if (errors.length > maxErrors) {
			console.error(`\n... [truncated: ${errors.length - maxErrors} lines omitted. Run npm run ${res.scriptName} for full log]`)
		}
		if (warnings.length > 0) {
			const maxWarnings = 15
			console.error(`\nWarnings (${warnings.length}):`)
			console.error(warnings.slice(0, maxWarnings).join('\n'))
			if (warnings.length > maxWarnings) {
				console.error(`... [${warnings.length - maxWarnings} more warnings omitted]`)
			}
		}
		process.exit(res.code || 1)
	}
}

const totalSec = ((Date.now() - totalStart) / 1000).toFixed(1)
const summaryTarget = steps.map((s) => s.label).join(' + ')
console.log(`✔ Build passed: ${summaryTarget} (0 errors, ${allWarnings.length} warning${allWarnings.length === 1 ? '' : 's'}, ${totalSec}s)`)

if (allWarnings.length > 0) {
	const maxWarnings = 20
	console.warn(allWarnings.slice(0, maxWarnings).join('\n'))
	if (allWarnings.length > maxWarnings) {
		console.warn(`... [${allWarnings.length - maxWarnings} more warnings omitted]`)
	}
}
