#!/usr/bin/env node
/**
 * create-preset
 * Scaffolds a new Katlux preset in the consumer's Nuxt project.
 *
 * Usage:
 *   npx @katlux/toolkit create-preset <preset-name> [--base=<base-preset>]
 *
 * Example:
 *   npx @katlux/toolkit create-preset cyber-brand --base=modern
 */

import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { resolve, join, relative } from 'path'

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

function toTitleCase(str) {
	return str
		.split('-')
		.map(word => word.charAt(0).toUpperCase() + word.slice(1))
		.join(' ')
}

/**
 * Core preset scaffolding logic
 */
export function createPreset({ name, base = null, cwd = process.cwd() }) {
	if (!name || typeof name !== 'string') {
		throw new Error('Preset name is required.')
	}

	const trimmedName = name.trim().toLowerCase()
	if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(trimmedName)) {
		throw new Error(
			`Invalid preset name "${name}". Preset name must be kebab-case (e.g. "cyber-brand", "my-theme").`
		)
	}

	// Detect if project uses Nuxt 4 / custom srcDir pattern (e.g. "app/" directory)
	const hasAppDir = existsSync(resolve(cwd, 'app'))
	const baseDir = hasAppDir ? resolve(cwd, 'app', 'presets') : resolve(cwd, 'presets')
	const targetDir = resolve(baseDir, trimmedName)
	const assetsDir = resolve(targetDir, 'assets')
	const cssVarsFile = resolve(assetsDir, 'css-variables.scss')

	if (existsSync(targetDir)) {
		throw new Error(
			`Directory already exists at ${targetDir}. Please choose a different preset name or remove the existing directory.`
		)
	}

	// Create directory structure: assets/
	mkdirSync(assetsDir, { recursive: true })

	// Starter CSS variables template
	// NOTE: Any preset can be token-only. Never copy files from base preset because Katlux resolution cascades!
	const scssContent = `// Katlux Preset: ${trimmedName}
// In Katlux, any preset can be token-only.
// When based on another preset, tokens & components cascade automatically via app.config.ts.
// Do not copy files from the base preset.

[data-preset~="${trimmedName}"] {
	// Brand & Primary Palette
	// --primary-500: #6366f1;
	// --primary-600: #4f46e5;

	// Backgrounds & Surfaces
	// --background-color: #0f172a;
	// --background-color-card: #1e293b;

	// Typography & Font Colors
	// --font-color-primary: #f8fafc;
	// --font-color-secondary: #94a3b8;

	// Radii & Layout Spacing
	// --border-radius-md: 8px;
	// --gap-md: 1rem;
}
`

	writeFileSync(cssVarsFile, scssContent, 'utf-8')

	return {
		presetName: trimmedName,
		basePreset: base ? base.trim().toLowerCase() : null,
		targetDir,
		cssVarsFile,
		hasAppDir,
	}
}

// ── CLI Execution ─────────────────────────────────────────────────────────────

function runCli() {
	const args = process.argv.slice(2)

	if (args.includes('--help') || args.includes('-h') || args.length === 0) {
		console.log(`
${BOLD}Katlux Preset Scaffolding Tool${RESET}

${BOLD}Usage:${RESET}
  npx @katlux/toolkit create-preset <preset-name> [--base=<base-preset>]

${BOLD}Arguments:${RESET}
  <preset-name>          Name of your new preset in kebab-case (e.g. "cyber-brand")

${BOLD}Options:${RESET}
  --base=<base-preset>   Base preset to inherit from (e.g. "--base=modern").
                         No files are copied; multi-preset cascading inheritance is used.
  -h, --help             Show this help message

${BOLD}Examples:${RESET}
  npx @katlux/toolkit create-preset cyber-brand --base=modern
  npx @katlux/toolkit create-preset my-theme
`)
		if (args.length === 0) {
			process.exit(1)
		}
		process.exit(0)
	}

	let presetName = null
	let basePreset = null

	for (const arg of args) {
		if (arg.startsWith('--base=')) {
			basePreset = arg.slice('--base='.length)
		} else if (arg === '-b' || arg === '--base') {
			const idx = args.indexOf(arg)
			if (idx !== -1 && args[idx + 1]) {
				basePreset = args[idx + 1]
			}
		} else if (!arg.startsWith('-') && !presetName) {
			presetName = arg
		}
	}

	if (!presetName) {
		log(RED, '[create-preset] ✖', 'Preset name is required.')
		console.log('Run with --help for usage instructions.')
		process.exit(1)
	}

	try {
		console.log()
		log(CYAN, '[create-preset]', `Scaffolding preset "${presetName}"...`)

		const result = createPreset({
			name: presetName,
			base: basePreset,
			cwd: process.cwd(),
		})

		const relTarget = relative(process.cwd(), result.targetDir)
		const relFile = relative(process.cwd(), result.cssVarsFile)

		console.log()
		log(GREEN, '[create-preset] ✔', `Preset created successfully!`)
		console.log(`  ${CYAN}Directory:${RESET} ${relTarget}`)
		console.log(`  ${CYAN}Tokens File:${RESET} ${relFile}`)
		console.log()

		const presetTitle = toTitleCase(result.presetName)

		if (result.basePreset) {
			const baseTitle = toTitleCase(result.basePreset)
			console.log(`  ${YELLOW}Inheritance Architecture:${RESET}`)
			console.log(`  Preset is based on ${BOLD}"${result.basePreset}"${RESET}.`)
			console.log(`  No files were copied from "${result.basePreset}" because Katlux cascades automatically!`)
			console.log(`  Any token or component not defined in "${result.presetName}" will fall back to "${result.basePreset}", then "default".`)
			console.log()
			console.log(`  ${BOLD}Configure in your app.config.ts:${RESET}`)
			console.log(`${DIM}------------------------------------------------------------${RESET}`)
			console.log(`export default defineAppConfig({
  katluxToolkit: {
    presetList: [
      { name: 'Default', value: 'default' },
      { name: '${baseTitle}', value: '${result.basePreset}' },
      { name: '${presetTitle}', value: ['${result.presetName}', '${result.basePreset}'] }
    ],
    // Multi-preset configuration: '${result.presetName}' overrides '${result.basePreset}'
    activePreset: ['${result.presetName}', '${result.basePreset}']
  }
})`)
			console.log(`${DIM}------------------------------------------------------------${RESET}`)
		} else {
			console.log(`  ${YELLOW}Single Preset Architecture:${RESET}`)
			console.log(`  No base preset specified. Any token or component not defined in "${result.presetName}"`)
			console.log(`  will automatically fall back to the built-in "default" preset.`)
			console.log()
			console.log(`  ${BOLD}Configure in your app.config.ts:${RESET}`)
			console.log(`${DIM}------------------------------------------------------------${RESET}`)
			console.log(`export default defineAppConfig({
  katluxToolkit: {
    presetList: [
      { name: 'Default', value: 'default' },
      { name: '${presetTitle}', value: '${result.presetName}' }
    ],
    // Single preset configuration: falls back directly to 'default'
    activePreset: '${result.presetName}'
  }
})`)
			console.log(`${DIM}------------------------------------------------------------${RESET}`)
		}

		console.log()
	} catch (err) {
		console.log()
		log(RED, '[create-preset] ✖', err.message)
		console.log()
		process.exit(1)
	}
}

// Run CLI directly if invoked as script
const isMain = process.argv[1] && (
	process.argv[1].endsWith('create-preset.mjs') ||
	process.argv[1].endsWith('create-preset')
)
if (isMain) {
	runCli()
}
