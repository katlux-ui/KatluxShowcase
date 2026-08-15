#!/usr/bin/env node
/**
 * katlux-add-ref
 * Downloads the Katlux AI Reference Guide from the official showcase and installs
 * it into the current project at .agents/skills/KATLUX_AI_REFERENCE.md.
 *
 * Usage:
 *   npx @katlux/toolkit katlux-add-ref
 */

import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { resolve, join } from 'path'

// Official showcase endpoint — always serves the latest reference guide.
// ⚠️  Update this URL to your actual deployed showcase domain before publishing.
const REFERENCE_URL = 'https://alpha.katlux.dev/ai-reference.md'

// Target: project root / .agents/skills/KATLUX_AI_REFERENCE.md
const targetDir = resolve(process.cwd(), '.agents', 'skills')
const targetFile = join(targetDir, 'KATLUX_AI_REFERENCE.md')

const RESET = '\x1b[0m'
const GREEN = '\x1b[32m'
const CYAN = '\x1b[36m'
const YELLOW = '\x1b[33m'
const RED = '\x1b[31m'
const BOLD = '\x1b[1m'
const DIM = '\x1b[2m'

function log(color, prefix, message) {
	console.log(`${color}${BOLD}${prefix}${RESET} ${message}`)
}

// ── Fetch the reference file ────────────────────────────────────────────────
console.log()
log(CYAN, '[katlux-add-ref]', `Fetching reference guide from showcase...`)
console.log(`  ${DIM}${REFERENCE_URL}${RESET}`)
console.log()

let content
try {
	const response = await fetch(REFERENCE_URL)
	if (!response.ok) {
		log(RED, '[katlux-add-ref] ✖', `Server responded with ${response.status} ${response.statusText}`)
		console.log(`\n  Make sure the Katlux Showcase is reachable:\n  ${REFERENCE_URL}`)
		process.exit(1)
	}
	content = await response.text()
} catch (err) {
	log(RED, '[katlux-add-ref] ✖', `Network error — could not reach the showcase:`)
	console.log(`  ${err.message}`)
	console.log(`\n  Check your internet connection and try again.`)
	process.exit(1)
}

// ── Create target directory if needed ──────────────────────────────────────
const isUpdate = existsSync(targetFile)
if (!existsSync(targetDir)) {
	mkdirSync(targetDir, { recursive: true })
}

// ── Write the file ──────────────────────────────────────────────────────────
try {
	writeFileSync(targetFile, content, 'utf-8')
} catch (err) {
	log(RED, '[katlux-add-ref] ✖', `Failed to write the reference file:`)
	console.log(`  ${err.message}`)
	process.exit(1)
}

// ── Success output ──────────────────────────────────────────────────────────
if (isUpdate) {
	log(GREEN, '[katlux-add-ref] ✔', `Reference guide updated successfully!`)
} else {
	log(GREEN, '[katlux-add-ref] ✔', `Reference guide installed successfully!`)
}
console.log()
console.log(`  ${CYAN}Location:${RESET} ${targetFile}`)
console.log()
console.log(`  ${YELLOW}Tip:${RESET} If you use an AI assistant (Cursor, Copilot, Antigravity, etc.),`)
console.log(`       point it to this file so it understands the full Katlux component API.`)
console.log()
console.log(`  Re-run this command any time to get the latest version:`)
console.log(`  ${CYAN}npx @katlux/toolkit katlux-add-ref${RESET}`)
console.log()
