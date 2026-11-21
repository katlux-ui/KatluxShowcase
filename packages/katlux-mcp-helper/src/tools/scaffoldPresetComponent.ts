import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, relative, dirname } from 'node:path'
import { z } from 'zod'
import type { IScaffoldPresetComponentOptions, IMcpToolResult } from '../types.js'
import { assertNotUncPath, assertSafeWorkspace, isDescendantOf, toCanonical } from '@katlux/mcp-core'

function resolveDeepestExistingCanonical(targetPath: string): string {
	let current = resolve(targetPath)
	while (!existsSync(current)) {
		const parent = dirname(current)
		if (parent === current) break
		current = parent
	}
	return toCanonical(current)
}
import presetContractsData from '../data/preset-contracts.manifest.json' with { type: 'json' }

export interface IContractProp {
	name: string
	type: string
	required: boolean
}

export interface IContractEmit {
	name: string
	signature: string
}

export interface IPresetContract {
	name: string
	rootTag: string
	rootClass: string
	props: IContractProp[]
	defaults: Record<string, string>
	emits: IContractEmit[]
	slots: string[]
	typeImports: string[]
}

export interface IScaffoldPresetComponentEngineOptions {
	component: string
	presetName?: string | null
	targetPresetDir?: string | null
	density?: 'minimal' | 'full'
	format?: 'pug' | 'html'
	writeToDisk?: boolean
	withTest?: boolean
	cwd?: string
	contracts?: Record<string, IPresetContract> | null
}

export interface IScaffoldPresetComponentResult {
	status: 'generated' | 'created' | 'skipped'
	component: string
	presetName?: string | null
	format?: 'pug' | 'html'
	density?: 'minimal' | 'full'
	content?: string
	lines?: number
	targetPath?: string
	message?: string
	testSnippet?: string
}

export const scaffoldPresetComponentSchema = {
	component: z
		.string()
		.describe("Component name to override in preset, e.g. 'KButton', 'KDatatable', 'KModal', 'KCombobox', 'KDatePicker'"),
	presetName: z
		.string()
		.optional()
		.describe("Target preset name in kebab-case (e.g. 'cyber-brand', 'my-theme'). Required if writeToDisk is true"),
	targetPresetDir: z
		.string()
		.optional()
		.describe("Explicit target preset directory (e.g. 'layers/ui/presets/my-theme'). If omitted, auto-discovers in standard Nuxt locations ('presets/<presetName>' or 'app/presets/<presetName>')"),
	density: z
		.enum(['minimal', 'full'])
		.optional()
		.default('minimal')
		.describe("Scaffolding density: 'minimal' (default, compact typed contract < 350 tokens) or 'full' (rich comments, CSS token hooks, cascade headers)"),
	format: z
		.enum(['pug', 'html'])
		.optional()
		.default('pug')
		.describe("Template syntax: 'pug' (default) or 'html'"),
	writeToDisk: z
		.boolean()
		.optional()
		.default(false)
		.describe("If true, writes the generated component SFC to presets/<presetName>/components/<Component>/<Component>.vue"),
	withTest: z
		.boolean()
		.optional()
		.default(false)
		.describe("If true, returns companion Vitest test snippet in the response payload (never forced to disk)"),
	cwd: z
		.string()
		.optional()
		.describe("Current working directory / project root path (defaults to process.cwd())")
}

/**
 * Filter relevant type imports needed by props and emits
 */
