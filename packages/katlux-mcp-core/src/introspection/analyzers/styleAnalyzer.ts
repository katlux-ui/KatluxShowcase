/**
 * Shared CSS/SCSS analyzer for standalone stylesheets and Vue SFC <style> blocks.
 * Distinguishes definitions (--token:, .class selectors, $var:, @mixin) from
 * consumptions (var(--token), @extend .class, $var, @include) with exact 1-based line numbers.
 */

import type { IStyleAnalysisOptions, IStyleFact, IStyleSymbolLocation } from '@katlux/mcp-core/types'

const VALID_CLASS_NAME_RE = /^[a-zA-Z_-][a-zA-Z0-9_-]*$/

export function buildStyleLineStarts(text: string): number[] {
	const starts: number[] = [0]
	for (let i = 0; i < text.length; i++) {
		if (text.charCodeAt(i) === 10) starts.push(i + 1)
	}
	return starts
}

export function styleLineAtOffset(lineStarts: number[], offset: number): number {
	let lo = 0
	let hi = lineStarts.length - 1
	while (lo <= hi) {
		const mid = (lo + hi) >> 1
		if (lineStarts[mid] <= offset) lo = mid + 1
		else hi = mid - 1
	}
	return hi + 1
}

function maskCommentsPreservingStrings(content: string, isScss: boolean): string {
	const chars = content.split('')
	const len = chars.length
	let i = 0

	while (i < len) {
		const ch = chars[i]
		const next = chars[i + 1]

		if (ch === "'" || ch === '"') {
			const quote = ch
			i++
			while (i < len) {
				if (chars[i] === '\\') {
					i += 2
					continue
				}
				if (chars[i] === quote || chars[i] === '\n') {
					i++
					break
				}
				i++
			}
			continue
		}

		if (ch === '/' && next === '*') {
			chars[i] = ' '
			chars[i + 1] = ' '
			i += 2
			while (i < len) {
				if (chars[i] === '*' && chars[i + 1] === '/') {
					chars[i] = ' '
					chars[i + 1] = ' '
					i += 2
					break
				}
				if (chars[i] !== '\n') chars[i] = ' '
				i++
			}
			continue
		}

		if (isScss && ch === '/' && next === '/') {
			const prev = i > 0 ? chars[i - 1] : ''
			if (prev !== ':') {
				chars[i] = ' '
				chars[i + 1] = ' '
				i += 2
				while (i < len && chars[i] !== '\n') {
					chars[i] = ' '
					i++
				}
				continue
			}
		}

		i++
	}

	return chars.join('')
}

function maskStringsAndUrls(commentMasked: string): string {
	const chars = commentMasked.split('')
	const len = chars.length
	let i = 0

	while (i < len) {
		const ch = chars[i]

		if (ch === "'" || ch === '"') {
			const quote = ch
			i++
			while (i < len) {
				const c = chars[i]
				if (c === '\\') {
					chars[i] = ' '
					if (i + 1 < len && chars[i + 1] !== '\n') chars[i + 1] = ' '
					i += 2
					continue
				}
				if (c === quote) {
					i++
					break
				}
				if (c === '\n') break
				chars[i] = ' '
				i++
			}
			continue
		}

		// Mask unquoted url(...) contents so url(./bg.png) does not create a fake .png selector
		if (
			(ch === 'u' || ch === 'U') &&
			(i === 0 || !/[a-zA-Z0-9_-]/.test(chars[i - 1])) &&
			commentMasked.slice(i, i + 4).toLowerCase() === 'url('
		) {
			i += 4
			let depth = 1
			while (i < len && depth > 0) {
				const c = chars[i]
				if (c === '(') depth++
				else if (c === ')') {
					depth--
					if (depth === 0) {
						i++
						break
					}
				}
				if (c !== '\n') chars[i] = ' '
				i++
			}
			continue
		}

		i++
	}

	return chars.join('')
}

function pushUniqueLocation(
	list: IStyleSymbolLocation[],
	seen: Set<string>,
	loc: IStyleSymbolLocation
): void {
	const key = `${loc.name}:${loc.line}:${loc.scoped ? '1' : '0'}:${loc.isDeepOrGlobal ? '1' : '0'}`
	if (seen.has(key)) return
	seen.add(key)
	list.push(loc)
}

