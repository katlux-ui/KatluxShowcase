/**
 * Fast zero-dependency generic scanner for Vue SFC templates (Pug & HTML) and style blocks.
 * Katlux-agnostic: extracts component usages, props, slots, events, declaredProps/Emits/Slots,
 * CSS classes, and CSS custom properties without referencing Katlux manifests.
 */

import { extractSfcSections } from './sfcSections.js'
import {
	analyzeStyleContent,
	buildStyleLineStarts,
	extractDynamicClassNames,
	extractVarTokenUsages,
	styleLineAtOffset
} from './styleAnalyzer.js'
import type {
	IComponentUsageFact,
	IComponentPropUsage,
	IComponentSlotUsage,
	IComponentEventUsage,
	IStyleFact,
	IStyleSymbolLocation
} from '@katlux/mcp-core/types'

const STANDARD_HTML_TAGS = new Set([
	'div', 'span', 'p', 'a', 'b', 'i', 'strong', 'em', 'small', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
	'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th',
	'header', 'footer', 'nav', 'aside', 'section', 'article', 'main', 'form', 'input', 'button',
	'select', 'option', 'optgroup', 'textarea', 'label', 'img', 'svg', 'path', 'circle', 'rect',
	'pre', 'code', 'blockquote', 'hr', 'br', 'canvas', 'video', 'audio', 'iframe', 'template',
	'slot', 'component', 'transition', 'transition-group', 'keep-alive', 'teleport', 'suspense'
])

/**
 * Normalizes a raw component tag name (e.g. 'my-card', 'LazyMyCard') to PascalCase.
 */
export function normalizeComponentTagName(rawName: string): string {
	let clean = rawName
	if (clean.startsWith('lazy-') || clean.startsWith('Lazy-')) {
		clean = clean.slice(5)
	} else if (clean.startsWith('Lazy') && clean.length > 4 && clean[4] === clean[4].toUpperCase()) {
		clean = clean.slice(4)
	}

	if (clean.includes('-')) {
		return clean
			.split('-')
			.map(part => part.charAt(0).toUpperCase() + part.slice(1))
			.join('')
	}

	return clean
}