function filterRelevantImports(
	typeImports: string[] | undefined,
	props: IContractProp[],
	emits: IContractEmit[]
): string[] {
	if (!typeImports || typeImports.length === 0) return []
	const typeTokens = new Set<string>()

	for (const p of props) {
		const matches = p.type.match(/[A-Z][A-Za-z0-9_]+/g)
		if (matches) {
			for (const m of matches) typeTokens.add(m)
		}
	}
	for (const e of emits) {
		const matches = e.signature.match(/[A-Z][A-Za-z0-9_]+/g)
		if (matches) {
			for (const m of matches) typeTokens.add(m)
		}
	}

	const relevant: string[] = []
	for (const imp of typeImports) {
		const clauseMatch = imp.match(/import\s+(?:type\s+)?{([^}]+)}\s+from\s+['"]([^'"]+)['"]/)
		if (clauseMatch) {
			const specifiers = clauseMatch[1].split(',').map((s) => s.trim()).filter(Boolean)
			const needed = specifiers.filter((s) => {
				const cleanName = s.replace(/^type\s+/, '').split(' as ')[0].trim()
				return typeTokens.has(cleanName)
			})
			if (needed.length > 0) {
				const fromModule = clauseMatch[2]
				relevant.push(`import type { ${needed.join(', ')} } from '${fromModule}'`)
			}
		}
	}
	return relevant
}

/**
 * Generate SFC template block
 */
function generateTemplate(contract: IPresetContract, format: 'pug' | 'html', density: 'minimal' | 'full'): string {
	const rootTag = contract.rootTag === 'NuxtLink' || contract.rootTag === 'dialog' || contract.rootTag === 'button'
		? contract.rootTag
		: 'div'
	const rootClass = contract.rootClass || contract.name
	const slots = contract.slots || []

	if (format === 'html') {
		const slotLines: string[] = []
		if (slots.length > 0) {
			for (const s of slots) {
				if (s === 'default') {
					slotLines.push('    <slot />')
				} else {
					slotLines.push(`    <slot name="${s}" />`)
				}
			}
		} else if (density === 'full') {
			slotLines.push('    <!-- Default content -->\n    <slot />')
		}

		const inner = slotLines.length > 0 ? `\n${slotLines.join('\n')}\n  ` : ''
		return `<template>\n  <${rootTag} class="${rootClass}">${inner}</${rootTag}>\n</template>`
	}

	// Pug format
	const pugLines: string[] = []
	const tagPrefix = rootTag === 'div' ? `.${rootClass}` : `${rootTag}.${rootClass}`
	pugLines.push(tagPrefix)

	if (slots.length > 0) {
		for (const s of slots) {
			if (s === 'default') {
				pugLines.push('\tslot')
			} else {
				pugLines.push(`\tslot(name="${s}")`)
			}
		}
	} else if (density === 'full') {
		pugLines.push('\tslot')
	}

	return `<template lang="pug">\n${pugLines.join('\n')}\n</template>`
}

/**
 * Generate SFC script block
 */
function generateScript(
	contract: IPresetContract,
	presetName?: string | null,
	density: 'minimal' | 'full' = 'minimal'
): string {
	const props = contract.props || []
	const defaults = contract.defaults || {}
	const emits = contract.emits || []
	const relevantImports = filterRelevantImports(contract.typeImports, props, emits)

	const lines: string[] = []

	if (density === 'full') {
		lines.push(`// Katlux Preset Component Override: ${contract.name}`)
		if (presetName) {
			lines.push(`// Preset: ${presetName}`)
			lines.push('// Katlux Zero-Copy Cascade: only overridden components live in presets/<preset>/components/.')
			lines.push('// All other components cascade to base presets and default.')
		}
	}

	if (relevantImports.length > 0) {
		lines.push(...relevantImports)
	}

	// defineProps
	if (props.length > 0) {
		const propSignatures = props.map((p) => {
			const opt = p.required ? '' : '?'
			return `\t${p.name}${opt}: ${p.type}`
		})

		const hasDefaults = Object.keys(defaults).length > 0
		if (hasDefaults) {
			const defaultEntries = Object.entries(defaults).map(([k, v]) => `\t${k}: ${v}`)
			lines.push(
				`const props = withDefaults(defineProps<{\n${propSignatures.join('\n')}\n}>(), {\n${defaultEntries.join(',\n')}\n})`
			)
		} else {
			lines.push(`const props = defineProps<{\n${propSignatures.join('\n')}\n}>()`)
		}
	}

	// defineEmits
	if (emits.length > 0) {
		const emitSignatures = emits.map((e) => `\t${e.signature.replace(/;\s*$/, '')}`).join('\n')
		lines.push(`const emit = defineEmits<{\n${emitSignatures}\n}>()`)
	}

	const scriptBody = lines.length > 0 ? `\n${lines.join('\n')}\n` : ''
	return `<script lang="ts" setup>${scriptBody}</script>`
}