/**
 * Extracts `var(--token)` consumptions (including nested fallback `var(--a, var(--b))`)
 * from comment/string-aware source text.
 */
export function extractVarTokenUsages(
	maskedText: string,
	startLineOffset: number = 1
): IStyleSymbolLocation[] {
	const lineStarts = buildStyleLineStarts(maskedText)
	const results: IStyleSymbolLocation[] = []
	const seen = new Set<string>()
	const varStartRe = /(?<![a-zA-Z0-9_-])var\s*\(/gi
	let m: RegExpExecArray | null

	while ((m = varStartRe.exec(maskedText)) !== null) {
		const openParenIdx = m.index + m[0].length - 1
		let depth = 1
		let i = openParenIdx + 1
		const scanLimit = Math.min(maskedText.length, openParenIdx + 2048)

		while (i < scanLimit && depth > 0) {
			const c = maskedText[i]
			if (c === '(') depth++
			else if (c === ')') depth--
			i++
		}

		const span = maskedText.slice(openParenIdx + 1, depth === 0 ? i - 1 : scanLimit)
		const tokenRe = /--[a-zA-Z][a-zA-Z0-9_-]*/g
		let tm: RegExpExecArray | null
		while ((tm = tokenRe.exec(span)) !== null) {
			const absOffset = openParenIdx + 1 + tm.index
			const line = startLineOffset + styleLineAtOffset(lineStarts, absOffset) - 1
			pushUniqueLocation(results, seen, { name: tm[0], line })
		}

		if (depth === 0) {
			varStartRe.lastIndex = i
		}
	}

	return results
}

function isInsideDeepOrGlobalPseudo(header: string, dotOffset: number): boolean {
	const prefix = header.slice(0, dotOffset)
	if (/::v-deep|>>>|\/deep\//.test(prefix)) return true
	// Check if dotOffset is inside an unclosed :deep(...), :global(...), or :slotted(...)
	const pseudoRe = /:(?:deep|global|slotted)\s*\(/g
	let pm: RegExpExecArray | null
	while ((pm = pseudoRe.exec(prefix)) !== null) {
		let depth = 1
		let idx = pm.index + pm[0].length
		while (idx < dotOffset && depth > 0) {
			if (prefix[idx] === '(') depth++
			else if (prefix[idx] === ')') depth--
			idx++
		}
		if (depth > 0) return true
	}
	return false
}

function extractScssVariablesAndMixins(
	masked: string,
	lineStarts: number[],
	startLineOffset: number
): {
	definedScssVars: IStyleSymbolLocation[]
	usedScssVars: IStyleSymbolLocation[]
	definedMixins: IStyleSymbolLocation[]
	usedMixins: IStyleSymbolLocation[]
} {
	const definedScssVars: IStyleSymbolLocation[] = []
	const usedScssVars: IStyleSymbolLocation[] = []
	const definedMixins: IStyleSymbolLocation[] = []
	const usedMixins: IStyleSymbolLocation[] = []

	const defVarSeen = new Set<string>()
	const useVarSeen = new Set<string>()
	const defMixinSeen = new Set<string>()
	const useMixinSeen = new Set<string>()

	const defOffsets = new Set<number>()
	const paramOffsets = new Set<number>()
	const mixinParamScopes: Array<{ braceDepth: number; params: Set<string>; startIndex: number; endIndex: number }> = []

	let parenDepth = 0
	let braceDepth = 0
	let i = 0
	const len = masked.length

	// Single linear pass to capture @mixin definitions (with parameter scopes) and $var: definitions
	while (i < len) {
		const ch = masked[i]
		if (ch === '(') {
			parenDepth++
			i++
			continue
		}
		if (ch === ')') {
			if (parenDepth > 0) parenDepth--
			i++
			continue
		}
		if (ch === '{') {
			braceDepth++
			i++
			continue
		}
		if (ch === '}') {
			if (braceDepth > 0) braceDepth--
			for (let s = mixinParamScopes.length - 1; s >= 0; s--) {
				if (mixinParamScopes[s].endIndex === -1 && braceDepth < mixinParamScopes[s].braceDepth) {
					mixinParamScopes[s].endIndex = i
				}
			}
			i++
			continue
		}

		if (ch === '@' && masked.startsWith('@mixin', i) && /\s/.test(masked[i + 6] || '')) {
			const rest = masked.slice(i + 6)
			const nameMatch = rest.match(/^\s+([a-zA-Z_-][a-zA-Z0-9_-]*)/)
			if (nameMatch) {
				const line = startLineOffset + styleLineAtOffset(lineStarts, i) - 1
				pushUniqueLocation(definedMixins, defMixinSeen, { name: nameMatch[1], line })

				const afterNameIdx = i + 6 + nameMatch[0].length
				let scan = afterNameIdx
				while (scan < len && /\s/.test(masked[scan])) scan++
				const localParams = new Set<string>()
				if (masked[scan] === '(') {
					let pDepth = 1
					let pIdx = scan + 1
					while (pIdx < len && pDepth > 0) {
						if (masked[pIdx] === '(') pDepth++
						else if (masked[pIdx] === ')') pDepth--
						pIdx++
					}
					const paramSlice = masked.slice(scan + 1, pDepth === 0 ? pIdx - 1 : len)
					const paramRe = /\$[a-zA-Z_-][a-zA-Z0-9_-]*/g
					let pm: RegExpExecArray | null
					while ((pm = paramRe.exec(paramSlice)) !== null) {
						localParams.add(pm[0])
						paramOffsets.add(scan + 1 + pm.index)
					}
					scan = pIdx
				}
				if (localParams.size > 0) {
					while (scan < len && masked[scan] !== '{' && masked[scan] !== ';') scan++
					if (masked[scan] === '{') {
						mixinParamScopes.push({
							braceDepth: braceDepth + 1,
							params: localParams,
							startIndex: i,
							endIndex: -1
						})
					}
				}
				i = afterNameIdx
				continue
			}
		}

		if (ch === '$' && parenDepth === 0) {
			const slice = masked.slice(i, i + 128)
			const defMatch = slice.match(/^(\$[a-zA-Z_-][a-zA-Z0-9_-]*)\s*:/)
			if (defMatch) {
				const prevChar = i > 0 ? masked[i - 1] : ''
				if (!prevChar || /[\s;{}]/.test(prevChar)) {
					defOffsets.add(i)
					const line = startLineOffset + styleLineAtOffset(lineStarts, i) - 1
					pushUniqueLocation(definedScssVars, defVarSeen, { name: defMatch[1], line })
					i += defMatch[1].length
					continue
				}
			}
		}

		i++
	}

	const includeRe = /@include\s+(?:[a-zA-Z_-][a-zA-Z0-9_-]*\.)?([a-zA-Z_-][a-zA-Z0-9_-]*)/g
	let im: RegExpExecArray | null
	while ((im = includeRe.exec(masked)) !== null) {
		const line = startLineOffset + styleLineAtOffset(lineStarts, im.index) - 1
		pushUniqueLocation(usedMixins, useMixinSeen, { name: im[1], line })
	}

	const varUseRe = /\$[a-zA-Z_-][a-zA-Z0-9_-]*/g
	let vm: RegExpExecArray | null
	while ((vm = varUseRe.exec(masked)) !== null) {
		const offset = vm.index
		if (defOffsets.has(offset) || paramOffsets.has(offset)) continue
		const name = vm[0]
		const isLocalParam = mixinParamScopes.some(
			s =>
				s.params.has(name) &&
				offset >= s.startIndex &&
				(s.endIndex === -1 || offset <= s.endIndex)
		)
		if (isLocalParam) continue
		const line = startLineOffset + styleLineAtOffset(lineStarts, offset) - 1
		pushUniqueLocation(usedScssVars, useVarSeen, { name, line })
	}

	return { definedScssVars, usedScssVars, definedMixins, usedMixins }
}

/**
 * Analyzes CSS or SCSS source text and returns structured class, token, variable, and mixin facts.
 */
export function analyzeStyleContent(
	content: string,
	options: IStyleAnalysisOptions = {}
): IStyleFact {
	const startLineOffset = options.startLineOffset ?? 1
	const scoped = options.scoped
	const lang = options.lang ?? (options.isScss ? 'scss' : 'css')
	const isScss = options.isScss ?? (lang === 'scss' || lang === 'sass')
	const deadlineMs = options.deadlineMs
	const isTimedOut = (): boolean => deadlineMs !== undefined && Date.now() >= deadlineMs

	if (isTimedOut()) {
		return { classes: [], tokens: [], scoped, lang }
	}

	const commentMasked = maskCommentsPreservingStrings(content, isScss)

	// Extract @import / @use / @forward paths before string masking
	const importedFiles: string[] = []
	const importSeen = new Set<string>()
	const importRe = /@(?:import|use|forward)\s+(?:url\(\s*)?['"]([^'"]+)['"]/g
	let im: RegExpExecArray | null
	while ((im = importRe.exec(commentMasked)) !== null) {
		if (!importSeen.has(im[1])) {
			importSeen.add(im[1])
			importedFiles.push(im[1])
		}
	}
	const unquotedUrlImportRe = /@import\s+url\(\s*([^)'"\s]+)\s*\)/g
	while ((im = unquotedUrlImportRe.exec(commentMasked)) !== null) {
		if (!importSeen.has(im[1])) {
			importSeen.add(im[1])
			importedFiles.push(im[1])
		}
	}

	const masked = maskStringsAndUrls(commentMasked)
	const lineStarts = buildStyleLineStarts(masked)

	// 1. CSS custom property definitions (--token:) and consumptions (var(--token))
	const definedTokens: IStyleSymbolLocation[] = []
	const defTokenSeen = new Set<string>()
	const tokenDefRe = /(--[a-zA-Z][a-zA-Z0-9_-]*)\s*:/g
	let tm: RegExpExecArray | null
	while ((tm = tokenDefRe.exec(masked)) !== null) {
		const line = startLineOffset + styleLineAtOffset(lineStarts, tm.index) - 1
		pushUniqueLocation(definedTokens, defTokenSeen, { name: tm[1], line })
	}

	const usedTokens = extractVarTokenUsages(masked, startLineOffset)

	// 2. Class selector definitions (.class) and @extend .class usages
	const definedClasses: IStyleSymbolLocation[] = []
	const usedClasses: IStyleSymbolLocation[] = []
	const defClassSeen = new Set<string>()
	const useClassSeen = new Set<string>()

	const selectorClassStack: Array<{ braceDepth: number; lastClasses: string[] }> = []
	let stmtStart = 0
	let parenDepth = 0
	let braceDepth = 0
	let interpDepth = 0

	for (let i = 0; i < masked.length; i++) {
		if ((i & 1023) === 0 && isTimedOut()) break
		const ch = masked[i]

		if (isScss && ch === '#' && masked[i + 1] === '{') {
			interpDepth++
			i++
			continue
		}
		if (interpDepth > 0) {
			if (ch === '{') interpDepth++
			else if (ch === '}') interpDepth--
			continue
		}

		if (ch === '(') {
			parenDepth++
			continue
		}
		if (ch === ')') {
			if (parenDepth > 0) parenDepth--
			continue
		}

		if (parenDepth > 0) continue

		if (ch === '{') {
			const header = masked.slice(stmtStart, i)
			const trimmed = header.trim()
			braceDepth++

			const isRuleSelector =
				trimmed.length > 0 &&
				!trimmed.endsWith(':') &&
				(!trimmed.startsWith('@') || trimmed.startsWith('@scope'))

			const blockClasses: string[] = []
			if (isRuleSelector) {
				const classRe = /\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g
				let cm: RegExpExecArray | null
				while ((cm = classRe.exec(header)) !== null) {
					const afterMatch = header.slice(cm.index + cm[0].length, cm.index + cm[0].length + 2)
					if (afterMatch === '#{') continue
					const absOffset = stmtStart + cm.index
					const line = startLineOffset + styleLineAtOffset(lineStarts, absOffset) - 1
					const isDeepOrGlobal = isInsideDeepOrGlobalPseudo(header, cm.index)
					pushUniqueLocation(definedClasses, defClassSeen, {
						name: cm[1],
						line,
						...(scoped !== undefined ? { scoped } : {}),
						...(isDeepOrGlobal ? { isDeepOrGlobal } : {})
					})
					blockClasses.push(cm[1])
				}

				if (isScss && selectorClassStack.length > 0) {
					const parentClasses = selectorClassStack[selectorClassStack.length - 1].lastClasses
					const bemRe = /&((?:__|--|-)[a-zA-Z0-9_-]+)/g
					let bm: RegExpExecArray | null
					while ((bm = bemRe.exec(header)) !== null) {
						const afterMatch = header.slice(bm.index + bm[0].length, bm.index + bm[0].length + 2)
						if (afterMatch === '#{') continue
						const absOffset = stmtStart + bm.index
						const line = startLineOffset + styleLineAtOffset(lineStarts, absOffset) - 1
						const isDeepOrGlobal = isInsideDeepOrGlobalPseudo(header, bm.index)
						for (const parentCls of parentClasses) {
							const resolved = `${parentCls}${bm[1]}`
							pushUniqueLocation(definedClasses, defClassSeen, {
								name: resolved,
								line,
								...(scoped !== undefined ? { scoped } : {}),
								...(isDeepOrGlobal ? { isDeepOrGlobal } : {})
							})
							blockClasses.push(resolved)
						}
					}
				}
			}

			selectorClassStack.push({ braceDepth, lastClasses: blockClasses })
			stmtStart = i + 1
			continue
		}

		if (ch === ';' || ch === '}') {
			const stmt = masked.slice(stmtStart, i).trim()
			if (stmt.startsWith('@extend')) {
				const extendBody = stmt.slice(7)
				const extendStartOffset = stmtStart + masked.slice(stmtStart, i).indexOf('@extend') + 7
				const extClassRe = /\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g
				let em: RegExpExecArray | null
				while ((em = extClassRe.exec(extendBody)) !== null) {
					const line = startLineOffset + styleLineAtOffset(lineStarts, extendStartOffset + em.index) - 1
					pushUniqueLocation(usedClasses, useClassSeen, { name: em[1], line })
				}
			}

			if (ch === '}') {
				if (braceDepth > 0) braceDepth--
				while (
					selectorClassStack.length > 0 &&
					selectorClassStack[selectorClassStack.length - 1].braceDepth > braceDepth
				) {
					selectorClassStack.pop()
				}
			}
			stmtStart = i + 1
		}
	}

	// 3. SCSS $variables and @mixins
	const scssFacts = isScss
		? extractScssVariablesAndMixins(masked, lineStarts, startLineOffset)
		: { definedScssVars: [], usedScssVars: [], definedMixins: [], usedMixins: [] }

	const allClassNames = Array.from(
		new Set([...definedClasses.map(c => c.name), ...usedClasses.map(c => c.name)])
	)
	const allTokenNames = Array.from(
		new Set([...definedTokens.map(t => t.name), ...usedTokens.map(t => t.name)])
	)

	const totalLines = lineStarts.length

	return {
		lineStart: startLineOffset,
		lineEnd: startLineOffset + totalLines - 1,
		...(scoped !== undefined ? { scoped } : {}),
		lang,
		classes: allClassNames,
		tokens: allTokenNames,
		...(importedFiles.length > 0 ? { importedFiles } : {}),
		...(definedClasses.length > 0 ? { definedClasses } : {}),
		...(usedClasses.length > 0 ? { usedClasses } : {}),
		...(definedTokens.length > 0 ? { definedTokens } : {}),
		...(usedTokens.length > 0 ? { usedTokens } : {}),
		...(scssFacts.definedScssVars.length > 0 ? { definedScssVars: scssFacts.definedScssVars } : {}),
		...(scssFacts.usedScssVars.length > 0 ? { usedScssVars: scssFacts.usedScssVars } : {}),
		...(scssFacts.definedMixins.length > 0 ? { definedMixins: scssFacts.definedMixins } : {}),
		...(scssFacts.usedMixins.length > 0 ? { usedMixins: scssFacts.usedMixins } : {})
	}
}

/**
 * Extracts statically determinable CSS class names from a Vue dynamic `:class` or `v-bind:class` expression.
 * Handles object literals (`{ 'is-active': cond, disabled: flag }`), arrays, ternaries, and string literals
 * while ignoring comparison strings (e.g. `status === 'active'`).
 */
export function extractDynamicClassNames(expr: string): string[] {
	const results: string[] = []
	const seen = new Set<string>()

	const addClassTokens = (raw: string): void => {
		for (const part of raw.split(/\s+/)) {
			const trimmed = part.trim()
			if (trimmed && VALID_CLASS_NAME_RE.test(trimmed) && !seen.has(trimmed)) {
				seen.add(trimmed)
				results.push(trimmed)
			}
		}
	}

	const stack: Array<{ kind: '{' | '[' | '('; inObjectValue: boolean }> = []
	let i = 0
	const len = expr.length

	const prevNonSpace = (idx: number): string => {
		let k = idx - 1
		while (k >= 0 && /\s/.test(expr[k])) k--
		return expr.slice(Math.max(0, k - 2), k + 1)
	}

	const nextNonSpaceChar = (idx: number): string => {
		let k = idx
		while (k < len && /\s/.test(expr[k])) k++
		return expr[k] || ''
	}

	const isComparisonContext = (startIdx: number, endIdx: number): boolean => {
		const prev = prevNonSpace(startIdx)
		if (prev.endsWith('===') || prev.endsWith('!==') || prev.endsWith('==') || prev.endsWith('!=')) {
			return true
		}
		let k = endIdx
		while (k < len && /\s/.test(expr[k])) k++
		const ahead = expr.slice(k, k + 3)
		return ahead.startsWith('===') || ahead.startsWith('!==') || ahead.startsWith('==') || ahead.startsWith('!=')
	}

	while (i < len) {
		const ch = expr[i]
		if (/\s/.test(ch)) {
			i++
			continue
		}

		if (ch === '{') {
			stack.push({ kind: '{', inObjectValue: false })
			i++
			continue
		}
		if (ch === '[') {
			stack.push({ kind: '[', inObjectValue: false })
			i++
			continue
		}
		if (ch === '(') {
			stack.push({ kind: '(', inObjectValue: false })
			i++
			continue
		}
		if (ch === '}' || ch === ']' || ch === ')') {
			if (stack.length > 0) stack.pop()
			i++
			continue
		}

		const top = stack[stack.length - 1]
		if (top && top.kind === '{') {
			if (ch === ':' && !top.inObjectValue) {
				top.inObjectValue = true
				i++
				continue
			}
			if (ch === ',') {
				top.inObjectValue = false
				i++
				continue
			}
		}

		if (ch === "'" || ch === '"' || ch === '`') {
			const quote = ch
			const strStart = i
			i++
			let hasInterpolation = false
			let buf = ''
			while (i < len) {
				const c = expr[i]
				if (c === '\\') {
					if (i + 1 < len) {
						buf += expr[i + 1]
						i += 2
						continue
					}
				}
				if (quote === '`' && c === '$' && expr[i + 1] === '{') {
					hasInterpolation = true
				}
				if (c === quote) {
					i++
					break
				}
				buf += c
				i++
			}
			const inObjectKey = Boolean(top && top.kind === '{' && !top.inObjectValue)
			if (!hasInterpolation && buf && (inObjectKey || !isComparisonContext(strStart, i))) {
				addClassTokens(buf)
			}
			continue
		}

		// Unquoted identifier in object key position: { active: isActive, disabled }
		if (top && top.kind === '{' && !top.inObjectValue && /[a-zA-Z_$]/.test(ch)) {
			const idMatch = expr.slice(i).match(/^[a-zA-Z_$][a-zA-Z0-9_$-]*/)
			if (idMatch) {
				const afterIdx = i + idMatch[0].length
				const nextCh = nextNonSpaceChar(afterIdx)
				if (nextCh === ':' || nextCh === ',' || nextCh === '}') {
					addClassTokens(idMatch[0])
				}
				i = afterIdx
				continue
			}
		}

		i++
	}

	return results
}
