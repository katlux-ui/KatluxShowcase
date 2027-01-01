import { z } from 'zod'
import { resolve, relative, dirname } from 'node:path'
import type {
	IValidationIssue,
	IValidationResult,
	IComponentDefinition,
	IMcpToolResult,
	IValidateCodeArgs,
	IMigrationsManifest
} from '@katlux/mcp-helper/types'
import componentsData from '../data/components.manifest.json' with { type: 'json' }
import presetContractsData from '../data/preset-contracts.manifest.json' with { type: 'json' }
import tokensData from '../data/tokens.manifest.json' with { type: 'json' }
import migrationsData from '../data/migrations.manifest.json' with { type: 'json' }
import providersData from '../data/providers.manifest.json' with { type: 'json' }
import composablesData from '../data/composables.manifest.json' with { type: 'json' }
import typesData from '../data/types.manifest.json' with { type: 'json' }
import {
	assertInspectableRoot,
	isDescendantOf,
	safeReadFile,
	escapeRegExp,
	extractI18nCalls,
	collectWorkspaceLocaleKeysSync,
	wrapUntrustedWorkspaceContent
} from '@katlux/mcp-core'
import { findClosestCandidate } from '../utils/fuzzy.js'
import type { IPresetContract } from './scaffoldPresetComponent.js'

export const validateCodeSchema = {
	code: z.string().optional().describe('Pug template or Vue single-file component code to validate (mutually exclusive with filePath)'),
	filePath: z.string().optional().describe('Relative path to a file within the workspace to validate (mutually exclusive with code)'),
	cwd: z.string().optional().describe('Root directory of the workspace (defaults to process.cwd())'),
	format: z.enum(['compact', 'json']).optional().describe('Output format: "compact" (default for filePath) or "json" (default for raw code)')
}

/**
 * Known deprecated/removed Katlux components, props, events, slots, types, and tokens
 * loaded directly from the shared code-migrations manifest.
 */
const migrationRules = (migrationsData as unknown as IMigrationsManifest).code.validatorRules
const DEPRECATED_KATLUX_COMPONENTS = migrationRules.components
const DEPRECATED_KATLUX_PROPS = migrationRules.props
const DEPRECATED_KATLUX_EVENTS = migrationRules.events
const DEPRECATED_KATLUX_SLOTS = migrationRules.slots
const DEPRECATED_KATLUX_TYPES = migrationRules.types
const DEPRECATED_KATLUX_TOKENS = migrationRules.tokens

const DEPRECATED_COMP_PATTERN = Object.keys(DEPRECATED_KATLUX_COMPONENTS).map(escapeRegExp).join('|')
const DEPRECATED_KEBAB_MAP = new Map<string, string>()
for (const name of Object.keys(DEPRECATED_KATLUX_COMPONENTS)) {
	const kebab = name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
	DEPRECATED_KEBAB_MAP.set(kebab, name)
}
const DEPRECATED_KEBAB_PATTERN = Array.from(DEPRECATED_KEBAB_MAP.keys()).map(escapeRegExp).join('|')
const PUG_TAG_REGEX = new RegExp(
	`^(?:[\\w-]+\\s*=\\s*)?((?:K[A-Z][a-zA-Z0-9]+)${DEPRECATED_COMP_PATTERN ? `|(?:${DEPRECATED_COMP_PATTERN})` : ''})\\b(?:\\((.*)\\))?`
)
const HTML_TAG_REGEX_SOURCE = `<((?:K[A-Z][a-zA-Z0-9]+)|(?:k-[a-z0-9-]+)${DEPRECATED_COMP_PATTERN ? `|(?:${DEPRECATED_COMP_PATTERN})` : ''}${DEPRECATED_KEBAB_PATTERN ? `|(?:${DEPRECATED_KEBAB_PATTERN})` : ''})\\b([^>]*)>`

/**
 * Pre-index all known tokens and hex color palette from tokens.manifest.json.
 * Supports both --k-* and --* canonical forms.
 */
const allKnownTokens = new Set<string>()
const hexColorTokens: Array<{ name: string; hex: string; rgb: [number, number, number] }> = []

