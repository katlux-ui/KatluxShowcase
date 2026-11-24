/**
 * Fast zero-dependency analyzer for Katlux presets, theme configurations,
 * component overrides, contract drift verification, and design tokens.
 */

import presetContractsManifest from '../data/preset-contracts.manifest.json' with { type: 'json' }
import { ALL_KNOWN_TOKENS } from './katluxComponentEnricher.js'
import type {
	IFileRecord,
	IPresetFact,
	IPresetOverrideFact
} from '@katlux/mcp-core'

export interface IContractDriftResult {
	matches: boolean
	warnings: string[]
}

/**
 * Validates a component's declared props and emits against preset-contracts.manifest.json.
 */
export function checkPresetContractDrift(
	componentName: string,
	declaredProps: string[],
	declaredEmits: string[]
): IContractDriftResult {
	const warnings: string[] = []
	const contract = (presetContractsManifest as unknown as Record<string, {
		props?: Array<{ name: string; required?: boolean }>
		emits?: Array<{ name: string } | string>
	}>)[componentName]

	if (!contract) {
		return { matches: true, warnings: [] }
	}

	const declaredPropsSet = new Set(declaredProps)
	const declaredEmitsSet = new Set(declaredEmits)

	// Check for missing required props
	if (contract.props) {
		for (const p of contract.props) {
			if (p.required && !declaredPropsSet.has(p.name)) {
				warnings.push(`missing required prop "${p.name}"`)
			}
		}
	}

	// Check if contract has emits not implemented
	if (contract.emits && contract.emits.length > 0) {
		const contractEmits = new Set(
			contract.emits.map(e => (typeof e === 'string' ? e : e.name))
		)
		// Specifically check for standard v-model emits e.g. update:modelValue
		if (contractEmits.has('update:modelValue') && !declaredEmitsSet.has('update:modelValue')) {
			warnings.push(`missing emit "update:modelValue"`)
		}
	}

	return {
		matches: warnings.length === 0,
		warnings
	}
}

/**
 * Analyzes workspace index for configured presets, overrides, and token compliance.
 */