/**
 * Generate SFC style block
 */
function generateStyle(contract: IPresetContract, density: 'minimal' | 'full' = 'minimal'): string {
	const rootClass = contract.rootClass || contract.name

	if (density === 'full') {
		return `<style lang="scss" scoped>
.${rootClass} {
	// Custom preset styling hooks:
	// Use Katlux CSS variables from assets/css-variables.scss (e.g. var(--primary-color), var(--border-radius-md))
	display: block;
	box-sizing: border-box;
}
</style>`
	}

	return `<style lang="scss" scoped>
.${rootClass} {
}
</style>`
}

/**
 * Generate companion test snippet
 */
function generateTestSnippet(contract: IPresetContract, componentName: string): string {
	const rootClass = contract.rootClass || componentName
	return `import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ${componentName} from './${componentName}.vue'

describe('${componentName} (Preset Component)', () => {
	it('renders with root class "${rootClass}"', () => {
		const wrapper = mount(${componentName}, {
			props: {} as any
		})
		expect(wrapper.classes()).toContain('${rootClass}')
	})
})`
}

/**
 * Standalone preset component scaffolding engine.
 * Self-contained in @katlux/mcp without external node_modules or source-tree dependencies.
 */
export function scaffoldPresetComponent({
	component,
	presetName = null,
	targetPresetDir: customPresetDir = null,
	density = 'minimal',
	format = 'pug',
	writeToDisk = false,
	withTest = false,
	cwd = process.cwd(),
	contracts: customContracts = null
}: IScaffoldPresetComponentEngineOptions): IScaffoldPresetComponentResult {
	if (!component || typeof component !== 'string') {
		throw new Error('Component name is required.')
	}

	const trimmedComp = component.trim()
	if (!/^K[A-Za-z0-9]+$/.test(trimmedComp)) {
		throw new Error(
			`Invalid component name "${component}". Must be a valid Katlux component starting with "K" (e.g. "KButton", "KDatatable").`
		)
	}

	const contracts = customContracts || (presetContractsData as Record<string, IPresetContract>)
	const contract = contracts[trimmedComp]
	if (!contract) {
		const available = Object.keys(contracts).sort().join(', ')
		throw new Error(
			`Component "${trimmedComp}" was not found in Katlux preset contracts. Available components: ${available}`
		)
	}

	let trimmedPreset: string | null = null
	if (presetName && typeof presetName === 'string') {
		trimmedPreset = presetName.trim().toLowerCase()
		if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(trimmedPreset)) {
			throw new Error(
				`Invalid preset name "${presetName}". Preset name must be kebab-case (e.g. "cyber-brand", "my-theme").`
			)
		}
	} else if (writeToDisk) {
		throw new Error('presetName is required when writeToDisk is true.')
	}

	const activeDensity = density === 'full' ? 'full' : 'minimal'
	const activeFormat = format === 'html' ? 'html' : 'pug'

	const templateBlock = generateTemplate(contract, activeFormat, activeDensity)
	const scriptBlock = generateScript(contract, trimmedPreset, activeDensity)
	const styleBlock = generateStyle(contract, activeDensity)
	const sfcContent = `${templateBlock}\n\n${scriptBlock}\n\n${styleBlock}\n`

	const testSnippet = withTest ? generateTestSnippet(contract, trimmedComp) : undefined

	if (!writeToDisk) {
		return {
			status: 'generated',
			component: trimmedComp,
			presetName: trimmedPreset,
			format: activeFormat,
			density: activeDensity,
			content: sfcContent,
			lines: sfcContent.split('\n').length,
			testSnippet
		}
	}

	const resolvedCwd = assertSafeWorkspace(cwd)
	let targetPresetDir: string

	if (customPresetDir && typeof customPresetDir === 'string') {
		assertNotUncPath(customPresetDir)
		targetPresetDir = resolve(resolvedCwd, customPresetDir)
	} else {
		// Discover in standard Nuxt locations or default based on app/ directory presence
		const appPresets = resolve(resolvedCwd, 'app', 'presets', trimmedPreset!)
		const rootPresets = resolve(resolvedCwd, 'presets', trimmedPreset!)

		if (existsSync(appPresets)) {
			targetPresetDir = appPresets
		} else if (existsSync(rootPresets)) {
			targetPresetDir = rootPresets
		} else {
			const hasAppDir = existsSync(resolve(resolvedCwd, 'app'))
			targetPresetDir = hasAppDir ? appPresets : rootPresets
		}
	}

	if (!isDescendantOf(resolvedCwd, targetPresetDir) || !isDescendantOf(toCanonical(resolvedCwd), resolveDeepestExistingCanonical(targetPresetDir))) {
		throw new Error('Security Error: Target path escapes workspace root.')
	}

	if (!existsSync(targetPresetDir)) {
		throw new Error(
			`Preset directory does not exist at "${targetPresetDir}". Please create the preset first using "npx @katlux/toolkit create-preset ${trimmedPreset}" or "katlux_create_preset".`
		)
	}

	const componentDir = resolve(targetPresetDir, 'components', trimmedComp)
	const targetFile = resolve(componentDir, `${trimmedComp}.vue`)

	if (existsSync(targetFile)) {
		return {
			status: 'skipped',
			component: trimmedComp,
			presetName: trimmedPreset,
			targetPath: targetFile,
			content: sfcContent,
			testSnippet,
			message: `Component '${trimmedComp}' already exists at '${relative(resolvedCwd, targetFile)}'. Disk write skipped to protect existing code.`
		}
	}

	mkdirSync(componentDir, { recursive: true })
	writeFileSync(targetFile, sfcContent, 'utf-8')

	return {
		status: 'created',
		component: trimmedComp,
		presetName: trimmedPreset,
		targetPath: targetFile,
		content: sfcContent,
		lines: sfcContent.split('\n').length,
		testSnippet,
		message: `Successfully scaffolded preset component '${trimmedComp}' at '${relative(resolvedCwd, targetFile)}'.`
	}
}

