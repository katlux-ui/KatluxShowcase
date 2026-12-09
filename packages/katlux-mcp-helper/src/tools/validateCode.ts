import { z } from 'zod'
import { resolve, relative, extname, dirname, basename } from 'node:path'
import type {
	IValidationIssue,
	IValidationResult,
	IComponentDefinition,
	IMcpToolResult,
	IValidateCodeArgs
} from '../types/index.js'
import componentsData from '../data/components.manifest.json' with { type: 'json' }
import presetContractsData from '../data/preset-contracts.manifest.json' with { type: 'json' }
import tokensData from '../data/tokens.manifest.json' with { type: 'json' }
import {
	assertInspectableRoot,
	isDescendantOf,
	safeReadFile,
	resolveExternalTypeDeclaration,
	escapeRegExp,
	extractI18nCalls,
	collectWorkspaceLocaleKeysSync,
	wrapUntrustedWorkspaceContent
} from '@katlux/mcp-core'
import type { IPresetContract } from './scaffoldPresetComponent.js'

export const validateCodeSchema = {
	code: z.string().optional().describe('Pug template or Vue single-file component code to validate (mutually exclusive with filePath)'),
	filePath: z.string().optional().describe('Relative path to a file within the workspace to validate (mutually exclusive with code)'),
	cwd: z.string().optional().describe('Root directory of the workspace (defaults to process.cwd())'),
	format: z.enum(['compact', 'json']).optional().describe('Output format: "compact" (default for filePath) or "json" (default for raw code)')
}

/**
 * Known deprecated Katlux props, tokens, components, and replacements.
 */
const DEPRECATED_KATLUX_PROPS: Record<string, Record<string, string>> = {
	KDatatable: {
		legacySort: 'use "sortBy" instead',
		allowLegacyPagination: 'use "pageSize" instead'
	},
	KGantt: {
		startDate: 'use "startingPoint" instead',
		endDate: 'use "endingPoint" instead'
	}
}

const DEPRECATED_KATLUX_TOKENS: Record<string, string> = {
	'--k-legacy-primary': 'use "--primary-500" instead',
	'--k-legacy-bg': 'use "--background-color" instead'
}

const DEPRECATED_KATLUX_COMPONENTS: Record<string, string> = {
	KOldTable: 'use "KDatatable" instead',
	KLegacyAlert: 'use "KAlert" instead'
}

/**
 * Pre-index all known tokens from tokens.manifest.json.
 * Supports both --k-* and --* canonical forms.
 */
const allKnownTokens = new Set<string>()
for (const cat of tokensData as Array<{ tokens: Array<{ name: string }> }>) {
	for (const token of cat.tokens) {
		allKnownTokens.add(token.name)
		if (token.name.startsWith('--k-')) {
			allKnownTokens.add('--' + token.name.slice(4))
		} else {
			allKnownTokens.add('--k-' + token.name.slice(2))
		}
	}
}

/**
 * Standard Levenshtein distance for typo detection / "did you mean" suggestions.
 */
function levenshtein(a: string, b: string): number {
	const an = a.length
	const bn = b.length
	if (an === 0) return bn
	if (bn === 0) return an
	const matrix: number[][] = []
	for (let i = 0; i <= bn; i++) {
		matrix[i] = [i]
	}
	for (let j = 0; j <= an; j++) {
		matrix[0][j] = j
	}
	for (let i = 1; i <= bn; i++) {
		for (let j = 1; j <= an; j++) {
			if (b.charAt(i - 1) === a.charAt(j - 1)) {
				matrix[i][j] = matrix[i - 1][j - 1]
			} else {
				matrix[i][j] = Math.min(
					matrix[i - 1][j - 1] + 1,
					matrix[i][j - 1] + 1,
					matrix[i - 1][j] + 1
				)
			}
		}
	}
	return matrix[bn][an]
}