export function analyzePresets(files: Map<string, IFileRecord>): {
	activePreset: string
	cascade: string[]
	presets: IPresetFact[]
	tokenUsage: Map<string, { definedIn: string[]; usedIn: string[] }>
	unknownTokens: Map<string, string[]>
} {
	let activePreset = 'modern'
	const cascade: string[] = []

	// 1. Detect active preset from nuxt.config or app.config
	for (const [relPath, record] of files.entries()) {
		if (relPath.includes('nuxt.config') || relPath.includes('app.config')) {
			for (const imp of record.imports) {
				const match = imp.source.match(/@katlux\/preset-([a-zA-Z0-9_-]+)/)
				if (match) {
					activePreset = match[1]
					break
				}
			}
		}
	}

	cascade.push(activePreset)
	if (activePreset !== 'default') {
		cascade.push('default')
	}

	// 2. Discover local presets and workspace preset packages
	const presetMap = new Map<string, IPresetFact>()

	for (const [relPath, record] of files.entries()) {
		if (record.facts.kind === 'test' || record.facts.kind === 'todo') continue
		// Workspace preset packages: packages/katlux-preset-<name>/...
		const wsMatch = relPath.match(/^packages\/katlux-preset-([a-zA-Z0-9_-]+)\//)
		if (wsMatch) {
			const presetName = wsMatch[1]
			if (!presetMap.has(presetName)) {
				presetMap.set(presetName, {
					name: presetName,
					isWorkspacePackage: true,
					path: `packages/katlux-preset-${presetName}`,
					overrides: []
				})
			}
		}

		// Local presets: presets/<name>/...
		const localMatch = relPath.match(/^(?:app\/)?presets\/([a-zA-Z0-9_-]+)\//)
		if (localMatch) {
			const presetName = localMatch[1]
			if (!presetMap.has(presetName)) {
				presetMap.set(presetName, {
					name: presetName,
					isWorkspacePackage: false,
					path: `presets/${presetName}`,
					overrides: []
				})
			}
		}
	}

	// 3. Discover preset component overrides
	for (const [relPath, record] of files.entries()) {
		if (record.facts.kind === 'test' || record.facts.kind === 'todo') continue
		// Check if this file is a preset component override
		// Matches: presets/<preset>/components/(K*)/... or packages/katlux-preset-<preset>/.../components/(K*)/...
		let presetName: string | undefined
		let compName: string | undefined

		const localCompMatch = relPath.match(/^(?:app\/)?presets\/([a-zA-Z0-9_-]+)\/components\/(?:[a-zA-Z0-9_-]+\/)?(K[A-Z][a-zA-Z0-9_]*)\.vue$/)
		if (localCompMatch) {
			presetName = localCompMatch[1]
			compName = localCompMatch[2]
		} else {
			const wsCompMatch = relPath.match(/^packages\/katlux-preset-([a-zA-Z0-9_-]+)\/(?:src\/runtime\/)?components\/(?:[a-zA-Z0-9_-]+\/)?(K[A-Z][a-zA-Z0-9_]*)\.vue$/)
			if (wsCompMatch) {
				presetName = wsCompMatch[1]
				compName = wsCompMatch[2]
			}
		}

		if (presetName && compName) {
			let preset = presetMap.get(presetName)
			if (!preset) {
				preset = {
					name: presetName,
					isWorkspacePackage: relPath.startsWith('packages/'),
					path: relPath.startsWith('packages/') ? `packages/katlux-preset-${presetName}` : `presets/${presetName}`,
					overrides: []
				}
				presetMap.set(presetName, preset)
			}

			// Extract declared props and emits from component facts
			const declaredProps: string[] = record.facts.declaredProps || []
			const declaredEmits: string[] = record.facts.declaredEmits || []
			const declaredSlots: string[] = []

			// Cross-check against preset-contracts.manifest.json
			const drift = checkPresetContractDrift(compName, declaredProps, declaredEmits)

			preset.overrides.push({
				componentName: compName,
				filePath: relPath,
				lineStart: 1,
				lineEnd: Math.max(1, (record.facts.styles?.classes?.length || 0) + 10),
				props: declaredProps,
				emits: declaredEmits,
				slots: declaredSlots,
				status: drift.matches ? 'matches preset-contracts.manifest.json' : 'contract drift detected',
				driftWarnings: drift.warnings.length > 0 ? drift.warnings : undefined
			})
		}
	}

	// 4. Token usage & unknown token validation
	const tokenUsage = new Map<string, { definedIn: string[]; usedIn: string[] }>()
	const unknownTokens = new Map<string, string[]>()

	for (const [relPath, record] of files.entries()) {
		if (record.facts.kind === 'test' || record.facts.kind === 'todo') continue
		const tokens = record.facts.styles?.tokens || []
		const isScssVarFile = relPath.includes('variable') || relPath.endsWith('.scss') || relPath.endsWith('.css')

		for (const tok of tokens) {
			if (!tokenUsage.has(tok)) {
				tokenUsage.set(tok, { definedIn: [], usedIn: [] })
			}
			const entry = tokenUsage.get(tok)!

			if (isScssVarFile) {
				if (!entry.definedIn.includes(relPath)) entry.definedIn.push(relPath)
			} else {
				if (!entry.usedIn.includes(relPath)) entry.usedIn.push(relPath)
			}

			// Validate --k-* token against ALL_KNOWN_TOKENS
			if (!ALL_KNOWN_TOKENS.has(tok)) {
				if (!unknownTokens.has(tok)) {
					unknownTokens.set(tok, [])
				}
				const uList = unknownTokens.get(tok)!
				if (!uList.includes(relPath)) uList.push(relPath)
			}
		}
	}

	return {
		activePreset,
		cascade,
		presets: Array.from(presetMap.values()),
		tokenUsage,
		unknownTokens
	}
}
