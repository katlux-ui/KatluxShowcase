#!/usr/bin/env node
/**
 * Deprecates the legacy pre-split `@katlux/mcp` package on npm,
 * directing users to `@katlux/mcp-core` and its official plugins.
 *
 * Usage:
 *   node scripts/deprecate-legacy-mcp.mjs [--dry-run] [--otp=<code>]
 */
import { execSync } from 'node:child_process'

const args = process.argv.slice(2)
const isDryRun = args.includes('--dry-run')
const otpArg = args.find(a => a.startsWith('--otp='))
const otpFlag = otpArg ? ` ${otpArg}` : ''

const LEGACY_PKG = '@katlux/mcp'
const DEPRECATION_MESSAGE =
	'The monolithic @katlux/mcp package is deprecated. Please migrate to @katlux/mcp-core (with optional @katlux/mcp-helper and @katlux/mcp-workflow plugins).'

const cmd = `npm deprecate ${LEGACY_PKG} "${DEPRECATION_MESSAGE}"${otpFlag}`

if (isDryRun) {
	console.log(`[DRY-RUN] Would execute: ${cmd}`)
	process.exit(0)
}

console.log(`Executing: ${cmd}`)
execSync(cmd, { stdio: 'inherit' })
console.log(`Successfully deprecated ${LEGACY_PKG} on npm.`)