function parseHexToRgb(hex: string): [number, number, number] | null {
	const clean = hex.replace(/^#/, '')
	const full =
		clean.length === 3
			? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
			: clean
	if (full.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(full)) return null
	return [
		parseInt(full.slice(0, 2), 16),
		parseInt(full.slice(2, 4), 16),
		parseInt(full.slice(4, 6), 16)
	]
}

for (const cat of tokensData as Array<{ category?: string; tokens: Array<{ name: string; value: string }> }>) {
	for (const token of cat.tokens) {
		allKnownTokens.add(token.name)
		if (token.name.startsWith('--k-')) {
			allKnownTokens.add('--' + token.name.slice(4))
		} else {
			allKnownTokens.add('--k-' + token.name.slice(2))
		}
		if (
			cat.category === 'color' &&
			!/^--(?:button|input|table)-/.test(token.name) &&
			typeof token.value === 'string' &&
			/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(token.value.trim())
		) {
			const rgb = parseHexToRgb(token.value.trim())
			if (rgb) {
				hexColorTokens.push({ name: token.name, hex: token.value.trim().toLowerCase(), rgb })
			}
		}
	}
}

function findClosestColorToken(hex: string, contextLine: string): string {
	const rgb = parseHexToRgb(hex)
	if (!rgb || hexColorTokens.length === 0) return '--primary-500'

	const normalizedHex =
		hex.length === 4
			? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`.toLowerCase()
			: hex.toLowerCase()

	if (normalizedHex === '#ffffff') {
		return /\b(?:background|bg)\b/i.test(contextLine) ? '--background-color' : '--font-color-light'
	}

	let bestToken = '--primary-500'
	let bestDist = Infinity
	for (const candidate of hexColorTokens) {
		if (candidate.hex === normalizedHex) {
			return candidate.name
		}
		const dr = rgb[0] - candidate.rgb[0]
		const dg = rgb[1] - candidate.rgb[1]
		const db = rgb[2] - candidate.rgb[2]
		const dist = dr * dr + dg * dg + db * db
		if (dist < bestDist) {
			bestDist = dist
			bestToken = candidate.name
		}
	}
	return bestToken
}

const DATA_PROVIDER_COMPONENTS = new Set<string>()
const componentsManifestObj = componentsData as Record<string, IComponentDefinition>
for (const [compName, def] of Object.entries(componentsManifestObj)) {
	if (def.props?.some(p => p.name === 'dataProvider')) {
		DATA_PROVIDER_COMPONENTS.add(compName)
	}
}
const TREE_PROVIDER_COMPONENTS = new Set(['KTree', 'KTreeView', 'KTreePicker', 'KGantt'])
const DATA_BINDING_HALLUCINATIONS = new Set(['rows', 'items', 'data', 'options', 'dataSource'])

const AUTO_IMPORTED_PROVIDERS = new Set(Object.keys(providersData))
const AUTO_IMPORTED_ENUMS = new Set(
	Object.entries(typesData as Record<string, { kind?: string }>)
		.filter(([, def]) => def?.kind === 'enum')
		.map(([name]) => name)
)
const AUTO_IMPORTED_COMPOSABLES = new Set(
	Object.entries(composablesData as Record<string, { autoImported?: boolean }>)
		.filter(([, def]) => def?.autoImported)
		.map(([name]) => name)
)
const TYPES_MANIFEST_MAP = typesData as Record<string, unknown>

function isAutoImportedKatluxComponentSymbol(sym: string): boolean {
	if (componentsManifestObj[sym] || DEPRECATED_KATLUX_COMPONENTS[sym]) return true
	return /^K[A-Z]/.test(sym) && !TYPES_MANIFEST_MAP[sym] && !/(?:Props|Options|Emits|ItemData|RowAction)$/.test(sym)
}

function isAutoImportedKatluxSymbol(sym: string, isVueFile: boolean): boolean {
	if (isAutoImportedKatluxComponentSymbol(sym)) return true
	if (!isVueFile) return false
	return AUTO_IMPORTED_PROVIDERS.has(sym) || AUTO_IMPORTED_ENUMS.has(sym) || AUTO_IMPORTED_COMPOSABLES.has(sym)
}

function convertHtmlKatluxTagToPug(tagName: string, attrs: string, innerText?: string): string {
	const cleanAttrs = attrs.trim().replace(/\/$/, '').trim().replace(/\s+/g, ' ')
	const head = cleanAttrs ? `${tagName}(${cleanAttrs})` : tagName
	const text = innerText?.trim()
	return text && !text.startsWith('<') ? `${head} ${text}` : head
}

function buildRawTemplateReplacement(lines: string[], startIdx: number): string {
	const previewLines: string[] = ['<template lang="pug">']
	const htmlTagRe = /<(K[A-Z][a-zA-Z0-9]+|k-[a-z0-9-]+)\b([^>]*?)(?:\s*\/>|>([^<]*)<\/\1>|>)/
	let captured = 0
	for (let i = startIdx + 1; i < Math.min(lines.length, startIdx + 15); i++) {
		const l = lines[i].trim()
		if (l === '</template>') break
		const m = l.match(htmlTagRe)
		if (m) {
			const rawTag = m[1]
			const pascalTag = rawTag.startsWith('k-')
				? 'K' + rawTag.slice(2).replace(/-([a-z0-9])/g, (_, g) => g.toUpperCase())
				: rawTag
			previewLines.push(`\t${convertHtmlKatluxTagToPug(pascalTag, m[2], m[3])}`)
			captured++
			if (captured >= 3) break
		}
	}
	if (captured === 0) {
		previewLines.push('\t//- Use Pug syntax with tab indentation')
	}
	previewLines.push('</template>')
	return previewLines.join('\n')
}

const VUE_BUILTIN_PROPS = new Set([
	'class',
	'id',
	'key',
	'ref',
	'v-model',
	'modelValue',
	'style',
	'onClick',
	'onChange',
	'onInput',
	'onBlur',
	'onFocus',
	'v-if',
	'v-else',
	'v-else-if',
	'v-for',
	'v-show',
	'v-slot',
	'slot'
])

/**
 * Normalizes component props from manifest (handling 'v-model:pageSize / pageSize' etc.)
 */
function getCleanCandidateProps(compDef: IComponentDefinition): string[] {
	const set = new Set<string>()
	for (const p of compDef.props) {
		const parts = p.name.split(/\s*\/\s*/)
		for (const part of parts) {
			const clean = part.replace(/^v-model:/, '').replace(/^v-model$/, 'modelValue').trim()
			if (clean) {
				set.add(clean)
			}
			set.add(part.trim())
		}
	}
	return Array.from(set)
}

/**
 * Format diagnostics into compact, token-efficient text format.
 */
function formatCompactDiagnostics(filePath: string, issues: IValidationIssue[]): string {
	if (issues.length === 0) {
		return `${filePath}: OK`
	}

	const lines: string[] = [filePath]
	for (const issue of issues) {
		const lineStr = `L${issue.line ?? 1}`
		const sevStr = issue.severity.padEnd(7)
		let msg = issue.message
		if (msg.startsWith('Hardcoded hex color "')) {
			const m = msg.match(/#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/)
			if (m) {
				msg = `hardcoded color "${m[0]}" — use a --k-* token`
			}
		}
		lines.push(`  ${lineStr} ${sevStr} ${msg}`)
		if (issue.replacement) {
			const fixLines = issue.replacement.split('\n')
			lines.push(`    Fix: ${fixLines[0]}`)
			for (let i = 1; i < fixLines.length; i++) {
				lines.push(`         ${fixLines[i]}`)
			}
		}
	}

	const errorCount = issues.filter((i) => i.severity === 'error').length
	const warnCount = issues.filter((i) => i.severity === 'warning').length

	const parts: string[] = []
	if (errorCount > 0) {
		parts.push(`${errorCount} error${errorCount === 1 ? '' : 's'}`)
	}
	if (warnCount > 0) {
		parts.push(`${warnCount} warning${warnCount === 1 ? '' : 's'}`)
	}

	const issuesWord = issues.length === 1 ? 'issue' : 'issues'
	lines.push(`${issues.length} ${issuesWord} (${parts.join(', ')})`)

	return lines.join('\n')
}

export function handleValidateCode(args: IValidateCodeArgs): IMcpToolResult {
	// 1. Mutually exclusive input validation
	const hasCode = args.code !== undefined && args.code !== null
	const hasFile = args.filePath !== undefined && args.filePath !== null

	if ((!hasCode && !hasFile) || (hasCode && hasFile)) {
		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: 'Validation Error: Exactly one of "code" or "filePath" must be provided.'
				}
			]
		}
	}

	let code = args.code ?? ''
	const normalizedFilePath = args.filePath ? args.filePath.replace(/\\/g, '/') : 'snippet'
	let rootDir: string | null = null

	if (hasFile) {
		try {
			const cwd = args.cwd || process.cwd()
			rootDir = assertInspectableRoot(cwd)
			const content = safeReadFile(rootDir, args.filePath!)
			if (content === null) {
				return {
					isError: true,
					content: [
						{
							type: 'text' as const,
							text: `File "${args.filePath}" could not be read or does not exist.`
						}
					]
				}
			}
			code = content
		} catch (err: unknown) {
			return {
				isError: true,
				content: [
					{
						type: 'text' as const,
						text: err instanceof Error ? err.message : String(err)
					}
				]
			}
		}
	}

	const format = args.format ?? (hasFile ? 'compact' : 'json')
	const issues: IValidationIssue[] = []
	const lines = code.split('\n')
	const components = componentsData as Record<string, IComponentDefinition>
	const contracts = presetContractsData as Record<string, IPresetContract>

	const isVueFile = normalizedFilePath.endsWith('.vue') || code.includes('<template')
	const isPresetComponent =
		/(?:^|\/)(?:presets\/[^/]+\/components|packages\/katlux-preset-[^/]+\/(?:src\/runtime\/)?components)\/(?:(K[A-Za-z0-9]+)\/)?(K[A-Za-z0-9]+)\.vue$/.test(
			normalizedFilePath
		)
	const isPresetStyle =
		/(?:^|\/)(?:presets\/.*|packages\/katlux-preset-.*)\/.*\.s?css$/.test(normalizedFilePath) ||
		normalizedFilePath.endsWith('.scss') ||
		normalizedFilePath.endsWith('.css')
	const isCssVariablesFile =
		normalizedFilePath.endsWith('css-variables.scss') || normalizedFilePath.endsWith('css-variables.css')

	// 2. Line-by-line checks
	let activePugComp: string | null = null
	let inScriptOrStyle = false
	const hasTemplateTag = /<template\b/.test(code)

	const buildDataProviderBindingIssue = (
		compName: string,
		rawAttrName: string,
		boundExpr: string,
		issueLine: number
	): IValidationIssue => {
		const providerClass = TREE_PROVIDER_COMPONENTS.has(compName)
			? 'CTreeClientDataProvider'
			: 'CFlatClientDataProvider'
		const expr = boundExpr.trim() || 'items'
		const replacement = `:dataProvider="dataProvider" // const dataProvider = new ${providerClass}({ dataset: ${expr} })`
		return {
			severity: 'error',
			line: issueLine,
			message: `${compName} does not accept "${rawAttrName}". DataProvider components require ":dataProvider".`,
			suggestion: `Replace "${rawAttrName}" with ":dataProvider=\\"dataProvider\\"" and initialize ${providerClass}.`,
			replacement
		}
	}

	lines.forEach((line, index) => {
		const lineNum = index + 1
		const trimmed = line.trim()

		if (/^<(?:script|style)\b/.test(trimmed)) {
			inScriptOrStyle = true
		} else if (/^<\/(?:script|style)>/.test(trimmed)) {
			inScriptOrStyle = false
		}

		// Rule F: Flag raw HTML <template> tags (without lang="pug") and raw HTML Katlux tags in snippets
		if (!inScriptOrStyle && /^<template(?:\s[^>]*)?>$/.test(trimmed)) {
			const isSlotTemplate = /\s(?:#|v-slot:|slot=)/.test(trimmed)
			const isPugTemplate = /\blang\s*=\s*["']pug["']/.test(trimmed)
			if (!isSlotTemplate && !isPugTemplate) {
				issues.push({
					severity: 'warning',
					line: lineNum,
					message: 'Raw HTML <template> tag detected. Katlux SFCs use <template lang="pug"> with tab indentation.',
					suggestion: 'Replace <template> with <template lang="pug"> and convert tags to Pug syntax.',
					replacement: buildRawTemplateReplacement(lines, index)
				})
			}
		} else if (!inScriptOrStyle && !hasTemplateTag) {
			const rawHtmlTag = trimmed.match(/<(K[A-Z][a-zA-Z0-9]+|k-[a-z0-9-]+)\b([^>]*?)(?:\s*\/>|>([^<]*)<\/\1>|>)/)
			if (rawHtmlTag) {
				const rawTag = rawHtmlTag[1]
				const pascalTag = rawTag.startsWith('k-')
					? 'K' + rawTag.slice(2).replace(/-([a-z0-9])/g, (_, g) => g.toUpperCase())
					: rawTag
				issues.push({
					severity: 'warning',
					line: lineNum,
					message: `Raw HTML tag <${rawTag}> detected. Katlux templates use Pug syntax.`,
					suggestion: `Convert <${rawTag}> to Pug syntax.`,
					replacement: convertHtmlKatluxTagToPug(pascalTag, rawHtmlTag[2], rawHtmlTag[3])
				})
			}
		}

		// Rule A: Prohibit inline styling (style="...")
		if (/style\s*=\s*["']/.test(trimmed)) {
			issues.push({
				severity: 'error',
				line: lineNum,
				message:
					'Inline style="..." attribute detected. Katlux rules require scoped SCSS styling with CSS custom properties.',
				suggestion: 'Move styles to <style lang="scss" scoped> block and use semantic classes.'
			})
		}

		// Rule B: Prohibit hardcoded hex colors (skip in css-variables.scss and Pug slot #names)
		if (!isCssVariablesFile && !/(?:template\(|v-slot:)#/.test(trimmed)) {
			const hexMatch = trimmed.match(/#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/)
			if (hexMatch && !trimmed.startsWith('//') && !trimmed.startsWith('/*')) {
				const tokenName = findClosestColorToken(hexMatch[0], trimmed)
				const replacementLine = trimmed.replace(hexMatch[0], `var(${tokenName})`)
				issues.push({
					severity: 'warning',
					line: lineNum,
					message: `Hardcoded hex color "${hexMatch[0]}" detected. Katlux components must use design tokens.`,
					suggestion: `Replace "${hexMatch[0]}" with "var(${tokenName})": ${replacementLine}`,
					replacement: replacementLine
				})
			}
		}

		// Rule C: Prohibit deep relative imports
		if (/import\s+.*from\s+['"](?:\.\.\/){3,}/.test(trimmed)) {
			issues.push({
				severity: 'error',
				line: lineNum,
				message: 'Deep relative import (../../../...) detected.',
				suggestion: 'Use workspace module aliases like "@katlux/toolkit", "@katlux/providers", or "#toolkit/..." instead.'
			})
		}

		// Rule D1: Check for common component prop hallucinations (:busy on KButton / k-button)
		if (
			(trimmed.includes('KButton') || trimmed.includes('k-button')) &&
			/:busy\b/.test(trimmed)
		) {
			issues.push({
				severity: 'error',
				line: lineNum,
				message: 'KButton does not have a ":busy" prop. The prop name is ":loading".',
				suggestion: 'Change ":busy=..." to ":loading=...".'
			})
		}

		// Rule D2: Warn against scope: 'visible' anti-pattern on bulk actions
		if (/scope\s*:\s*['"]visible['"]/.test(trimmed)) {
			issues.push({
				severity: 'warning',
				line: lineNum,
				message:
					'scope: "visible" on bulk actions violates client/server parity. In dataset mode and virtual scrolling, bulk action callbacks receive (rows, isAllSelected, filter).',
				suggestion: 'Handle the isAllSelected flag in the bulk action callback to perform dataset-level operations.'
			})
		}

		// Rule D3: Check KDatatable missing :dataProvider
		if (
			(trimmed.includes('<KDatatable') ||
				trimmed.includes('<k-datatable') ||
				/^(?:[\w-]+\s*=\s*)?KDatatable(?:\(|$|\s)/.test(trimmed)) &&
			!trimmed.includes(':dataProvider') &&
			!line.includes('//')
		) {
			const block = lines.slice(Math.max(0, index - 2), Math.min(lines.length, index + 8)).join('\n')
			if (!block.includes(':dataProvider')) {
				issues.push({
					severity: 'error',
					line: lineNum,
					message: 'KDatatable is missing required prop ":dataProvider".',
					suggestion: 'Bind an ADataProvider instance using ":dataProvider="myProvider"".',
					replacement: 'KDatatable(:dataProvider="dataProvider") // const dataProvider = new CFlatClientDataProvider({ dataset: rows })'
				})
			}
		}

		// Rule D4: Check KTree missing :dataProvider
		if (
			trimmed.includes('KTree') &&
			!trimmed.includes(':dataProvider') &&
			!line.includes('//') &&
			!trimmed.includes('KTreeView') &&
			!trimmed.includes('KTreePicker')
		) {
			const block = lines.slice(Math.max(0, index - 2), Math.min(lines.length, index + 8)).join('\n')
			if (!block.includes(':dataProvider')) {
				issues.push({
					severity: 'error',
					line: lineNum,
					message: 'KTree is missing required prop ":dataProvider".',
					suggestion: 'Bind a CTreeClientDataProvider instance using ":dataProvider="treeProvider"".',
					replacement: 'KTree(:dataProvider="treeProvider") // const treeProvider = new CTreeClientDataProvider({ idKey: \'id\', parentIdKey: \'parentId\' })'
				})
			}
		}

		// Rule E1: Pug Component Tag & Prop validation (single-line and multi-line)
		const validatePugProps = (compName: string, propsString: string, propLineNum: number) => {
			const compDef = components[compName]
			if (!compDef || !propsString) return

			const candidateNames = getCleanCandidateProps(compDef)
			const knownProps = new Set([...candidateNames, ...VUE_BUILTIN_PROPS])

			const strippedProps = propsString.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""')
			const propTokens =
				strippedProps.match(
					/(?:@(?:[a-zA-Z0-9_:-]+)|v-on:(?:[a-zA-Z0-9_:-]+)|[:v-]?[a-zA-Z0-9_-]+)(?=\s*=|[\s,)]|$)/g
				) || []
			for (const rawToken of propTokens) {
				if (rawToken.startsWith('@') || rawToken.startsWith('v-on:')) {
					const eventName = rawToken.replace(/^@/, '').replace(/^v-on:/, '')
					const eventRule = DEPRECATED_KATLUX_EVENTS[compName]?.[eventName]
					if (eventRule) {
						issues.push({
							severity: eventRule.severity,
							line: propLineNum,
							message: `[deprecated] event "@${eventName}" on <${compName}> is deprecated — ${eventRule.suggestion}`,
							suggestion: eventRule.suggestion
						})
					}
					continue
				}
				const cleanProp = rawToken.replace(/^[:]/, '').replace(/^v-bind:/, '')
				if (cleanProp.startsWith('aria-') || cleanProp.startsWith('data-')) continue

				const camelProp = cleanProp.replace(/-([a-z])/g, (_, g) => g.toUpperCase())

				// Deprecated prop check
				const depRule =
					DEPRECATED_KATLUX_PROPS[compName]?.[cleanProp] ||
					DEPRECATED_KATLUX_PROPS[compName]?.[camelProp]
				if (depRule) {
					issues.push({
						severity: depRule.severity,
						line: propLineNum,
						message: `[deprecated] prop "${cleanProp}" is deprecated — ${depRule.suggestion}`,
						suggestion: depRule.suggestion
					})
					continue
				}

				const isKnown = knownProps.has(cleanProp) || knownProps.has(camelProp)
				if (!isKnown && DATA_PROVIDER_COMPONENTS.has(compName) && DATA_BINDING_HALLUCINATIONS.has(camelProp)) {
					const valMatch = propsString.match(
						new RegExp(`${escapeRegExp(rawToken)}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`)
					)
					const boundExpr = valMatch?.[1] || valMatch?.[2] || 'items'
					issues.push(buildDataProviderBindingIssue(compName, rawToken, boundExpr, propLineNum))
					continue
				}

				if (!isKnown && candidateNames.length > 0) {
					const closest =
						findClosestCandidate(cleanProp, candidateNames, 2) ||
						findClosestCandidate(camelProp, candidateNames, 2)
					if (closest) {
						issues.push({
							severity: 'error',
							line: propLineNum,
							message: `${compName} unknown prop "${cleanProp}" (did you mean "${closest}"?)`,
							suggestion: `Change "${cleanProp}" to "${closest}".`
						})
					} else {
						issues.push({
							severity: 'warning',
							line: propLineNum,
							message: `Unrecognized prop "${cleanProp}" on <${compName}>.`,
							suggestion: `Known props: ${candidateNames.join(', ')}`
						})
					}
				}
			}
		}

		if (activePugComp) {
			const strippedLine = trimmed.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""')
			const closeIdx = strippedLine.indexOf(')')
			if (closeIdx !== -1) {
				const beforeClose = trimmed.slice(0, trimmed.lastIndexOf(')')).trim()
				if (beforeClose) {
					validatePugProps(activePugComp, beforeClose, lineNum)
				}
				activePugComp = null
			} else if (trimmed) {
				validatePugProps(activePugComp, trimmed, lineNum)
			}
		} else {
			const pugTagMatch = trimmed.match(PUG_TAG_REGEX)
			if (pugTagMatch) {
				const compName = pugTagMatch[1]
				const propsString = pugTagMatch[2]

				// Check deprecated component
				const compRule = DEPRECATED_KATLUX_COMPONENTS[compName]
				if (compRule) {
					issues.push({
						severity: compRule.severity,
						line: lineNum,
						message: `[deprecated] component <${compName}> is deprecated — ${compRule.suggestion}`,
						suggestion: compRule.suggestion
					})
				}

				if (propsString !== undefined) {
					validatePugProps(compName, propsString, lineNum)
				} else if (trimmed.includes(`${compName}(`)) {
					const openIdx = trimmed.indexOf(`${compName}(`) + compName.length + 1
					const rest = trimmed.slice(openIdx).trim()
					if (rest) {
						validatePugProps(compName, rest, lineNum)
					}
					activePugComp = compName
				}
			}
		}

		// Rule E2: CSS Custom Properties (--k-* and deprecated tokens) validation
		const tokenMatches = trimmed.match(/--[a-zA-Z0-9-_]+/g)
		if (tokenMatches) {
			for (const token of tokenMatches) {
				// Deprecated token check
				const tokenRule = DEPRECATED_KATLUX_TOKENS[token]
				if (tokenRule) {
					issues.push({
						severity: tokenRule.severity,
						line: lineNum,
						message: `[deprecated] token "${token}" is deprecated — ${tokenRule.suggestion}`,
						suggestion: tokenRule.suggestion
					})
					continue
				}

				// Validate against tokens.manifest.json in stylesheets or scoped styles
				if (token.startsWith('--k-') && (isPresetStyle || isVueFile) && !allKnownTokens.has(token)) {
					const closest = findClosestCandidate(token, Array.from(allKnownTokens), 3)
					if (closest) {
						issues.push({
							severity: 'warning',
							line: lineNum,
							message: `Unknown design token "${token}" (did you mean "${closest}"?)`,
							suggestion: `Replace with "${closest}".`
						})
					} else {
						issues.push({
							severity: 'warning',
							line: lineNum,
							message: `Unknown design token "${token}". Not found in Katlux design tokens manifest.`
						})
					}
				}
			}
		}
	})

	// 3. HTML Template parsing (for .vue or HTML files)
	if (isVueFile) {
		const htmlTagRegex = new RegExp(HTML_TAG_REGEX_SOURCE, 'g')
		let match: RegExpExecArray | null
		while ((match = htmlTagRegex.exec(code)) !== null) {
			const rawCompName = match[1]
			const attributesStr = match[2]
			const tagOffset = match.index
			const tagLine = code.slice(0, tagOffset).split('\n').length

			const compName = DEPRECATED_KEBAB_MAP.get(rawCompName)
				?? (rawCompName.startsWith('k-')
					? 'K' + rawCompName.slice(2).replace(/-([a-z0-9])/g, (_, g) => g.toUpperCase())
					: rawCompName)

			const compRule = DEPRECATED_KATLUX_COMPONENTS[compName]
			if (compRule) {
				issues.push({
					severity: compRule.severity,
					line: tagLine,
					message: `[deprecated] component <${compName}> is deprecated — ${compRule.suggestion}`,
					suggestion: compRule.suggestion
				})
			}

			const compDef = components[compName]
			if (compDef) {
				const candidateNames = getCleanCandidateProps(compDef)
				const knownProps = new Set([
					...candidateNames,
					...VUE_BUILTIN_PROPS
				])

				const attrRegex = /(?:@(?:[a-zA-Z0-9_:-]+)|v-on:(?:[a-zA-Z0-9_:-]+)|[:v-]?[a-zA-Z0-9_-]+)(?:=(?:"[^"]*"|'[^']*'|{[^}]*}|[^\s>]+))?/g
				let attrMatch: RegExpExecArray | null
				while ((attrMatch = attrRegex.exec(attributesStr)) !== null) {
					const fullAttr = attrMatch[0]
					const rawToken = fullAttr.split('=')[0]
					if (rawToken.startsWith('@') || rawToken.startsWith('v-on:')) {
						const eventName = rawToken.replace(/^@/, '').replace(/^v-on:/, '')
						const eventRule = DEPRECATED_KATLUX_EVENTS[compName]?.[eventName]
						if (eventRule) {
							const attrOffset = tagOffset + match[0].indexOf(rawToken)
							const attrLine = code.slice(0, attrOffset).split('\n').length
							issues.push({
								severity: eventRule.severity,
								line: attrLine,
								message: `[deprecated] event "@${eventName}" on <${compName}> is deprecated — ${eventRule.suggestion}`,
								suggestion: eventRule.suggestion
							})
						}
						continue
					}
					const cleanProp = rawToken.replace(/^[:]/, '').replace(/^v-bind:/, '')
					if (cleanProp.startsWith('aria-') || cleanProp.startsWith('data-')) continue

					const camelProp = cleanProp.replace(/-([a-z])/g, (_, g) => g.toUpperCase())

					// Determine line number of this attribute
					const attrOffset = tagOffset + match[0].indexOf(rawToken)
					const attrLine = code.slice(0, attrOffset).split('\n').length

					// Check deprecation
					const depRule =
						DEPRECATED_KATLUX_PROPS[compName]?.[cleanProp] ||
						DEPRECATED_KATLUX_PROPS[compName]?.[camelProp]
					if (depRule) {
						issues.push({
							severity: depRule.severity,
							line: attrLine,
							message: `[deprecated] prop "${cleanProp}" is deprecated — ${depRule.suggestion}`,
							suggestion: depRule.suggestion
						})
						continue
					}

					const isKnown = knownProps.has(cleanProp) || knownProps.has(camelProp)
					if (!isKnown && DATA_PROVIDER_COMPONENTS.has(compName) && DATA_BINDING_HALLUCINATIONS.has(camelProp)) {
						const eqIdx = fullAttr.indexOf('=')
						const rawVal = eqIdx !== -1 ? fullAttr.slice(eqIdx + 1).replace(/^["']|["']$/g, '') : 'items'
						issues.push(buildDataProviderBindingIssue(compName, rawToken, rawVal, attrLine))
						continue
					}

					if (!isKnown && candidateNames.length > 0) {
						const closest =
							findClosestCandidate(cleanProp, candidateNames, 2) ||
							findClosestCandidate(camelProp, candidateNames, 2)
						if (closest) {
							issues.push({
								severity: 'error',
								line: attrLine,
								message: `${compName} unknown prop "${cleanProp}" (did you mean "${closest}"?)`,
								suggestion: `Change "${cleanProp}" to "${closest}".`
							})
						} else {
							issues.push({
								severity: 'warning',
								line: attrLine,
								message: `Unrecognized prop "${cleanProp}" on <${compName}>.`,
								suggestion: `Known props: ${candidateNames.join(', ')}`
							})
						}
					}
				}
			}
		}
	}

	// 4. Preset Component Override Validation (against preset-contracts.manifest.json)
	if (isPresetComponent) {
		const compNameMatch = normalizedFilePath.match(/(K[A-Za-z0-9]+)\.vue$/)
		const compName = compNameMatch ? compNameMatch[1] : null
		const contract = compName ? contracts[compName] : null

		if (contract) {
			// A. Validate defineProps in <script>
			const scriptMatch = code.match(/<script[\s\S]*?>([\s\S]*?)<\/script>/)
			if (scriptMatch) {
				const scriptContent = scriptMatch[1]
				const scriptStartOffset = code.indexOf(scriptMatch[0])

				const definePropsMatch = scriptContent.match(/defineProps\s*<\s*\{([\s\S]*?)\}\s*>/)
				if (definePropsMatch) {
					const propsBody = definePropsMatch[1]
					const propsBodyOffset = scriptStartOffset + scriptContent.indexOf(definePropsMatch[0])
					const definePropsLine = code.slice(0, propsBodyOffset).split('\n').length

					// Extract declared prop names
					const declaredProps = new Set<string>()
					const propLines = propsBody.split('\n')
					propLines.forEach((pLine, pIdx) => {
						const m = pLine.match(/^\s*([a-zA-Z0-9_$]+)\??\s*:/)
						if (m) {
							const propName = m[1]
							declaredProps.add(propName)
							const pLineNum = definePropsLine + pIdx

							// Flag unrecognized prop not in contract
							if (!contract.props.some((cp) => cp.name === propName)) {
								issues.push({
									severity: 'warning',
									line: pLineNum,
									message: `Preset component <${compName}> defines unrecognized prop "${propName}" not in contract.`,
									suggestion: `Contract props: ${contract.props.map((p) => p.name).join(', ')}`
								})
							}
						}
					})

					// Check missing required contract props
					for (const cp of contract.props) {
						if (cp.required && !declaredProps.has(cp.name)) {
							issues.push({
								severity: 'error',
								line: definePropsLine,
								message: `Preset component <${compName}> is missing required contract prop "${cp.name}".`,
								suggestion: `Add "${cp.name}: ${cp.type}" to defineProps.`
							})
						}
					}
				}

				// B. Validate defineEmits in <script>
				const defineEmitsMatch = scriptContent.match(/defineEmits\s*<\s*\{([\s\S]*?)\}\s*>/)
				if (defineEmitsMatch && contract.emits.length > 0) {
					const emitsBody = defineEmitsMatch[1]
					const emitsOffset = scriptStartOffset + scriptContent.indexOf(defineEmitsMatch[0])
					const defineEmitsLine = code.slice(0, emitsOffset).split('\n').length

					for (const ce of contract.emits) {
						if (!emitsBody.includes(ce.name)) {
							issues.push({
								severity: 'warning',
								line: defineEmitsLine,
								message: `Preset component <${compName}> is missing contract emit "${ce.name}".`,
								suggestion: `Add signature: ${ce.signature}`
							})
						}
					}
				}
			}

			// C. Validate <slot> tags in <template>
			const slotRegex = /(?:<slot\b(?:\s+name\s*=\s*["']([^"']+)["'])?[^>]*>|slot\b(?:\(name\s*=\s*["']([^"']+)["']\))?)/g
			let slotMatch: RegExpExecArray | null
			while ((slotMatch = slotRegex.exec(code)) !== null) {
				const slotName = slotMatch[1] || slotMatch[2] || 'default'
				const slotOffset = slotMatch.index
				const slotLine = code.slice(0, slotOffset).split('\n').length

				if (!contract.slots.includes(slotName)) {
					issues.push({
						severity: 'warning',
						line: slotLine,
						message: `Unknown slot "${slotName}" used in preset <${compName}>.`,
						suggestion: `Contract slots: ${contract.slots.join(', ') || 'none'}`
					})
				}
			}
		}
	}

	// 5. Check @deprecated / migrated imports & Zero-Import Katlux violations
	const deprecatedImportLines = new Set<number>()
	const importRegex = /import\s+(type\s+)?(?:\{([^}]+)\}|([a-zA-Z0-9_$]+))\s+from\s+['"]([^'"]+)['"]/g
	let impMatch: RegExpExecArray | null
	while ((impMatch = importRegex.exec(code)) !== null) {
		const isStatementTypeOnly = Boolean(impMatch[1])
		const namedImports = impMatch[2]
		const defaultImport = impMatch[3]
		const importSource = impMatch[4]
		const impOffset = impMatch.index
		const impLine = code.slice(0, impOffset).split('\n').length

		const specifiers: Array<{ sym: string; rawPart: string; isTypeSpec: boolean }> = []
		if (defaultImport) {
			specifiers.push({ sym: defaultImport.trim(), rawPart: defaultImport.trim(), isTypeSpec: isStatementTypeOnly })
		}
		if (namedImports) {
			for (const part of namedImports.split(',')) {
				const trimmedPart = part.trim()
				if (!trimmedPart) continue
				const isInlineType = /^type\s+/.test(trimmedPart)
				const cleanSpec = trimmedPart.replace(/^type\s+/, '')
				const sym = cleanSpec.includes(' as ') ? cleanSpec.split(/\s+as\s+/)[0].trim() : cleanSpec
				specifiers.push({ sym, rawPart: trimmedPart, isTypeSpec: isStatementTypeOnly || isInlineType })
			}
		}

		const autoImportedValueSyms: string[] = []
		const keptNamedParts: string[] = []

		for (const { sym, rawPart, isTypeSpec } of specifiers) {
			if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(sym)) continue

			// Local relative file import check (requires workspace rootDir)
			if (rootDir && hasFile && importSource.startsWith('.')) {
				const fileDir = dirname(resolve(rootDir, args.filePath!))
				const candidates = [
					resolve(fileDir, importSource),
					resolve(fileDir, importSource + '.ts'),
					resolve(fileDir, importSource + '.d.ts'),
					resolve(fileDir, importSource + '/index.ts'),
					resolve(fileDir, importSource + '/index.d.ts')
				]
				for (const cand of candidates) {
					if (!isDescendantOf(rootDir, cand)) continue
					let targetContent: string | null
					try {
						targetContent = safeReadFile(rootDir, relative(rootDir, cand))
					} catch {
						continue
					}
					if (targetContent === null) continue

					const symRegex = new RegExp(
						`(?:export\\s+)?(?:interface|type|class|enum|const|function)\\s+${escapeRegExp(sym)}(?![a-zA-Z0-9_$])`
					)
					const sm = symRegex.exec(targetContent)
					if (sm) {
						const before = targetContent.slice(0, sm.index).trimEnd()
						if (before.endsWith('*/')) {
							const jsdocStart = before.lastIndexOf('/**')
							if (jsdocStart !== -1 && before.indexOf('*/', jsdocStart + 3) === before.length - 2) {
								const jsdoc = before.slice(jsdocStart)
								const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
								if (depMatch) {
									const replacement = depMatch[1]?.trim() || ''
									issues.push({
										severity: 'warning',
										line: impLine,
										message: `[deprecated] symbol "${sym}" is deprecated${replacement ? ` — ${replacement}` : ''}`,
										suggestion: replacement
									})
								}
							}
						}
					}
					break
				}
			} else if (importSource.startsWith('@katlux/')) {
				const isEntrypointPluginImport = /\/(?:vite|vue)$/.test(importSource)
				const depRule = DEPRECATED_KATLUX_COMPONENTS[sym] || DEPRECATED_KATLUX_TYPES[sym]
				if (depRule) {
					deprecatedImportLines.add(impLine)
					issues.push({
						severity: depRule.severity,
						line: impLine,
						message: `[deprecated] symbol "${sym}" is deprecated — ${depRule.suggestion}`,
						suggestion: depRule.suggestion
					})
				} else if (!isTypeSpec && !isEntrypointPluginImport && isAutoImportedKatluxSymbol(sym, isVueFile)) {
					autoImportedValueSyms.push(sym)
					continue
				}
				if (namedImports) {
					keptNamedParts.push(rawPart)
				}
			}
		}

		if (autoImportedValueSyms.length > 0 && importSource.startsWith('@katlux/')) {
			let replacement: string
			if (keptNamedParts.length > 0) {
				const allKeptAreType = keptNamedParts.every(p => /^type\s+/.test(p))
				const cleanedKept = keptNamedParts.map(p => p.replace(/^type\s+/, ''))
				replacement = allKeptAreType
					? `import type { ${cleanedKept.join(', ')} } from '${importSource}'`
					: `import { ${keptNamedParts.join(', ')} } from '${importSource}'`
			} else {
				replacement = `// Remove auto-imported Katlux import (${autoImportedValueSyms.join(', ')} are globally available via Zero-Import)`
			}
			issues.push({
				severity: 'error',
				line: impLine,
				message: `Top-level Katlux import for auto-imported symbol(s) "${autoImportedValueSyms.join(', ')}" violates Zero-Import.`,
				suggestion:
					keptNamedParts.length > 0
						? `Keep only non-auto-imported/type specifiers: ${replacement}`
						: `Remove the import statement; ${autoImportedValueSyms.join(', ')} are auto-imported globally.`,
				replacement
			})
		}
	}

	// 5a. Flag global/unimported deprecated Katlux types/APIs in script or TS files
	const deprecatedTypeEntries = Object.entries(DEPRECATED_KATLUX_TYPES)
	if (deprecatedTypeEntries.length > 0 && (isVueFile || /\.(ts|tsx|js|mjs)$/i.test(normalizedFilePath))) {
		const deprecatedTypeRegex = new RegExp(`\\b(${deprecatedTypeEntries.map(([name]) => escapeRegExp(name)).join('|')})\\b`, 'g')
		lines.forEach((line, index) => {
			const lineNum = index + 1
			if (deprecatedImportLines.has(lineNum)) return
			const trimmed = line.trim()
			if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return
			let tm: RegExpExecArray | null
			deprecatedTypeRegex.lastIndex = 0
			while ((tm = deprecatedTypeRegex.exec(line)) !== null) {
				const sym = tm[1]
				const rule = DEPRECATED_KATLUX_TYPES[sym]
				if (rule) {
					issues.push({
						severity: rule.severity,
						line: lineNum,
						message: `[deprecated] type/API "${sym}" is deprecated — ${rule.suggestion}`,
						suggestion: rule.suggestion
					})
				}
			}
		})
	}

	// 5c. Check deprecated slots configured in migrations manifest
	for (const [compName, slotMap] of Object.entries(DEPRECATED_KATLUX_SLOTS)) {
		if (!code.includes(compName)) continue
		for (const [slotName, slotRule] of Object.entries(slotMap)) {
			const slotPattern = new RegExp(`(?:#|v-slot:|slot=["'])${escapeRegExp(slotName)}(?=[\\s="'():>])`)
			lines.forEach((line, idx) => {
				if (slotPattern.test(line)) {
					issues.push({
						severity: slotRule.severity,
						line: idx + 1,
						message: `[deprecated] slot "#${slotName}" on <${compName}> is deprecated — ${slotRule.suggestion}`,
						suggestion: slotRule.suggestion
					})
				}
			})
		}
	}

	// 5b. Validate static i18n translation keys against workspace locale dictionaries
	const i18nRoot =
		rootDir ??
		(args.cwd
			? (() => {
					try {
						return assertInspectableRoot(args.cwd!)
					} catch {
						return null
					}
				})()
			: null)

	if (i18nRoot && (isVueFile || /\.(ts|js|mjs)$/i.test(normalizedFilePath))) {
		const i18nCalls = extractI18nCalls(normalizedFilePath, code)
		const staticCalls = i18nCalls.filter(c => !c.isDynamic)
		if (staticCalls.length > 0) {
			const i18nSummary = collectWorkspaceLocaleKeysSync(i18nRoot)
			if (i18nSummary.locales.length > 0) {
				for (const call of staticCalls) {
					const locs = i18nSummary.keys.get(call.key) || []
					if (locs.length === 0) {
						issues.push({
							severity: 'warning',
							line: call.line,
							message: `Missing translation key "${call.key}" (not found in locale dictionaries: ${i18nSummary.locales.join(', ')}).`,
							suggestion: `Add "${call.key}" to your locale dictionary files.`
						})
					} else {
						const defined = new Set(locs.map(l => l.locale))
						const missingLocales = i18nSummary.locales.filter(loc => !defined.has(loc))
						if (missingLocales.length > 0) {
							issues.push({
								severity: 'warning',
								line: call.line,
								message: `Translation key "${call.key}" is missing in secondary locale(s): ${missingLocales.join(', ')}.`,
								suggestion: `Add "${call.key}" to ${missingLocales.join(', ')} locale file(s).`
							})
						}
					}
				}
			}
		}
	}

	// 6. Deduplicate & sort issues by line number ascending, then severity
	const seenIssues = new Set<string>()
	const uniqueIssues: IValidationIssue[] = []
	for (const issue of issues) {
		const key = `${issue.line ?? 0}:${issue.severity}:${issue.message}`
		if (!seenIssues.has(key)) {
			seenIssues.add(key)
			uniqueIssues.push(issue)
		}
	}

	uniqueIssues.sort((a, b) => {
		const lineA = a.line ?? 0
		const lineB = b.line ?? 0
		if (lineA !== lineB) return lineA - lineB
		return a.severity.localeCompare(b.severity)
	})

	const result: IValidationResult = {
		valid: uniqueIssues.filter((i) => i.severity === 'error').length === 0,
		issueCount: uniqueIssues.length,
		issues: uniqueIssues
	}

	const isUntrustedWorkspaceDerived = Boolean(args.filePath || rootDir || i18nRoot)
	const untrustedTag = isUntrustedWorkspaceDerived
		? {
				annotations: { audience: ['assistant'] as Array<'user' | 'assistant'> },
				_meta: { untrustedWorkspaceContent: true, contentOrigin: 'workspace' }
			}
		: {}

	if (format === 'compact') {
		const compactText = formatCompactDiagnostics(normalizedFilePath, uniqueIssues)
		return {
			content: [
				{
					type: 'text' as const,
					text: isUntrustedWorkspaceDerived
						? wrapUntrustedWorkspaceContent(compactText)
						: compactText,
					...untrustedTag
				}
			]
		}
	}

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(result, null, 2),
				...untrustedTag
			}
		]
	}
}
