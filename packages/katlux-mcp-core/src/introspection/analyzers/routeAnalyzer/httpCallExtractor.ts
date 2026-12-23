/**
 * Client HTTP API call extractor ($fetch, useFetch, useLazyFetch, useAsyncData, fetch, axios)
 * with exact line numbers, HTTP method detection, and enclosing caller attribution.
 */

import { blankNonScriptSfcBlocks, extractSfcSections } from '../sfcSections.js'
import { buildLineStarts, offsetToLine } from '../callSiteAnalyzer.js'
import { findBalancedClose, maskCommentsAndLiterals } from '../typeAnalyzer/masking.js'
import { skipGenericTypeArgs, splitTopLevelArgs } from './shared.js'
import type { IHttpCallFact, ITypeFact } from '@katlux/mcp-core/types'

const HTTP_CALL_SIGNAL_RE = /(?:\$fetch|use(?:Lazy)?Fetch|use(?:Lazy)?AsyncData|\bfetch\b|\baxios\b)/
const VALID_HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])

interface ICallerScope {
	idName: string
	lineStart: number
	lineEnd: number
	span: number
}

function buildCallerScopes(typesList: ITypeFact[]): ICallerScope[] {
	const scopes: ICallerScope[] = []
	for (const t of typesList) {
		const ls = t.lineStart ?? 0
		const le = t.lineEnd ?? 0
		if (!ls || !le) continue
		if (t.kind === 'function' || t.kind === 'computed' || t.kind === 'watch') {
			scopes.push({ idName: t.name, lineStart: ls, lineEnd: le, span: le - ls })
		} else if (t.kind === 'class') {
			scopes.push({ idName: t.name, lineStart: ls, lineEnd: le, span: le - ls })
			for (const m of t.members || []) {
				if (m.signature && m.lineStart && m.lineEnd) {
					scopes.push({
						idName: `${t.name}.${m.name}`,
						lineStart: m.lineStart,
						lineEnd: m.lineEnd,
						span: m.lineEnd - m.lineStart
					})
				}
			}
		}
	}
	return scopes
}

function findEnclosingCaller(scopes: ICallerScope[], line: number): string | undefined {
	let best: ICallerScope | undefined
	for (const s of scopes) {
		if (line >= s.lineStart && line <= s.lineEnd) {
			if (!best || s.span < best.span) best = s
		}
	}
	return best?.idName
}

function normalizeExtractedUrl(rawUrl: string): { url: string; isDynamic: boolean } | null {
	let url = rawUrl.trim()
	if (!url) return null
	url = url.replace(/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?=\/|$)/i, '')
	if (!url) url = '/'
	if (!url.startsWith('/') && !/^https?:\/\//i.test(url)) {
		return null
	}
	const isDynamic = url.includes('${')
	return { url, isDynamic }
}