function parseAttributes(attrString: string, line: number): {
	props: IComponentPropUsage[]
	slots: IComponentSlotUsage[]
	events: IComponentEventUsage[]
	dataProviderBinding?: string
} {
	const props: IComponentPropUsage[] = []
	const slots: IComponentSlotUsage[] = []
	const events: IComponentEventUsage[] = []
	let dataProviderBinding: string | undefined

	const attrRegex = /(?:^|[\s,])(:?@?#?[a-zA-Z_][a-zA-Z0-9_\-:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s,"'{}()>]+)))?/g
	let match: RegExpExecArray | null

	while ((match = attrRegex.exec(attrString)) !== null) {
		const rawKey = match[1]
		const value = match[2] ?? match[3] ?? match[4]
		if (!rawKey) continue

		if (rawKey.startsWith('#') || rawKey.startsWith('v-slot:')) {
			const slotName = rawKey.startsWith('#') ? rawKey.slice(1) : rawKey.replace(/^v-slot:/, '')
			slots.push({ name: slotName, line })
			continue
		}

		if (rawKey.startsWith('@') || rawKey.startsWith('v-on:')) {
			const eventName = rawKey.startsWith('@') ? rawKey.slice(1) : rawKey.replace(/^v-on:/, '')
			events.push({ name: eventName, handler: value, line })
			continue
		}

		const isBound = rawKey.startsWith(':') || rawKey.startsWith('v-bind:') || rawKey.startsWith('v-model')
		let propName = rawKey
		if (propName.startsWith(':')) propName = propName.slice(1)
		else if (propName.startsWith('v-bind:')) propName = propName.replace(/^v-bind:/, '')

		props.push({ name: propName, value, isBound, line })

		if (propName === 'dataProvider' || propName === 'provider') {
			dataProviderBinding = value?.trim().replace(/['"`]/g, '')
		}
	}

	return { props, slots, events, dataProviderBinding }
}

const PUG_CONTROL_KEYWORDS = new Set([
	'if', 'else', 'unless', 'each', 'while', 'case', 'when', 'default',
	'block', 'extends', 'include', 'mixin', 'doctype'
])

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

		const sliceStart = lineIdx === startIdx ? 1 : 0
		for (let c = 0; c < lineStr.length; c++) {
			const ch = lineStr[c]
			const prev = c > 0 ? lineStr[c - 1] : ''
			if (inQuote) {
				if (ch === inQuote && prev !== '\\') inQuote = null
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

function dedupeStyleLocations(locs: IStyleSymbolLocation[]): IStyleSymbolLocation[] {
	const seen = new Set<string>()
	const out: IStyleSymbolLocation[] = []
	for (const loc of locs) {
		const key = `${loc.name}:${loc.line}:${loc.scoped ? '1' : '0'}:${loc.isDeepOrGlobal ? '1' : '0'}`
		if (seen.has(key)) continue
		seen.add(key)
		out.push(loc)
	}
	return out
}

function parsePugTemplate(
	templateLines: string[],
	startLineOffset: number
): {
	componentUsages: IComponentUsageFact[]
	templateClasses: Set<string>
	templateClassLocations: IStyleSymbolLocation[]
	declaredSlots: Set<string>
} {
	const componentUsages: IComponentUsageFact[] = []
	const templateClasses = new Set<string>()
	const templateClassLocations: IStyleSymbolLocation[] = []
	const declaredSlots = new Set<string>()
	const parentStack: Array<{ indent: number; usage: IComponentUsageFact }> = []
	let blockTextIndent: number | null = null

	for (let i = 0; i < templateLines.length; i++) {
		const rawLine = templateLines[i]
		const currentLineNum = startLineOffset + i
		const trimmed = rawLine.trim()
		if (!trimmed) continue

		const leadingWhitespace = rawLine.match(/^(\s*)/)?.[1] || ''
		const indent = leadingWhitespace.replace(/\t/g, '  ').length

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

		while (parentStack.length > 0 && parentStack[parentStack.length - 1].indent >= indent) {
			parentStack.pop()
		}
		const currentParentEntry = parentStack.length > 0 ? parentStack[parentStack.length - 1] : undefined
		const currentParent = currentParentEntry?.usage.name

		const headMatch = trimmed.match(/^([a-zA-Z_][a-zA-Z0-9_-]*)?((?:[.#][a-zA-Z0-9_-]+)*)/)
		if (!headMatch || (!headMatch[1] && !headMatch[2])) continue

		const rawTagName = headMatch[1] || 'div'
		const classIdChain = headMatch[2] || ''

		if (PUG_CONTROL_KEYWORDS.has(rawTagName) || rawTagName.startsWith('v-')) {
			continue
		}

		const classMatches = classIdChain.match(/\.([a-zA-Z0-9_-]+)/g)
		if (classMatches) {
			for (const cm of classMatches) {
				const cls = cm.slice(1)
				templateClasses.add(cls)
				templateClassLocations.push({ name: cls, line: currentLineNum })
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

		const staticClassRe = /(?:^|[\s,])class=(?:"([^"]*)"|'([^']*)')/g
		let scm: RegExpExecArray | null
		while ((scm = staticClassRe.exec(attrString)) !== null) {
			const val = scm[1] ?? scm[2] ?? ''
			for (const cls of val.split(/\s+/)) {
				const trimmedCls = cls.trim()
				if (trimmedCls) {
					templateClasses.add(trimmedCls)
					templateClassLocations.push({ name: trimmedCls, line: currentLineNum })
				}
			}
		}
		const dynamicClassRe = /(?:^|[\s,])(?::class|v-bind:class)=(?:"([^"]*)"|'([^']*)')/g
		let dcm: RegExpExecArray | null
		while ((dcm = dynamicClassRe.exec(attrString)) !== null) {
			const expr = dcm[1] ?? dcm[2] ?? ''
			for (const cls of extractDynamicClassNames(expr)) {
				templateClasses.add(cls)
				templateClassLocations.push({ name: cls, line: currentLineNum })
			}
		}

		if (rawTagName === 'template' && attrString && currentParentEntry) {
			const slotAttrs = parseAttributes(attrString, currentLineNum)
			if (slotAttrs.slots.length > 0) {
				currentParentEntry.usage.slots.push(...slotAttrs.slots)
			}
			continue
		}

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
		const canonicalName = normalizeComponentTagName(rawTagName)
		const isPascalCustom = !isStandardHtml && /^[A-Z][a-zA-Z0-9]+$/.test(rawTagName)
		const isKebabCustom = !isStandardHtml && rawTagName.includes('-')

		if (isPascalCustom || isKebabCustom) {
			const parsed = parseAttributes(attrString, currentLineNum)
			const usage: IComponentUsageFact = {
				name: canonicalName,
				rawName: rawTagName,
				isKatlux: false,
				lineStart: currentLineNum,
				lineEnd: endLineNum,
				props: parsed.props,
				slots: parsed.slots,
				events: parsed.events,
				dataProviderBinding: parsed.dataProviderBinding,
				parentComponent: currentParent
			}
			componentUsages.push(usage)
			parentStack.push({ indent, usage })
		}
	}

	return { componentUsages, templateClasses, templateClassLocations, declaredSlots }
}

function parseHtmlTemplate(
	templateContent: string,
	startLineOffset: number
): {
	componentUsages: IComponentUsageFact[]
	templateClasses: Set<string>
	templateClassLocations: IStyleSymbolLocation[]
	templateTokenUsages: IStyleSymbolLocation[]
	declaredSlots: Set<string>
} {
	const componentUsages: IComponentUsageFact[] = []
	const templateClasses = new Set<string>()
	const templateClassLocations: IStyleSymbolLocation[] = []
	const declaredSlots = new Set<string>()

	const cleanTemplate = templateContent.replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' '))
	const lineStarts = buildStyleLineStarts(cleanTemplate)

	const staticClassRegex = /(?:^|\s)class=(?:"([^"]*)"|'([^']*)')/g
	let classMatch: RegExpExecArray | null
	while ((classMatch = staticClassRegex.exec(cleanTemplate)) !== null) {
		const val = classMatch[1] ?? classMatch[2] ?? ''
		const line = startLineOffset + styleLineAtOffset(lineStarts, classMatch.index) - 1
		for (const cls of val.split(/\s+/)) {
			const trimmedCls = cls.trim()
			if (trimmedCls) {
				templateClasses.add(trimmedCls)
				templateClassLocations.push({ name: trimmedCls, line })
			}
		}
	}

	const dynamicClassRegex = /(?:^|\s)(?::class|v-bind:class)=(?:"([^"]*)"|'([^']*)')/g
	let dynMatch: RegExpExecArray | null
	while ((dynMatch = dynamicClassRegex.exec(cleanTemplate)) !== null) {
		const expr = dynMatch[1] ?? dynMatch[2] ?? ''
		const line = startLineOffset + styleLineAtOffset(lineStarts, dynMatch.index) - 1
		for (const cls of extractDynamicClassNames(expr)) {
			templateClasses.add(cls)
			templateClassLocations.push({ name: cls, line })
		}
	}

	const templateTokenUsages = extractVarTokenUsages(cleanTemplate, startLineOffset)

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
		const canonicalName = normalizeComponentTagName(rawTagName)
		const isPascalCustom = !isStandardHtml && /^[A-Z][a-zA-Z0-9]+$/.test(rawTagName)
		const isKebabCustom = !isStandardHtml && rawTagName.includes('-')

		if (isPascalCustom || isKebabCustom) {
			const prefix = templateContent.slice(0, match.index)
			const lineStart = startLineOffset + prefix.split('\n').length - 1
			const lineEnd = lineStart + match[0].split('\n').length - 1
			const attrString = match[2] || ''
			const parsed = parseAttributes(attrString, lineStart)

			componentUsages.push({
				name: canonicalName,
				rawName: rawTagName,
				isKatlux: false,
				lineStart,
				lineEnd,
				props: parsed.props,
				slots: parsed.slots,
				events: parsed.events,
				dataProviderBinding: parsed.dataProviderBinding
			})
		}
	}

	return { componentUsages, templateClasses, templateClassLocations, templateTokenUsages, declaredSlots }
}

/**
 * Analyzes .vue SFC components, templates, and style blocks (Katlux-agnostic).
 */
export function analyzeVueComponent(
	_relPath: string,
	content: string,
	options?: { deadlineMs?: number }
): {
	componentUsages: IComponentUsageFact[]
	customComponents: string[]
	declaredProps?: string[]
	declaredEmits?: string[]
	declaredSlots?: string[]
	templateRange?: [number, number]
	scriptRange?: [number, number]
	scriptIsSetup?: boolean
	styleRanges?: Array<[number, number]>
	styles: IStyleFact
	styleBlocks: IStyleFact[]
} {
	const deadlineMs = options?.deadlineMs
	const isTimedOut = (): boolean => deadlineMs !== undefined && Date.now() >= deadlineMs
	const allComponentUsages: IComponentUsageFact[] = []
	const customComponentsSet = new Set<string>()
	const declaredSlotsSet = new Set<string>()
	const allClasses = new Set<string>()
	const allTokens = new Set<string>()
	const allDefinedClasses: IStyleSymbolLocation[] = []
	const allUsedClasses: IStyleSymbolLocation[] = []
	const allDefinedTokens: IStyleSymbolLocation[] = []
	const allUsedTokens: IStyleSymbolLocation[] = []
	const allDefinedScssVars: IStyleSymbolLocation[] = []
	const allUsedScssVars: IStyleSymbolLocation[] = []
	const allDefinedMixins: IStyleSymbolLocation[] = []
	const allUsedMixins: IStyleSymbolLocation[] = []
	const allImportedFiles = new Set<string>()
	const styleBlocks: IStyleFact[] = []

	if (isTimedOut()) {
		return {
			componentUsages: allComponentUsages,
			customComponents: [],
			styles: { classes: [], tokens: [] },
			styleBlocks
		}
	}

	const sections = extractSfcSections(content)

	if (!isTimedOut() && sections.template) {
		const templateAttrs = sections.template.attrs
		const templateBody = sections.template.body
		const isPug = /lang=["']pug["']/.test(templateAttrs)

		const startLine = content.slice(0, sections.template.bodyStartOffset).split('\n').length

		if (isPug) {
			const pugResult = parsePugTemplate(templateBody.split('\n'), startLine)
			allComponentUsages.push(...pugResult.componentUsages)
			for (const c of pugResult.templateClasses) allClasses.add(c)
			allUsedClasses.push(...pugResult.templateClassLocations)
			for (const s of pugResult.declaredSlots) declaredSlotsSet.add(s)
			const pugTokenUsages = extractVarTokenUsages(templateBody, startLine)
			for (const t of pugTokenUsages) {
				allTokens.add(t.name)
				allUsedTokens.push(t)
			}
		} else {
			const htmlResult = parseHtmlTemplate(templateBody, startLine)
			allComponentUsages.push(...htmlResult.componentUsages)
			for (const c of htmlResult.templateClasses) allClasses.add(c)
			allUsedClasses.push(...htmlResult.templateClassLocations)
			for (const t of htmlResult.templateTokenUsages) {
				allTokens.add(t.name)
				allUsedTokens.push(t)
			}
			for (const s of htmlResult.declaredSlots) declaredSlotsSet.add(s)
		}
	}

	if (sections.primaryScript) {
		const scriptStartLine = content.slice(0, sections.primaryScript.bodyStartOffset).split('\n').length
		const scriptTokenUsages = extractVarTokenUsages(sections.primaryScript.body, scriptStartLine)
		for (const t of scriptTokenUsages) {
			allTokens.add(t.name)
			allUsedTokens.push(t)
		}
	}

	for (const sb of sections.styles) {
		if (isTimedOut()) break
		const styleAttrs = sb.attrs
		const styleBody = sb.body
		const isScoped = /scoped/.test(styleAttrs)
		const langMatch = styleAttrs.match(/lang=["']([^"']+)["']/)
		const lang = langMatch ? langMatch[1] : 'css'
		const bodyStartLine = content.slice(0, sb.bodyStartOffset).split('\n').length

		const analyzedBlock = analyzeStyleContent(styleBody, {
			startLineOffset: bodyStartLine,
			scoped: isScoped,
			lang,
			isScss: lang === 'scss' || lang === 'sass',
			deadlineMs
		})

		for (const c of analyzedBlock.classes || []) allClasses.add(c)
		for (const t of analyzedBlock.tokens || []) allTokens.add(t)
		if (analyzedBlock.definedClasses) allDefinedClasses.push(...analyzedBlock.definedClasses)
		if (analyzedBlock.usedClasses) allUsedClasses.push(...analyzedBlock.usedClasses)
		if (analyzedBlock.definedTokens) allDefinedTokens.push(...analyzedBlock.definedTokens)
		if (analyzedBlock.usedTokens) allUsedTokens.push(...analyzedBlock.usedTokens)
		if (analyzedBlock.definedScssVars) allDefinedScssVars.push(...analyzedBlock.definedScssVars)
		if (analyzedBlock.usedScssVars) allUsedScssVars.push(...analyzedBlock.usedScssVars)
		if (analyzedBlock.definedMixins) allDefinedMixins.push(...analyzedBlock.definedMixins)
		if (analyzedBlock.usedMixins) allUsedMixins.push(...analyzedBlock.usedMixins)
		if (analyzedBlock.importedFiles) {
			for (const imp of analyzedBlock.importedFiles) allImportedFiles.add(imp)
		}

		styleBlocks.push({
			...analyzedBlock,
			lineStart: sb.lineStart,
			lineEnd: sb.lineEnd,
			scoped: isScoped,
			lang
		})
	}

	for (const usage of allComponentUsages) {
		customComponentsSet.add(usage.name)
	}

	const declaredProps: string[] = []
	const declaredEmits: string[] = []

	if (sections.primaryScript) {
		const scriptContent = sections.primaryScript.body

		const tsPropsMatch = scriptContent.match(/defineProps\s*<\s*\{([\s\S]*?)\}\s*>/)
		if (tsPropsMatch) {
			for (const line of tsPropsMatch[1].split('\n')) {
				const m = line.trim().match(/^([a-zA-Z0-9_$]+)\??\s*:/)
				if (m) declaredProps.push(m[1])
			}
		} else {
			const arrPropsMatch = scriptContent.match(/defineProps\s*\(\s*\[([\s\S]*?)\]\s*\)/)
			if (arrPropsMatch) {
				const pRegex = /['"]([^'"]+)['"]/g
				let pm: RegExpExecArray | null
				while ((pm = pRegex.exec(arrPropsMatch[1])) !== null) {
					declaredProps.push(pm[1])
				}
			}
		}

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
		customComponents: Array.from(customComponentsSet),
		declaredProps,
		declaredEmits,
		declaredSlots: Array.from(declaredSlotsSet),
		templateRange: sections.templateRange,
		scriptRange: sections.scriptRange,
		scriptIsSetup: sections.scriptIsSetup,
		styleRanges: sections.styleRanges,
		styles: {
			classes: Array.from(allClasses),
			tokens: Array.from(allTokens),
			...(allImportedFiles.size > 0 ? { importedFiles: Array.from(allImportedFiles) } : {}),
			...(allDefinedClasses.length > 0 ? { definedClasses: dedupeStyleLocations(allDefinedClasses) } : {}),
			...(allUsedClasses.length > 0 ? { usedClasses: dedupeStyleLocations(allUsedClasses) } : {}),
			...(allDefinedTokens.length > 0 ? { definedTokens: dedupeStyleLocations(allDefinedTokens) } : {}),
			...(allUsedTokens.length > 0 ? { usedTokens: dedupeStyleLocations(allUsedTokens) } : {}),
			...(allDefinedScssVars.length > 0 ? { definedScssVars: dedupeStyleLocations(allDefinedScssVars) } : {}),
			...(allUsedScssVars.length > 0 ? { usedScssVars: dedupeStyleLocations(allUsedScssVars) } : {}),
			...(allDefinedMixins.length > 0 ? { definedMixins: dedupeStyleLocations(allDefinedMixins) } : {}),
			...(allUsedMixins.length > 0 ? { usedMixins: dedupeStyleLocations(allUsedMixins) } : {})
		},
		styleBlocks
	}
}
