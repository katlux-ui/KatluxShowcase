/**
 * Fast zero-dependency scanner for Vue SFC templates (Pug & HTML) and style blocks.
 * Maps exact line numbers back to the original source file.
 */

import componentsManifest from '../../data/components.manifest.json' with { type: 'json' }
import tokensManifest from '../../data/tokens.manifest.json' with { type: 'json' }
import type {
	IComponentUsageFact,
	IComponentPropUsage,
	IComponentSlotUsage,
	IComponentEventUsage,
	IStyleFact
} from '../types.js'

// Known Katlux component names from manifest
const KATLUX_COMPONENT_NAMES = new Set<string>(Object.keys(componentsManifest))

// Pre-index known props per Katlux component
const KATLUX_COMPONENT_PROPS = new Map<string, Set<string>>()
for (const [compName, def] of Object.entries(componentsManifest as Record<string, { props?: Array<{ name: string }> }>)) {
	const propsSet = new Set<string>()
	if (def.props) {
		for (const p of def.props) {
			for (const part of p.name.split(/[\/,]/)) {
				propsSet.add(part.trim())
			}
		}
	}
	KATLUX_COMPONENT_PROPS.set(compName, propsSet)
}

// Pre-index all valid Katlux tokens from tokens.manifest.json
export const ALL_KNOWN_TOKENS = new Set<string>()
for (const cat of tokensManifest as Array<{ tokens: Array<{ name: string }> }>) {
	for (const token of cat.tokens) {
		ALL_KNOWN_TOKENS.add(token.name)
		if (token.name.startsWith('--k-')) {
			ALL_KNOWN_TOKENS.add('--' + token.name.slice(4))
		} else {
			ALL_KNOWN_TOKENS.add('--k-' + token.name.slice(2))
		}
	}
}

// Deprecated Katlux definitions
export const DEPRECATED_KATLUX_COMPONENTS: Record<string, string> = {
	KOldTable: 'use "KDatatable" instead',
	KLegacyAlert: 'use "KAlert" instead'
}

export const DEPRECATED_KATLUX_PROPS: Record<string, Record<string, string>> = {
	KDatatable: {
		legacySort: 'use "sortBy" instead',
		allowLegacyPagination: 'use "pageSize" instead'
	},
	KGantt: {
		startDate: 'use "startingPoint" instead',
		endDate: 'use "endingPoint" instead'
	}
}

const VUE_BUILTIN_PROPS = new Set([
	'class',
	'id',
	'key',
	'ref',
	'style',
	'v-if',
	'v-for',
	'v-show',
	'v-else',
	'v-else-if',
	'v-slot',
	'v-model',
	'modelValue',
	'v-bind',
	'v-on'
])

const STANDARD_HTML_TAGS = new Set([
	'div', 'span', 'p', 'a', 'b', 'i', 'strong', 'em', 'small', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
	'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th',
	'header', 'footer', 'nav', 'aside', 'section', 'article', 'main', 'form', 'input', 'button',
	'select', 'option', 'optgroup', 'textarea', 'label', 'img', 'svg', 'path', 'circle', 'rect',
	'pre', 'code', 'blockquote', 'hr', 'br', 'canvas', 'video', 'audio', 'iframe', 'template',
	'slot', 'component', 'transition', 'transition-group', 'keep-alive', 'teleport', 'suspense'
])

/**
 * Standard Levenshtein distance for typo detection / "did you mean" suggestions.
 */