function findClosestCandidate(target: string, candidates: string[], maxDist: number = 2): string | null {
	let closest: string | null = null
	let minDist = Infinity
	const targetLower = target.toLowerCase()

	for (const candidate of candidates) {
		if (candidate.toLowerCase() === targetLower) {
			return candidate
		}
		const dist = levenshtein(target, candidate)
		if (dist < minDist && dist <= maxDist) {
			minDist = dist
			closest = candidate
		}
	}
	return closest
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
	lines.forEach((line, index) => {
		const lineNum = index + 1
		const trimmed = line.trim()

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

		// Rule B: Prohibit hardcoded hex colors (skip in css-variables.scss where tokens are defined)
		if (!isCssVariablesFile) {
			const hexMatch = trimmed.match(/#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/)
			if (hexMatch && !trimmed.startsWith('//') && !trimmed.startsWith('/*')) {
				issues.push({
					severity: 'warning',
					line: lineNum,
					message: `Hardcoded hex color "${hexMatch[0]}" detected. Katlux components must use design tokens.`,
					suggestion:
						'Replace with CSS variable, e.g. "var(--primary-500)", "var(--surface-ground)", or "var(--text-color)".'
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
					suggestion: 'Bind an ADataProvider instance using ":dataProvider="myProvider"".'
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
			if (!block.includes(':dataProvider') && !block.includes(':data')) {
				issues.push({
					severity: 'error',
					line: lineNum,
					message: 'KTree is missing required prop ":dataProvider".',
					suggestion: 'Bind a CTreeClientDataProvider instance using ":dataProvider="treeProvider"".'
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
			const propTokens = strippedProps.match(/(?:[:@v-]?[a-zA-Z0-9_-]+)(?=\s*=|[\s,)]|$)/g) || []
			for (const rawToken of propTokens) {
				if (rawToken.startsWith('@')) continue
				const cleanProp = rawToken.replace(/^[:]/, '').replace(/^v-bind:/, '')
				if (cleanProp.startsWith('aria-') || cleanProp.startsWith('data-')) continue

				const camelProp = cleanProp.replace(/-([a-z])/g, (_, g) => g.toUpperCase())

				// Deprecated prop check
				const depMsg =
					DEPRECATED_KATLUX_PROPS[compName]?.[cleanProp] ||
					DEPRECATED_KATLUX_PROPS[compName]?.[camelProp]
				if (depMsg) {
					issues.push({
						severity: 'warning',
						line: propLineNum,
						message: `[deprecated] prop "${cleanProp}" is deprecated — ${depMsg}`,
						suggestion: depMsg
					})
					continue
				}

				const isKnown = knownProps.has(cleanProp) || knownProps.has(camelProp)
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
			const pugTagMatch = trimmed.match(/^(?:[\w-]+\s*=\s*)?(K[A-Z][a-zA-Z0-9]+)\b(?:\((.*)\))?/)
			if (pugTagMatch) {
				const compName = pugTagMatch[1]
				const propsString = pugTagMatch[2]

				// Check deprecated component
				if (DEPRECATED_KATLUX_COMPONENTS[compName]) {
					issues.push({
						severity: 'warning',
						line: lineNum,
						message: `[deprecated] component <${compName}> is deprecated — ${DEPRECATED_KATLUX_COMPONENTS[compName]}`,
						suggestion: DEPRECATED_KATLUX_COMPONENTS[compName]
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

		// Rule E2: CSS Custom Properties (--k-*) validation
		const tokenMatches = trimmed.match(/--k-[a-zA-Z0-9-_]+/g)
		if (tokenMatches) {
			for (const token of tokenMatches) {
				// Deprecated token check
				if (DEPRECATED_KATLUX_TOKENS[token]) {
					issues.push({
						severity: 'warning',
						line: lineNum,
						message: `[deprecated] token "${token}" is deprecated — ${DEPRECATED_KATLUX_TOKENS[token]}`,
						suggestion: DEPRECATED_KATLUX_TOKENS[token]
					})
					continue
				}

				// Validate against tokens.manifest.json in stylesheets or scoped styles
				if ((isPresetStyle || isVueFile) && !allKnownTokens.has(token)) {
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
		const htmlTagRegex = /<((?:K[A-Z][a-zA-Z0-9]+)|(?:k-[a-z0-9-]+))\b([^>]*)>/g
		let match: RegExpExecArray | null
		while ((match = htmlTagRegex.exec(code)) !== null) {
			const rawCompName = match[1]
			const attributesStr = match[2]
			const tagOffset = match.index
			const tagLine = code.slice(0, tagOffset).split('\n').length

			const compName = rawCompName.startsWith('k-')
				? 'K' + rawCompName.slice(2).replace(/-([a-z0-9])/g, (_, g) => g.toUpperCase())
				: rawCompName

			if (DEPRECATED_KATLUX_COMPONENTS[compName]) {
				issues.push({
					severity: 'warning',
					line: tagLine,
					message: `[deprecated] component <${compName}> is deprecated — ${DEPRECATED_KATLUX_COMPONENTS[compName]}`,
					suggestion: DEPRECATED_KATLUX_COMPONENTS[compName]
				})
			}

			const compDef = components[compName]
			if (compDef) {
				const candidateNames = getCleanCandidateProps(compDef)
				const knownProps = new Set([
					...candidateNames,
					...VUE_BUILTIN_PROPS
				])

				const attrRegex = /([:@v-]?[a-zA-Z0-9_-]+)(?:=(?:"[^"]*"|'[^']*'|{[^}]*}|[^\s>]+))?/g
				let attrMatch: RegExpExecArray | null
				while ((attrMatch = attrRegex.exec(attributesStr)) !== null) {
					const rawToken = attrMatch[1]
					if (rawToken.startsWith('@')) continue
					const cleanProp = rawToken.replace(/^[:]/, '').replace(/^v-bind:/, '')
					if (cleanProp.startsWith('aria-') || cleanProp.startsWith('data-')) continue

					const camelProp = cleanProp.replace(/-([a-z])/g, (_, g) => g.toUpperCase())

					// Determine line number of this attribute
					const attrOffset = tagOffset + match[0].indexOf(rawToken)
					const attrLine = code.slice(0, attrOffset).split('\n').length

					// Check deprecation
					const depMsg =
						DEPRECATED_KATLUX_PROPS[compName]?.[cleanProp] ||
						DEPRECATED_KATLUX_PROPS[compName]?.[camelProp]
					if (depMsg) {
						issues.push({
							severity: 'warning',
							line: attrLine,
							message: `[deprecated] prop "${cleanProp}" is deprecated — ${depMsg}`,
							suggestion: depMsg
						})
						continue
					}

					const isKnown = knownProps.has(cleanProp) || knownProps.has(camelProp)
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
				const scriptStartLine = code.slice(0, scriptStartOffset).split('\n').length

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

	// 5. Check @deprecated imports (from project or node_modules .d.ts)
	if (rootDir && hasFile) {
		const importRegex = /import\s+(?:type\s+)?(?:\{([^}]+)\}|([a-zA-Z0-9_$]+))\s+from\s+['"]([^'"]+)['"]/g
		let impMatch: RegExpExecArray | null
		while ((impMatch = importRegex.exec(code)) !== null) {
			const namedImports = impMatch[1]
			const defaultImport = impMatch[2]
			const importSource = impMatch[3]
			const impOffset = impMatch.index
			const impLine = code.slice(0, impOffset).split('\n').length

			const symbols: string[] = []
			if (defaultImport) symbols.push(defaultImport.trim())
			if (namedImports) {
				for (const part of namedImports.split(',')) {
					const trimmedPart = part.trim()
					if (!trimmedPart) continue
					const sym = trimmedPart.includes(' as ') ? trimmedPart.split(/\s+as\s+/)[0].trim() : trimmedPart
					symbols.push(sym)
				}
			}

			for (const sym of symbols) {
				if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(sym)) continue

				// Local relative file import check
				if (importSource.startsWith('.')) {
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
						let targetContent: string | null = null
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
				} else {
					// External package declaration check
					const decl = resolveExternalTypeDeclaration(rootDir, importSource, sym)
					if (decl && decl.deprecated) {
						const replacement = typeof decl.deprecated === 'string' ? decl.deprecated : ''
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
