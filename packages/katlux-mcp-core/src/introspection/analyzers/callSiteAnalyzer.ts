/**
 * Static function, constructor, and class method call-site extractor.
 * Captures caller-to-callee sites with exact [lineStart, lineEnd] ranges
 * across TypeScript/JavaScript modules and Vue SFC <script>/<template> expressions.
 */

import { blankNonScriptSfcBlocks, extractSfcSections } from './sfcSections.js'
import { findBalancedClose } from './typeAnalyzer/masking.js'
import type { ICallSiteFact, ITypeFact } from '@katlux/mcp-core/types'

const REGEX_PRECEDERS = new Set([
	'(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '^', '~', '+', '-', '*', '%', '<', '>'
])

function maskCommentsAndStringsPreserveTemplateExprs(text: string): string {
	const chars = text.split('')
	const len = chars.length
	let i = 0
	let lastNonSpaceChar = ''
	const templateBraceDepthStack: number[] = []
	let braceDepth = 0

	while (i < len) {
		const ch = chars[i]
		const next = chars[i + 1]

		if (ch === '/' && next === '/') {
			chars[i] = ' '
			chars[i + 1] = ' '
			i += 2
			while (i < len && chars[i] !== '\n') {
				chars[i] = ' '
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
			lastNonSpaceChar = quote
			continue
		}

		if (ch === '`') {
			i++
			i = consumeTemplateLiteralChars(chars, i, templateBraceDepthStack, braceDepth)
			lastNonSpaceChar = '`'
			continue
		}

		if (ch === '{') {
			braceDepth++
		} else if (ch === '}') {
			const topTemplateDepth = templateBraceDepthStack[templateBraceDepthStack.length - 1]
			if (topTemplateDepth !== undefined && braceDepth === topTemplateDepth) {
				templateBraceDepthStack.pop()
				chars[i] = ' '
				i++
				i = consumeTemplateLiteralChars(chars, i, templateBraceDepthStack, braceDepth)
				lastNonSpaceChar = '`'
				continue
			}
			if (braceDepth > 0) braceDepth--
		}

		if (ch === '/' && (!lastNonSpaceChar || REGEX_PRECEDERS.has(lastNonSpaceChar))) {
			let j = i + 1
			let inCharClass = false
			let foundClose = -1
			while (j < len && chars[j] !== '\n') {
				if (chars[j] === '\\') {
					j += 2
					continue
				}
				if (chars[j] === '[') inCharClass = true
				else if (chars[j] === ']') inCharClass = false
				else if (chars[j] === '/' && !inCharClass) {
					foundClose = j
					break
				}
				j++
			}
			if (foundClose !== -1 && foundClose > i + 1) {
				for (let k = i + 1; k < foundClose; k++) {
					chars[k] = ' '
				}
				i = foundClose + 1
				while (i < len && /[a-z]/i.test(chars[i])) i++
				lastNonSpaceChar = '/'
				continue
			}
		}

		if (!/\s/.test(ch)) {
			lastNonSpaceChar = ch
		}
		i++
	}

	return chars.join('')
}

function consumeTemplateLiteralChars(
	chars: string[],
	startIdx: number,
	templateBraceDepthStack: number[],
	braceDepth: number
): number {
	let i = startIdx
	const len = chars.length
	while (i < len) {
		const c = chars[i]
		if (c === '\\') {
			chars[i] = ' '
			if (i + 1 < len && chars[i + 1] !== '\n') chars[i + 1] = ' '
			i += 2
			continue
		}
		if (c === '$' && chars[i + 1] === '{') {
			chars[i] = ' '
			chars[i + 1] = ' '
			templateBraceDepthStack.push(braceDepth)
			return i + 2
		}
		if (c === '`') {
			return i + 1
		}
		if (c !== '\n') chars[i] = ' '
		i++
	}
	return i
}

const CONTROL_KEYWORDS = new Set([
	'if',
	'else',
	'for',
	'while',
	'do',
	'switch',
	'case',
	'catch',
	'finally',
	'try',
	'with',
	'return',
	'throw',
	'typeof',
	'instanceof',
	'void',
	'delete',
	'await',
	'yield',
	'import',
	'export',
	'function',
	'class',
	'interface',
	'type',
	'enum',
	'const',
	'let',
	'var',
	'extends',
	'implements',
	'super',
	'constructor',
	'new'
])

interface ICallerScope {
	idName: string
	className?: string
	lineStart: number
	lineEnd: number
	span: number
}

export function buildLineStarts(text: string): number[] {
	const starts = [0]
	for (let i = 0; i < text.length; i++) {
		if (text.charCodeAt(i) === 10) starts.push(i + 1)
	}
	return starts
}

export function offsetToLine(lineStarts: number[], offset: number): number {
	let low = 0
	let high = lineStarts.length - 1
	while (low <= high) {
		const mid = (low + high) >> 1
		if (lineStarts[mid] <= offset) low = mid + 1
		else high = mid - 1
	}
	return high + 1
}

export function skipGenericArgsSingleLine(masked: string, angleStart: number): number {
	if (masked[angleStart] !== '<') return -1
	let depth = 1
	let i = angleStart + 1
	while (i < masked.length && depth > 0) {
		const ch = masked[i]
		if (ch === '\n' || ch === ';') return -1
		if (ch === '=' && masked[i + 1] === '>') {
			i += 2
			continue
		}
		if ((ch === '&' && masked[i + 1] === '&') || (ch === '|' && masked[i + 1] === '|')) {
			return -1
		}
		if (ch === '<') depth++
		else if (ch === '>') depth--
		i++
	}
	return depth === 0 ? i : -1
}

function isDeclarationSignature(masked: string, nameStart: number, parenEnd: number): boolean {
	const before = masked.slice(Math.max(0, nameStart - 48), nameStart)
	if (/\b(?:function(?:\s*\*|\s+)|get\s+|set\s+)$/.test(before)) {
		return true
	}
	if (/\babstract\s+(?:async\s+)?$/.test(before)) {
		return true
	}

	let i = parenEnd + 1
	while (i < masked.length && /\s/.test(masked[i])) i++
	const nextChar = masked[i]
	if (nextChar === '{') return true
	if (nextChar === '=' && masked[i + 1] === '>') return true

	if (nextChar === ':') {
		// Check if current statement had '?' (ternary expression like `cond ? fn(x) : { ... }`) or `case `
		if (/\bcase\s+$/.test(before)) return false
		let stmtStart = nameStart - 1
		while (stmtStart >= 0 && masked[stmtStart] !== '\n' && masked[stmtStart] !== ';' && masked[stmtStart] !== '{') {
			if (masked[stmtStart] === '?') return false
			stmtStart--
		}

		let j = i + 1
		let angleDepth = 0
		let parenDepth = 0
		let bracketDepth = 0
		while (j < masked.length) {
			const ch = masked[j]
			if (ch === '\n' && angleDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
				let k = j + 1
				while (k < masked.length && /\s/.test(masked[k])) k++
				return masked[k] === '{'
			}
			if (ch === '<') angleDepth++
			else if (ch === '>' && angleDepth > 0) angleDepth--
			else if (ch === '(') parenDepth++
			else if (ch === ')' && parenDepth > 0) parenDepth--
			else if (ch === '[') bracketDepth++
			else if (ch === ']' && bracketDepth > 0) bracketDepth--
			else if ((ch === '{' || ch === ';') && angleDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
				return true
			}
			j++
		}
	}

	return false
}

function extractReceiverBefore(masked: string, nameStart: number): string | undefined {
	let i = nameStart - 1
	while (i >= 0 && /\s/.test(masked[i])) i--
	if (i < 0 || masked[i] !== '.') return undefined
	// Exclude spread `...`
	if (i >= 2 && masked[i - 1] === '.' && masked[i - 2] === '.') return undefined

	i--
	if (i >= 0 && masked[i] === '?') i--
	while (i >= 0 && /\s/.test(masked[i])) i--
	if (i < 0) return undefined

	// Handle `new ClassName(...).method()`
	if (masked[i] === ')') {
		const openIdx = findMatchingOpenParen(masked, i)
		if (openIdx === -1) return undefined
		let j = openIdx - 1
		while (j >= 0 && /\s/.test(masked[j])) j--
		// Skip optional generic `<...>`
		if (j >= 0 && masked[j] === '>') {
			let depth = 1
			j--
			while (j >= 0 && depth > 0) {
				if (masked[j] === '>') depth++
				else if (masked[j] === '<') depth--
				j--
			}
			while (j >= 0 && /\s/.test(masked[j])) j--
		}
		const identEnd = j + 1
		while (j >= 0 && /[a-zA-Z0-9_$]/.test(masked[j])) j--
		const className = masked.slice(j + 1, identEnd)
		if (!className || !/^[A-Z]/.test(className)) return undefined
		const beforeClass = masked.slice(Math.max(0, j - 16), j + 1)
		if (/\bnew\s+$/.test(beforeClass)) {
			return `new:${className}`
		}
		return undefined
	}

	// Collect up to 2 dotted identifier segments (e.g. `this.repo`, `svc`, `OrderService`)
	const segments: string[] = []
	for (let seg = 0; seg < 2; seg++) {
		const end = i + 1
		while (i >= 0 && /[a-zA-Z0-9_$]/.test(masked[i])) i--
		const ident = masked.slice(i + 1, end)
		if (!ident) break
		segments.unshift(ident)
		while (i >= 0 && /\s/.test(masked[i])) i--
		if (i >= 0 && masked[i] === '.') {
			if (i >= 2 && masked[i - 1] === '.' && masked[i - 2] === '.') break
			i--
			if (i >= 0 && masked[i] === '?') i--
			while (i >= 0 && /\s/.test(masked[i])) i--
			continue
		}
		break
	}

	return segments.length > 0 ? segments.join('.') : undefined
}

function findMatchingOpenParen(masked: string, closeIdx: number): number {
	let depth = 1
	for (let i = closeIdx - 1; i >= 0; i--) {
		if (masked[i] === ')') depth++
		else if (masked[i] === '(') {
			depth--
			if (depth === 0) return i
		}
	}
	return -1
}

function extractReceiverTypes(
	masked: string,
	lineStarts: number[],
	findClassAtLine: (line: number) => string | undefined
): Record<string, string> | undefined {
	const map: Record<string, string> = {}
	let hasAny = false

	const newRe = /\b(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*(?::\s*[A-Z][a-zA-Z0-9_$]*\s*)?=\s*new\s+([A-Z][a-zA-Z0-9_$]*)\b/g
	let m: RegExpExecArray | null
	while ((m = newRe.exec(masked)) !== null) {
		map[m[1]] = m[2]
		hasAny = true
	}

	const typedRe = /(?:^|[\s,(;{])(?:(?:public|protected|private|readonly)\s+)*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\??\s*:\s*([A-Z][a-zA-Z0-9_$]*)\b(?!\s*\()/gm
	while ((m = typedRe.exec(masked)) !== null) {
		const varName = m[1]
		const typeName = m[2]
		if (CONTROL_KEYWORDS.has(varName)) continue
		if (!map[varName]) {
			map[varName] = typeName
			hasAny = true
		}
		const line = offsetToLine(lineStarts, m.index)
		if (findClassAtLine(line)) {
			const thisKey = `this.${varName}`
			if (!map[thisKey]) {
				map[thisKey] = typeName
				hasAny = true
			}
		}
	}

	return hasAny ? map : undefined
}

function scanJsCallsInto(
	masked: string,
	lineStarts: number[],
	baseLineOffset: number,
	isScriptSource: boolean,
	excludedRanges: Array<[number, number]>,
	findEnclosing: (line: number) => ICallerScope | undefined,
	out: ICallSiteFact[],
	seen: Set<string>,
	deadlineMs?: number
): void {
	const callCandidateRe = /(?<![a-zA-Z0-9_$])([a-zA-Z_$][a-zA-Z0-9_$]*)\s*(?:<|\()/g
	let m: RegExpExecArray | null
	let loopCount = 0

	while ((m = callCandidateRe.exec(masked)) !== null) {
		if ((++loopCount & 127) === 0 && deadlineMs !== undefined && Date.now() >= deadlineMs) break
		const callee = m[1]
		if (CONTROL_KEYWORDS.has(callee)) continue

		let openParenIdx: number
		if (m[0].endsWith('(')) {
			openParenIdx = m.index + m[0].length - 1
		} else {
			const angleStart = m.index + m[0].length - 1
			const afterAngle = skipGenericArgsSingleLine(masked, angleStart)
			if (afterAngle === -1) continue
			let idx = afterAngle
			while (idx < masked.length && /\s/.test(masked[idx])) idx++
			if (masked[idx] !== '(') continue
			openParenIdx = idx
		}

		const parenEnd = findBalancedClose(masked, openParenIdx, '(', ')')
		if (parenEnd === -1) continue

		const lineStart = baseLineOffset + offsetToLine(lineStarts, m.index) - 1
		const lineEnd = baseLineOffset + offsetToLine(lineStarts, parenEnd) - 1

		if (excludedRanges.some(([s, e]) => lineStart >= s && lineStart <= e)) {
			continue
		}

		if (isScriptSource && isDeclarationSignature(masked, m.index, parenEnd)) {
			continue
		}

		const receiver = extractReceiverBefore(masked, m.index)
		const enclosing = isScriptSource ? findEnclosing(lineStart) : undefined
		const callerName = enclosing?.idName
		const callerClass = enclosing?.className

		const dedupeKey = `${callerName ?? ''}|${receiver ?? ''}|${callee}|${lineStart}|${lineEnd}`
		if (seen.has(dedupeKey)) continue
		seen.add(dedupeKey)

		out.push({
			callee,
			...(receiver ? { receiver } : {}),
			...(callerName ? { callerName } : {}),
			...(callerClass ? { callerClass } : {}),
			lineStart,
			lineEnd
		})
	}
}

/**
 * Extracts function, constructor, and class method call sites with exact [lineStart, lineEnd]
 * and enclosing caller function/method attribution.
 */
export function analyzeCallSites(
	relPath: string,
	content: string,
	typesList: ITypeFact[] = [],
	options?: { deadlineMs?: number }
): { callSites: ICallSiteFact[]; receiverTypes?: Record<string, string> } {
	const callSites: ICallSiteFact[] = []
	const seen = new Set<string>()
	const isVue = relPath.endsWith('.vue')
	const scriptContent = isVue ? blankNonScriptSfcBlocks(content) : content
	const maskedScript = maskCommentsAndStringsPreserveTemplateExprs(scriptContent)
	const scriptLineStarts = buildLineStarts(scriptContent)

	const excludedRanges: Array<[number, number]> = []
	const callerScopes: ICallerScope[] = []
	const classRanges: Array<{ name: string; lineStart: number; lineEnd: number }> = []

	for (const t of typesList) {
		const ls = t.lineStart ?? 0
		const le = t.lineEnd ?? 0
		if (!ls || !le) continue

		if (t.kind === 'interface' || t.kind === 'type' || t.kind === 'enum') {
			excludedRanges.push([ls, le])
			continue
		}

		if (t.kind === 'function' || t.kind === 'computed' || t.kind === 'watch') {
			callerScopes.push({
				idName: t.name,
				lineStart: ls,
				lineEnd: le,
				span: le - ls
			})
		} else if (t.kind === 'class') {
			classRanges.push({ name: t.name, lineStart: ls, lineEnd: le })
			callerScopes.push({
				idName: t.name,
				className: t.name,
				lineStart: ls,
				lineEnd: le,
				span: le - ls
			})
			if (t.members) {
				for (const m of t.members) {
					if (m.signature && m.lineStart && m.lineEnd) {
						callerScopes.push({
							idName: `${t.name}.${m.name}`,
							className: t.name,
							lineStart: m.lineStart,
							lineEnd: m.lineEnd,
							span: m.lineEnd - m.lineStart
						})
					}
				}
			}
		}
	}

	const findEnclosing = (line: number): ICallerScope | undefined => {
		let best: ICallerScope | undefined
		for (const scope of callerScopes) {
			if (line >= scope.lineStart && line <= scope.lineEnd) {
				if (!best || scope.span < best.span) {
					best = scope
				}
			}
		}
		return best
	}

	const findClassAtLine = (line: number): string | undefined => {
		for (const cr of classRanges) {
			if (line >= cr.lineStart && line <= cr.lineEnd) return cr.name
		}
		return undefined
	}

	const receiverTypes = extractReceiverTypes(maskedScript, scriptLineStarts, findClassAtLine)

	scanJsCallsInto(
		maskedScript,
		scriptLineStarts,
		1,
		true,
		excludedRanges,
		findEnclosing,
		callSites,
		seen,
		options?.deadlineMs
	)

	if (isVue) {
		const sections = extractSfcSections(content)
		if (sections.template) {
			const tplBody = sections.template.body
			const tplBaseLine = offsetToLine(buildLineStarts(content), sections.template.bodyStartOffset)
			const tplLineStarts = buildLineStarts(tplBody)
			const exprRe = /\{\{([\s\S]*?)\}\}|(?:@|:|v-[a-zA-Z0-9_-]+)[a-zA-Z0-9_.:-]*\s*=\s*(?:"([^"]*)"|'([^']*)')/g
			let tm: RegExpExecArray | null
			while ((tm = exprRe.exec(tplBody)) !== null) {
				if (options?.deadlineMs !== undefined && Date.now() >= options.deadlineMs) break
				const expr = tm[1] ?? tm[2] ?? tm[3]
				if (!expr || !expr.includes('(')) continue
				const exprStartInTpl = tm.index + tm[0].indexOf(expr)
				const exprLineOffset = tplBaseLine + offsetToLine(tplLineStarts, exprStartInTpl) - 1
				const maskedExpr = maskCommentsAndStringsPreserveTemplateExprs(expr)
				const exprLineStarts = buildLineStarts(expr)
				scanJsCallsInto(
					maskedExpr,
					exprLineStarts,
					exprLineOffset,
					false,
					[],
					() => undefined,
					callSites,
					seen,
					options?.deadlineMs
				)
			}
		}
	}

	return {
		callSites,
		receiverTypes
	}
}