function levenshtein(a: string, b: string): number {
	const an = a.length
	const bn = b.length
	if (an === 0) return bn
	if (bn === 0) return an
	const matrix: number[][] = []
	for (let i = 0; i <= bn; i++) matrix[i] = [i]
	for (let j = 0; j <= an; j++) matrix[0][j] = j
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

/**
 * Normalizes a raw tag name (e.g. 'k-datatable', 'LazyKDatatable') to canonical form.
 */
export function normalizeKatluxComponentName(rawName: string): { canonicalName: string; isKatlux: boolean } {
	let clean = rawName
	if (clean.startsWith('lazy-') || clean.startsWith('Lazy-')) {
		clean = clean.slice(5)
	} else if (clean.startsWith('Lazy') && clean.length > 4 && clean[4] === clean[4].toUpperCase()) {
		clean = clean.slice(4)
	}

	// If kebab-case (e.g. k-datatable, k-button)
	if (clean.includes('-')) {
		const pascal = clean
			.split('-')
			.map(part => part.charAt(0).toUpperCase() + part.slice(1))
			.join('')
		if (KATLUX_COMPONENT_NAMES.has(pascal)) {
			return { canonicalName: pascal, isKatlux: true }
		}
		if (pascal.startsWith('K') && pascal.length > 1) {
			return { canonicalName: pascal, isKatlux: true }
		}
		return { canonicalName: pascal, isKatlux: false }
	}

	if (KATLUX_COMPONENT_NAMES.has(clean)) {
		return { canonicalName: clean, isKatlux: true }
	}

	if (clean.startsWith('K') && clean.length > 1 && clean[1] === clean[1].toUpperCase()) {
		return { canonicalName: clean, isKatlux: true }
	}

	return { canonicalName: clean, isKatlux: false }
}

/**
 * Parses raw attribute strings from Pug/HTML into structured props, slots, events, and bindings.
 */
function parseAttributes(
	attrString: string,
	line: number,
	componentName: string,
	isKatlux: boolean
): {
	props: IComponentPropUsage[]
	slots: IComponentSlotUsage[]
	events: IComponentEventUsage[]
	dataProviderBinding?: string
	warnings: string[]
} {
	const props: IComponentPropUsage[] = []
	const slots: IComponentSlotUsage[] = []
	const events: IComponentEventUsage[] = []
	const warnings: string[] = []
	let dataProviderBinding: string | undefined

	// Check if component itself is deprecated
	if (DEPRECATED_KATLUX_COMPONENTS[componentName]) {
		warnings.push(`deprecated: Component "${componentName}" is deprecated — ${DEPRECATED_KATLUX_COMPONENTS[componentName]}`)
	}

	// Match: :prop="...", @event="...", #slot="...", v-model="...", v-model:prop="...", staticProp="...", or booleanProp
	const attrRegex = /(?:^|[\s,])(:?@?#?[a-zA-Z_][a-zA-Z0-9_\-:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s,"'\)}>]+)))?/g
	let match: RegExpExecArray | null

	while ((match = attrRegex.exec(attrString)) !== null) {
		const rawKey = match[1]
		const value = match[2] ?? match[3] ?? match[4]

		if (!rawKey) continue

		// Slot (#cell-status or v-slot:header)
		if (rawKey.startsWith('#') || rawKey.startsWith('v-slot:')) {
			const slotName = rawKey.startsWith('#') ? rawKey.slice(1) : rawKey.replace(/^v-slot:/, '')
			slots.push({ name: slotName, line })
			continue
		}

		// Event (@update:modelValue or v-on:click)
		if (rawKey.startsWith('@') || rawKey.startsWith('v-on:')) {
			const eventName = rawKey.startsWith('@') ? rawKey.slice(1) : rawKey.replace(/^v-on:/, '')
			events.push({ name: eventName, handler: value, line })
			continue
		}

		// Prop or v-model
		const isBound = rawKey.startsWith(':') || rawKey.startsWith('v-bind:') || rawKey.startsWith('v-model')
		let propName = rawKey
		if (propName.startsWith(':')) propName = propName.slice(1)
		else if (propName.startsWith('v-bind:')) propName = propName.replace(/^v-bind:/, '')

		props.push({
			name: propName,
			value,
			isBound,
			line
		})

		// DataProvider binding detection
		if (propName === 'dataProvider' || propName === 'provider') {
			dataProviderBinding = value?.trim().replace(/['"`]/g, '')
		}

		// Unknown prop & deprecation checks for Katlux components
		if (isKatlux) {
			// Check deprecated prop
			const deprecatedMap = DEPRECATED_KATLUX_PROPS[componentName]
			if (deprecatedMap && deprecatedMap[propName]) {
				warnings.push(`deprecated: Prop "${propName}" on <${componentName}> is deprecated — ${deprecatedMap[propName]}`)
			}

			// Check unknown prop
			const knownProps = KATLUX_COMPONENT_PROPS.get(componentName)
			if (knownProps && !VUE_BUILTIN_PROPS.has(propName) && !propName.startsWith('aria-') && !propName.startsWith('data-')) {
				const isExactKnown = knownProps.has(propName) || knownProps.has('v-model / modelValue') && (propName === 'modelValue' || propName === 'v-model')
				if (!isExactKnown) {
					// Check candidate suggestions
					const closest = findClosestCandidate(propName, Array.from(knownProps), 2)
					if (closest && closest !== propName) {
						warnings.push(`unknownProp: ${propName} → did you mean ${closest}?`)
					}
				}
			}
		}
	}

	return { props, slots, events, dataProviderBinding, warnings }
}

const PUG_CONTROL_KEYWORDS = new Set([
	'if', 'else', 'unless', 'each', 'while', 'case', 'when', 'default',
	'block', 'extends', 'include', 'mixin', 'doctype'
])

/**
 * Extracts a quote-aware balanced parenthesized block starting at `openParenIdx` on line `startIdx`.
 */
function extractBalancedPugParens(
	templateLines: string[],
	startIdx: number,
	openParenOffsetInTrimmed: number
): { attrString: string; endIdx: number; trailingText: string } {
	let depth = 0
	let inQuote: string | null = null
	let endIdx = startIdx
	const chunks: string[] = []
	let trailingText = ''

	for (let lineIdx = startIdx; lineIdx < templateLines.length; lineIdx++) {
		const lineStr = lineIdx === startIdx
			? templateLines[lineIdx].trim().slice(openParenOffsetInTrimmed)
			: templateLines[lineIdx]

		let sliceStart = lineIdx === startIdx ? 1 : 0 // skip initial '('
		for (let c = 0; c < lineStr.length; c++) {
			const ch = lineStr[c]
			const prev = c > 0 ? lineStr[c - 1] : ''
			if (inQuote) {
				if (ch === inQuote && prev !== '\\') {
					inQuote = null
				}
				continue
			}
			if (ch === '"' || ch === "'" || ch === '`') {
				inQuote = ch
				continue
			}
			if (ch === '(') {
				depth++
			} else if (ch === ')') {
				depth--
				if (depth === 0) {
					chunks.push(lineStr.slice(sliceStart, c))
					endIdx = lineIdx
					trailingText = lineStr.slice(c + 1)
					return { attrString: chunks.join('\n'), endIdx, trailingText }
				}
			}
		}
		chunks.push(lineStr.slice(sliceStart))
		endIdx = lineIdx
	}

	return { attrString: chunks.join('\n'), endIdx, trailingText }
}

/**
 * Parses Pug template section.
 */
function parsePugTemplate(
	templateLines: string[],
	startLineOffset: number
): {
	componentUsages: IComponentUsageFact[]
	templateClasses: Set<string>
	declaredSlots: Set<string>
} {
	const componentUsages: IComponentUsageFact[] = []
	const templateClasses = new Set<string>()
	const declaredSlots = new Set<string>()

	// Stack to track indentation hierarchy: Array<{ indent: number; usage: IComponentUsageFact }>
	const parentStack: Array<{ indent: number; usage: IComponentUsageFact }> = []
	let blockTextIndent: number | null = null

	for (let i = 0; i < templateLines.length; i++) {
		const rawLine = templateLines[i]
		const currentLineNum = startLineOffset + i
		const trimmed = rawLine.trim()
		if (!trimmed) continue

		// Measure indentation
		const leadingWhitespace = rawLine.match(/^(\s*)/)?.[1] || ''
		const indent = leadingWhitespace.replace(/\t/g, '  ').length

		// Skip literal text lines inside Pug block-text nodes (e.g. `pre.`, `script.`, `style.`)
		if (blockTextIndent !== null) {
			if (indent > blockTextIndent) continue
			blockTextIndent = null
		}

		if (
			trimmed.startsWith('//-') ||
			trimmed.startsWith('//') ||
			trimmed.startsWith('|') ||
			trimmed.startsWith('- ') ||
			trimmed.startsWith('= ') ||
			trimmed.startsWith('!= ') ||
			trimmed.startsWith('+')
		) {
			continue
		}

		// Maintain parent stack based on indent
		while (parentStack.length > 0 && parentStack[parentStack.length - 1].indent >= indent) {
			parentStack.pop()
		}
		const currentParentEntry = parentStack.length > 0 ? parentStack[parentStack.length - 1] : undefined
		const currentParent = currentParentEntry?.usage.name

		// Match Pug tag + optional .class / #id chain at the start of the line
		const headMatch = trimmed.match(/^([a-zA-Z_][a-zA-Z0-9_-]*)?((?:[.#][a-zA-Z0-9_-]+)*)/)
		if (!headMatch || (!headMatch[1] && !headMatch[2])) continue

		const rawTagName = headMatch[1] || 'div'
		const classIdChain = headMatch[2] || ''

		if (PUG_CONTROL_KEYWORDS.has(rawTagName) || rawTagName.startsWith('v-')) {
			continue
		}

		// Extract CSS classes from the tag's selector chain (.class-name)
		const classMatches = classIdChain.match(/\.([a-zA-Z0-9_-]+)/g)
		if (classMatches) {
			for (const cm of classMatches) {
				templateClasses.add(cm.slice(1))
			}
		}

		let attrString = ''
		let endLineNum = currentLineNum
		const afterSelectorIdx = headMatch[0].length
		const restOfHead = trimmed.slice(afterSelectorIdx)

		if (restOfHead.startsWith('(')) {
			const balanced = extractBalancedPugParens(templateLines, i, afterSelectorIdx)
			attrString = balanced.attrString
			endLineNum = startLineOffset + balanced.endIdx
			i = balanced.endIdx
			if (balanced.trailingText.trim() === '.') {
				blockTextIndent = indent
			}
		} else if (restOfHead === '.') {
			blockTextIndent = indent
		}

		// Also extract static class="..." inside attributes if present
		const attrClassMatch = attrString.match(/(?:^|\s)class=["']([^"']+)["']/)
		if (attrClassMatch) {
			for (const cls of attrClassMatch[1].split(/\s+/)) {
				if (cls.trim()) templateClasses.add(cls.trim())
			}
		}

		// Pug template slot: template(#header) or template(v-slot:header)
		if (rawTagName === 'template' && attrString && currentParentEntry) {
			const slotAttrs = parseAttributes(attrString, currentLineNum, 'template', false)
			if (slotAttrs.slots.length > 0) {
				currentParentEntry.usage.slots.push(...slotAttrs.slots)
			}
			continue
		}

		// Declared component slot: slot or slot(name="header")
		if (rawTagName === 'slot') {
			const slotNameMatch = attrString.match(/(?:^|[\s,])name\s*=\s*["']([^"']+)["']/)
			if (slotNameMatch) {
				declaredSlots.add(slotNameMatch[1])
			} else if (!/(?:^|[\s,]):name\s*=/.test(attrString)) {
				declaredSlots.add('default')
			}
			continue
		}

		const isStandardHtml = STANDARD_HTML_TAGS.has(rawTagName.toLowerCase())
		const { canonicalName, isKatlux } = normalizeKatluxComponentName(rawTagName)
		const isPascalCustom = !isKatlux && !isStandardHtml && /^[A-Z][a-zA-Z0-9]+$/.test(rawTagName)
		const isKebabCustom = !isKatlux && !isStandardHtml && rawTagName.includes('-')

		if (isKatlux || isPascalCustom || isKebabCustom) {
			const parsed = parseAttributes(attrString, currentLineNum, canonicalName, isKatlux)
			const usage: IComponentUsageFact = {
				name: canonicalName,
				rawName: rawTagName,
				isKatlux,
				lineStart: currentLineNum,
				lineEnd: endLineNum,
				props: parsed.props,
				slots: parsed.slots,
				events: parsed.events,
				dataProviderBinding: parsed.dataProviderBinding,
				parentComponent: currentParent,
				warnings: parsed.warnings.length > 0 ? parsed.warnings : undefined
			}
			componentUsages.push(usage)
			parentStack.push({ indent, usage })
		}
	}

	return { componentUsages, templateClasses, declaredSlots }
}

/**
 * Parses standard HTML template section.
 */
function parseHtmlTemplate(
	templateContent: string,
	startLineOffset: number
): {
	componentUsages: IComponentUsageFact[]
	templateClasses: Set<string>
	declaredSlots: Set<string>
} {
	const componentUsages: IComponentUsageFact[] = []
	const templateClasses = new Set<string>()
	const declaredSlots = new Set<string>()

	// Extract class="..." or :class="..."
	const classRegex = /(?:^|\s):?class=["']([^"']+)["']/g
	let classMatch: RegExpExecArray | null
	while ((classMatch = classRegex.exec(templateContent)) !== null) {
		for (const cls of classMatch[1].split(/\s+/)) {
			if (cls.trim()) templateClasses.add(cls.trim())
		}
	}

	// Match opening tags (quote-aware so '>' inside attribute values does not truncate the tag)
	const tagRegex = /<([a-zA-Z0-9_-]+)((?:[^>"']|"[^"]*"|'[^']*')*)>/g
	let match: RegExpExecArray | null

	while ((match = tagRegex.exec(templateContent)) !== null) {
		const rawTagName = match[1]
		if (rawTagName.startsWith('/')) continue

		if (rawTagName.toLowerCase() === 'slot') {
			const attrString = match[2] || ''
			const slotNameMatch = attrString.match(/(?:^|\s)name\s*=\s*["']([^"']+)["']/)
			if (slotNameMatch) {
				declaredSlots.add(slotNameMatch[1])
			} else if (!/(?:^|\s):name\s*=/.test(attrString)) {
				declaredSlots.add('default')
			}
			continue
		}

		const isStandardHtml = STANDARD_HTML_TAGS.has(rawTagName.toLowerCase())
		const { canonicalName, isKatlux } = normalizeKatluxComponentName(rawTagName)
		const isPascalCustom = !isKatlux && !isStandardHtml && /^[A-Z][a-zA-Z0-9]+$/.test(rawTagName)
		const isKebabCustom = !isKatlux && !isStandardHtml && rawTagName.includes('-')

		if (isKatlux || isPascalCustom || isKebabCustom) {
			// Calculate line numbers from offset
			const prefix = templateContent.slice(0, match.index)
			const lineStart = startLineOffset + prefix.split('\n').length - 1
			const lineEnd = lineStart + match[0].split('\n').length - 1
			const attrString = match[2] || ''
			const parsed = parseAttributes(attrString, lineStart, canonicalName, isKatlux)

			componentUsages.push({
				name: canonicalName,
				rawName: rawTagName,
				isKatlux,
				lineStart,
				lineEnd,
				props: parsed.props,
				slots: parsed.slots,
				events: parsed.events,
				dataProviderBinding: parsed.dataProviderBinding,
				warnings: parsed.warnings.length > 0 ? parsed.warnings : undefined
			})
		}
	}

	return { componentUsages, templateClasses, declaredSlots }
}

/**
 * Analyzes .vue SFC components, templates, and style blocks.
 */
export function analyzeVueComponent(
	relPath: string,
	content: string
): {
	componentUsages: IComponentUsageFact[]
	katluxComponents: string[]
	customComponents: string[]
	declaredProps?: string[]
	declaredEmits?: string[]
	declaredSlots?: string[]
	styles: IStyleFact
	styleBlocks: IStyleFact[]
} {
	const allComponentUsages: IComponentUsageFact[] = []
	const katluxComponentsSet = new Set<string>()
	const customComponentsSet = new Set<string>()
	const declaredSlotsSet = new Set<string>()
	const allClasses = new Set<string>()
	const allTokens = new Set<string>()
	const styleBlocks: IStyleFact[] = []

	// 1. Parse template block
	const templateMatch = content.match(/<template([\s\S]*?)>([\s\S]*?)<\/template>/)
	if (templateMatch) {
		const templateAttrs = templateMatch[1]
		const templateBody = templateMatch[2]
		const isPug = /lang=["']pug["']/.test(templateAttrs)

		const contentBeforeTemplate = content.slice(0, templateMatch.index! + `<template${templateAttrs}>`.length)
		const startLine = contentBeforeTemplate.split('\n').length

		if (isPug) {
			const pugResult = parsePugTemplate(templateBody.split('\n'), startLine)
			allComponentUsages.push(...pugResult.componentUsages)
			for (const c of pugResult.templateClasses) allClasses.add(c)
			for (const s of pugResult.declaredSlots) declaredSlotsSet.add(s)
		} else {
			const htmlResult = parseHtmlTemplate(templateBody, startLine)
			allComponentUsages.push(...htmlResult.componentUsages)
			for (const c of htmlResult.templateClasses) allClasses.add(c)
			for (const s of htmlResult.declaredSlots) declaredSlotsSet.add(s)
		}
	}

	// 2. Parse style blocks
	const styleRegex = /<style([\s\S]*?)>([\s\S]*?)<\/style>/g
	let styleMatch: RegExpExecArray | null

	while ((styleMatch = styleRegex.exec(content)) !== null) {
		const styleAttrs = styleMatch[1]
		const styleBody = styleMatch[2]
		const isScoped = /scoped/.test(styleAttrs)
		const langMatch = styleAttrs.match(/lang=["']([^"']+)["']/)
		const lang = langMatch ? langMatch[1] : 'css'

		const startOffset = styleMatch.index
		const lineStart = content.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + styleMatch[0].split('\n').length - 1

		const blockClasses = new Set<string>()
		const blockTokens = new Set<string>()
		const importedFiles: string[] = []

		// Extract CSS classes (.my-class)
		const classRegex = /\.([a-zA-Z0-9_\-]+)\s*[\{,:]/g
		let cm: RegExpExecArray | null
		while ((cm = classRegex.exec(styleBody)) !== null) {
			blockClasses.add(cm[1])
			allClasses.add(cm[1])
		}

		// Extract CSS tokens (--k-*)
		const tokenRegex = /--k-[a-zA-Z0-9_\-]+/g
		let tm: RegExpExecArray | null
		while ((tm = tokenRegex.exec(styleBody)) !== null) {
			blockTokens.add(tm[0])
			allTokens.add(tm[0])
		}

		// Extract @import / @use
		const importRegex = /@(?:import|use)\s+['"]([^'"]+)['"]/g
		let im: RegExpExecArray | null
		while ((im = importRegex.exec(styleBody)) !== null) {
			importedFiles.push(im[1])
		}

		styleBlocks.push({
			lineStart,
			lineEnd,
			scoped: isScoped,
			lang,
			classes: Array.from(blockClasses),
			tokens: Array.from(blockTokens),
			importedFiles: importedFiles.length > 0 ? importedFiles : undefined
		})
	}

	// Also extract tokens from template body
	const globalTokenRegex = /--k-[a-zA-Z0-9_\-]+/g
	let gtm: RegExpExecArray | null
	while ((gtm = globalTokenRegex.exec(content)) !== null) {
		allTokens.add(gtm[0])
	}

	// Aggregate Katlux vs Custom component lists
	for (const usage of allComponentUsages) {
		if (usage.isKatlux) {
			katluxComponentsSet.add(usage.name)
		} else {
			customComponentsSet.add(usage.name)
		}
	}

	const declaredProps: string[] = []
	const declaredEmits: string[] = []

	// 3. Parse script block for defineProps and defineEmits
	const scriptMatch = content.match(/<script([\s\S]*?)>([\s\S]*?)<\/script>/)
	if (scriptMatch) {
		const scriptContent = scriptMatch[2]

		// defineProps<{ ... }>()
		const tsPropsMatch = scriptContent.match(/defineProps\s*<\s*\{([\s\S]*?)\}\s*>/)
		if (tsPropsMatch) {
			const propLines = tsPropsMatch[1].split('\n')
			for (const line of propLines) {
				const m = line.trim().match(/^([a-zA-Z0-9_$]+)\??\s*:/)
				if (m) declaredProps.push(m[1])
			}
		} else {
			// defineProps([ ... ])
			const arrPropsMatch = scriptContent.match(/defineProps\s*\(\s*\[([\s\S]*?)\]\s*\)/)
			if (arrPropsMatch) {
				const pRegex = /['"]([^'"]+)['"]/g
				let pm: RegExpExecArray | null
				while ((pm = pRegex.exec(arrPropsMatch[1])) !== null) {
					declaredProps.push(pm[1])
				}
			}
		}

		// defineEmits<{ ... }>() or defineEmits([ ... ])
		const tsEmitsMatch = scriptContent.match(/defineEmits\s*<\s*\{([\s\S]*?)\}\s*>/)
		if (tsEmitsMatch) {
			const eRegex = /(?:['"]([a-zA-Z0-9_:-]+)['"]|\(\s*e\s*:\s*['"]([a-zA-Z0-9_:-]+)['"])/g
			let em: RegExpExecArray | null
			while ((em = eRegex.exec(tsEmitsMatch[1])) !== null) {
				const emitName = em[1] || em[2]
				if (emitName && !declaredEmits.includes(emitName)) declaredEmits.push(emitName)
			}
		} else {
			const arrEmitsMatch = scriptContent.match(/defineEmits\s*\(\s*\[([\s\S]*?)\]\s*\)/)
			if (arrEmitsMatch) {
				const eRegex = /['"]([^'"]+)['"]/g
				let em: RegExpExecArray | null
				while ((em = eRegex.exec(arrEmitsMatch[1])) !== null) {
					if (!declaredEmits.includes(em[1])) declaredEmits.push(em[1])
				}
			}
		}
		// defineSlots<{ ... }>()
		const tsSlotsMatch = scriptContent.match(/defineSlots\s*<\s*\{([\s\S]*?)\}\s*>/)
		if (tsSlotsMatch) {
			const sRegex = /(?:^|\n)\s*(?:['"]([a-zA-Z0-9_:-]+)['"]|([a-zA-Z0-9_$]+))\s*\??\s*\(/g
			let sm: RegExpExecArray | null
			while ((sm = sRegex.exec(tsSlotsMatch[1])) !== null) {
				const slotName = sm[1] || sm[2]
				if (slotName) declaredSlotsSet.add(slotName)
			}
		}
	}

	return {
		componentUsages: allComponentUsages,
		katluxComponents: Array.from(katluxComponentsSet),
		customComponents: Array.from(customComponentsSet),
		declaredProps,
		declaredEmits,
		declaredSlots: Array.from(declaredSlotsSet),
		styles: {
			classes: Array.from(allClasses),
			tokens: Array.from(allTokens)
		},
		styleBlocks
	}
}