export function handleScaffoldPresetComponent(args: IScaffoldPresetComponentOptions): IMcpToolResult {
	try {
		const result = scaffoldPresetComponent({
			component: args.component,
			presetName: args.presetName,
			targetPresetDir: args.targetPresetDir,
			density: args.density,
			format: args.format,
			writeToDisk: args.writeToDisk,
			withTest: args.withTest,
			cwd: args.cwd || process.cwd(),
			contracts: presetContractsData as any
		})

		if (args.writeToDisk) {
			const payload = {
				status: result.status,
				component: result.component,
				presetName: result.presetName,
				targetPath: result.targetPath,
				lines: result.lines,
				content: result.content,
				message: result.message,
				testSnippet: result.testSnippet,
				cascadeNote:
					'Only scaffolded components are overridden. All other components cascade to base presets and default.'
			}

			return {
				content: [
					{
						type: 'text' as const,
						text: JSON.stringify(payload, null, 2)
					}
				]
			}
		}

		// writeToDisk is false: return generated SFC code in content
		let text = result.content || ''
		if (result.testSnippet) {
			text += `\n\n// --- Companion Test Snippet (${result.component}.spec.ts) ---\n${result.testSnippet}`
		}

		return {
			content: [
				{
					type: 'text' as const,
					text
				}
			]
		}
	} catch (err: unknown) {
		const message = err instanceof Error ? err.message : String(err)
		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: `Failed to scaffold preset component: ${message}`
				}
			]
		}
	}
}