function extractUrlFromExpression(rawExpr: string): { url: string; isDynamic: boolean } | null {
	let expr = rawExpr.trim()
	if (!expr) return null

	// Unwrap getter arrow function: () => '/api/...' or () => `/api/${id}`
	const arrowMatch = expr.match(/^(?:\([^)]*\)|[a-zA-Z_$][a-zA-Z0-9_$]*)\s*=>\s*([\s\S]+)$/)
	if (arrowMatch) {
		expr = arrowMatch[1].trim()
		if (expr.startsWith('(') && expr.endsWith(')')) {
			expr = expr.slice(1, -1).trim()
		}
	}

	// Single string or template literal
	const singleLit = expr.match(/^(['"`])((?:\\.|(?!\1)[\s\S])*)\1$/)
	if (singleLit) {
		return normalizeExtractedUrl(singleLit[2])
	}

	// String concatenation starting with a path literal, e.g. '/api/orders/' + id
	const concatMatch = expr.match(/^(['"`])([^'"`]+)\1\s*\+\s*([a-zA-Z0-9_$.]+)(?:\s*\+\s*(['"`])([^'"`]*)\4)?$/)
	if (concatMatch) {
		const prefix = concatMatch[2]
		const varPart = '${' + concatMatch[3] + '}'
		const suffix = concatMatch[5] || ''
		const combined = normalizeExtractedUrl(`${prefix}${varPart}${suffix}`)
		if (combined) return { url: combined.url, isDynamic: true }
	}

	return null
}

function extractObjectPropertyUrl(rawObj: string): { url: string; isDynamic: boolean } | null {
	const propMatch = rawObj.match(/\burl\s*:\s*(['"`])((?:\\.|(?!\1)[\s\S])*)\1/)
	if (!propMatch) return null
	return normalizeExtractedUrl(propMatch[2])
}

function extractMethodFromArgs(rawText: string): string | undefined {
	const methodMatch = rawText.match(/\bmethod\s*:\s*['"]([a-zA-Z]+)['"]/)
	if (!methodMatch) return undefined
	const upper = methodMatch[1].toUpperCase()
	return VALID_HTTP_METHODS.has(upper) ? upper : undefined
}

function scanHttpCallsInto(
	masked: string,
	raw: string,
	lineStarts: number[],
	lineOffset: number,
	scopes: ICallerScope[],
	results: IHttpCallFact[],
	seen: Set<string>,
	deadlineMs?: number
): void {
	const callPattern = /(?:(?:window|globalThis)\.(fetch)|(?<![.\w$])\$fetch\.(raw)|(?<![.\w$])axios\.(get|post|put|patch|delete|head|options|request)|(?<![.\w$])(\$fetch|useLazyFetch|useFetch|useLazyAsyncData|useAsyncData|fetch|axios))\b/g
	let m: RegExpExecArray | null
	let iter = 0

	while ((m = callPattern.exec(masked)) !== null) {
		if ((++iter & 63) === 0 && deadlineMs !== undefined && Date.now() >= deadlineMs) break

		const before = masked.slice(Math.max(0, m.index - 24), m.index)
		if (/\b(?:function(?:\s*\*|\s+)|import\s+|export\s+(?:type\s+)?)$/.test(before)) {
			continue
		}

		const globalFetch = m[1]
		const fetchRaw = m[2]
		const axiosSub = m[3]
		const directName = m[4]

		let callee: IHttpCallFact['callee']
		let defaultMethod: string | undefined

		if (directName === '$fetch' || fetchRaw) {
			callee = '$fetch'
		} else if (directName === 'useFetch' || directName === 'useLazyFetch') {
			callee = directName
		} else if (directName === 'useAsyncData' || directName === 'useLazyAsyncData') {
			callee = directName
		} else if (directName === 'fetch' || globalFetch) {
			callee = 'fetch'
		} else {
			callee = 'axios'
			if (axiosSub && axiosSub !== 'request') {
				defaultMethod = axiosSub.toUpperCase()
			}
		}

		let cursor = m.index + m[0].length
		while (cursor < masked.length && /\s/.test(masked[cursor])) cursor++

		if (masked[cursor] === '<') {
			const afterGeneric = skipGenericTypeArgs(masked, cursor)
			if (afterGeneric === -1) continue
			cursor = afterGeneric
			while (cursor < masked.length && /\s/.test(masked[cursor])) cursor++
		}

		if (masked[cursor] !== '(') continue
		const closeParen = findBalancedClose(masked, cursor, '(', ')')
		if (closeParen === -1) continue

		const maskedArgs = masked.slice(cursor + 1, closeParen)
		const rawArgs = raw.slice(cursor + 1, closeParen)
		const args = splitTopLevelArgs(maskedArgs, rawArgs)
		if (args.length === 0) continue

		const firstArgRaw = args[0].raw.trim()
		let extracted: { url: string; isDynamic: boolean } | null = null

		if (callee === 'axios' && firstArgRaw.startsWith('{')) {
			extracted = extractObjectPropertyUrl(firstArgRaw)
		} else if (callee === 'useAsyncData' || callee === 'useLazyAsyncData') {
			extracted = extractUrlFromExpression(firstArgRaw)
		} else {
			extracted = extractUrlFromExpression(firstArgRaw)
		}

		if (!extracted) continue

		const methodFromOpts =
			args.length > 1
				? extractMethodFromArgs(args.slice(1).map(a => a.raw).join(','))
				: (firstArgRaw.startsWith('{') ? extractMethodFromArgs(firstArgRaw) : undefined)

		const method = defaultMethod || methodFromOpts
		const lineStart = lineOffset + offsetToLine(lineStarts, m.index) - 1
		const lineEnd = lineOffset + offsetToLine(lineStarts, closeParen) - 1
		const callerName = findEnclosingCaller(scopes, lineStart)
		const dedupKey = `${callee}:${method || ''}:${extracted.url}:${lineStart}`
		if (seen.has(dedupKey)) continue
		seen.add(dedupKey)

		results.push({
			callee,
			url: extracted.url,
			...(method ? { method } : {}),
			...(callerName ? { callerName } : {}),
			lineStart,
			lineEnd,
			...(extracted.isDynamic ? { isDynamic: true } : {})
		})
	}
}

/**
 * Extracts client HTTP API calls ($fetch, useFetch, useAsyncData, fetch, axios)
 * from TypeScript, JavaScript, and Vue SFC files with call-site line ranges.
 */
export function extractClientHttpCalls(
	relPath: string,
	content: string,
	typesList: ITypeFact[] = [],
	options?: { deadlineMs?: number }
): IHttpCallFact[] {
	if (!content || !HTTP_CALL_SIGNAL_RE.test(content)) {
		return []
	}

	const results: IHttpCallFact[] = []
	const seen = new Set<string>()
	const isVue = relPath.endsWith('.vue')
	const scriptContent = isVue ? blankNonScriptSfcBlocks(content) : content
	const maskedScript = maskCommentsAndLiterals(scriptContent)
	const scriptLineStarts = buildLineStarts(scriptContent)
	const scopes = buildCallerScopes(typesList)

	scanHttpCallsInto(
		maskedScript,
		scriptContent,
		scriptLineStarts,
		1,
		scopes,
		results,
		seen,
		options?.deadlineMs
	)

	if (isVue) {
		const sections = extractSfcSections(content)
		if (sections.template && HTTP_CALL_SIGNAL_RE.test(sections.template.body)) {
			const tplBody = sections.template.body
			const tplBaseLine = offsetToLine(buildLineStarts(content), sections.template.bodyStartOffset)
			const tplLineStarts = buildLineStarts(tplBody)
			const exprRe = /\{\{([\s\S]*?)\}\}|(?:@|:|v-[a-zA-Z0-9_-]+)[a-zA-Z0-9_.:-]*\s*=\s*(?:"([^"]*)"|'([^']*)')/g
			let tm: RegExpExecArray | null
			while ((tm = exprRe.exec(tplBody)) !== null) {
				if (options?.deadlineMs !== undefined && Date.now() >= options.deadlineMs) break
				const expr = tm[1] ?? tm[2] ?? tm[3]
				if (!expr || !HTTP_CALL_SIGNAL_RE.test(expr)) continue
				const exprStartInTpl = tm.index + tm[0].indexOf(expr)
				const exprLineOffset = tplBaseLine + offsetToLine(tplLineStarts, exprStartInTpl) - 1
				const maskedExpr = maskCommentsAndLiterals(expr)
				const exprLineStarts = buildLineStarts(expr)
				scanHttpCallsInto(
					maskedExpr,
					expr,
					exprLineStarts,
					exprLineOffset,
					[],
					results,
					seen,
					options?.deadlineMs
				)
			}
		}
	}

	return results
}
