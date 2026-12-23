/**
 * Non-Nuxt server route extractor for Hono, Express, and Fastify router handlers.
 */

import { buildLineStarts, offsetToLine } from '../callSiteAnalyzer.js'
import { findBalancedClose, maskCommentsAndLiterals } from '../typeAnalyzer/masking.js'
import { extractRouteContract } from './contractExtractor.js'
import { skipGenericTypeArgs, splitTopLevelArgs } from './shared.js'
import type { IRouteFact } from '@katlux/mcp-core/types'

const FRAMEWORK_SIGNAL_RE = /(?:from\s+['"](?:hono(?:\/[^'"]*)?|express|fastify)['"]|require\s*\(\s*['"](?:hono|express|fastify)['"]\s*\)|\bnew\s+Hono\b|\bexpress\s*\(|\bexpress\.Router\s*\(|\bFastify\s*\(|\bfastify\s*\(|\bFastifyInstance\b|\bFastifyRequest\b|\bFastifyReply\b)/
const NON_ROUTER_RECEIVERS = new Set([
	'axios',
	'redis',
	'cache',
	'map',
	'set',
	'weakmap',
	'headers',
	'searchparams',
	'urlsearchparams',
	'params',
	'query',
	'storage',
	'localstorage',
	'sessionstorage',
	'cookies',
	'reflect',
	'object',
	'store'
])

function detectPrimaryFramework(content: string): 'hono' | 'express' | 'fastify' | undefined {
	if (/from\s+['"]hono|\bnew\s+Hono\b|require\s*\(\s*['"]hono/.test(content)) return 'hono'
	if (/from\s+['"]fastify|\bFastify\s*\(|\bFastifyInstance\b|require\s*\(\s*['"]fastify/.test(content)) return 'fastify'
	if (/from\s+['"]express|\bexpress\s*\(|\bexpress\.Router\s*\(|\bRouter\s*\(|require\s*\(\s*['"]express/.test(content)) return 'express'
	return undefined
}

function joinRoutePath(basePath: string, routePath: string): string {
	const raw = `${basePath || ''}/${routePath || ''}`.replace(/\/+/g, '/')
	if (raw.length > 1 && raw.endsWith('/')) {
		return raw.slice(0, -1)
	}
	return raw || '/'
}

function extractStringLiteral(rawExpr: string): string | null {
	const trimmed = rawExpr.trim()
	const m = trimmed.match(/^(['"`])((?:\\.|(?!\1)[\s\S])*)\1$/)
	if (!m) return null
	return m[2]
}

function findNamedHandlerBody(masked: string, raw: string, handlerName: string): string {
	if (!/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(handlerName)) return ''
	const fnRe = new RegExp(
		`\\b(?:(?:async\\s+)?function\\s+${handlerName}\\b|(?:const|let|var)\\s+${handlerName}\\s*=\\s*(?:async\\s*)?(?:\\([^)]*\\)|[a-zA-Z_$][a-zA-Z0-9_$]*))`
	)
	const m = fnRe.exec(masked)
	if (!m) return ''
	const braceIdx = masked.indexOf('{', m.index + m[0].length)
	if (braceIdx === -1) return ''
	const closeIdx = findBalancedClose(masked, braceIdx, '{', '}')
	if (closeIdx === -1) return ''
	return raw.slice(m.index, closeIdx + 1)
}

function collectBasePaths(raw: string): Map<string, string> {
	const basePaths = new Map<string, string>()
	const basePathRe = /\b(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*[^\n;]*\.basePath\s*\(\s*(['"`])([^'"`]+)\2\s*\)/g
	let m: RegExpExecArray | null
	while ((m = basePathRe.exec(raw)) !== null) {
		basePaths.set(m[1], m[3])
	}
	return basePaths
}

function collectChainedExpressRoutes(
	masked: string,
	raw: string,
	lineStarts: number[],
	basePaths: Map<string, string>,
	framework: 'hono' | 'express' | 'fastify',
	results: IRouteFact[],
	seen: Set<string>,
	deadlineMs?: number
): void {
	const routeChainRe = /\b([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\.\s*route\s*\(/g
	let m: RegExpExecArray | null
	let iter = 0
	while ((m = routeChainRe.exec(masked)) !== null) {
		if ((++iter & 63) === 0 && deadlineMs !== undefined && Date.now() >= deadlineMs) break
		const receiver = m[1]
		if (NON_ROUTER_RECEIVERS.has(receiver.toLowerCase())) continue

		const openParen = m.index + m[0].length - 1
		const closeParen = findBalancedClose(masked, openParen, '(', ')')
		if (closeParen === -1) continue

		const pathLit = extractStringLiteral(raw.slice(openParen + 1, closeParen))
		if (!pathLit || !pathLit.startsWith('/')) continue

		const base = basePaths.get(receiver) || ''
		const fullPath = joinRoutePath(base, pathLit)
		let cursor = closeParen + 1

		while (cursor < masked.length) {
			while (cursor < masked.length && /\s/.test(masked[cursor])) cursor++
			if (masked[cursor] !== '.') break
			cursor++
			while (cursor < masked.length && /\s/.test(masked[cursor])) cursor++
			const methodMatch = masked.slice(cursor, cursor + 12).match(/^(get|post|put|patch|delete|head|options|all)\b/)
			if (!methodMatch) break
			const methodName = methodMatch[1]
			cursor += methodName.length
			while (cursor < masked.length && /\s/.test(masked[cursor])) cursor++
			if (masked[cursor] === '<') {
				const afterGen = skipGenericTypeArgs(masked, cursor)
				if (afterGen === -1) break
				cursor = afterGen
				while (cursor < masked.length && /\s/.test(masked[cursor])) cursor++
			}
			if (masked[cursor] !== '(') break
			const methodClose = findBalancedClose(masked, cursor, '(', ')')
			if (methodClose === -1) break

			const handlerRaw = raw.slice(cursor + 1, methodClose).trim()
			const extraHandlerBody = findNamedHandlerBody(masked, raw, handlerRaw)
			const lineStart = offsetToLine(lineStarts, m.index)
			const lineEnd = offsetToLine(lineStarts, methodClose)
			const method = methodName === 'all' ? undefined : methodName.toUpperCase()
			const dedupKey = `${method || 'ALL'}:${fullPath}:${lineStart}`
			if (!seen.has(dedupKey)) {
				seen.add(dedupKey)
				const contract = extractRouteContract(`${raw.slice(cursor, methodClose + 1)}\n${extraHandlerBody}`, fullPath)
				results.push({
					path: fullPath,
					...(method ? { method } : {}),
					framework,
					lineStart,
					lineEnd,
					isCatchAll: fullPath.includes('*'),
					...(contract ? { contract } : {})
				})
			}
			cursor = methodClose + 1
		}
	}
}

/**
 * Extracts Hono, Express, and Fastify router handler definitions and contracts.
 */
export function extractFrameworkRoutes(
	_relPath: string,
	content: string,
	options?: { deadlineMs?: number }
): IRouteFact[] {
	if (!content || !FRAMEWORK_SIGNAL_RE.test(content)) {
		return []
	}

	const framework = detectPrimaryFramework(content)
	if (!framework) return []

	const masked = maskCommentsAndLiterals(content)
	const lineStarts = buildLineStarts(content)
	const basePaths = collectBasePaths(content)
	const results: IRouteFact[] = []
	const seen = new Set<string>()

	// 1. Express chained router.route('/path').get(...).post(...)
	collectChainedExpressRoutes(masked, content, lineStarts, basePaths, framework, results, seen, options?.deadlineMs)

	// 2. Fastify fastify.route({ method, url, handler })
	const fastifyRouteRe = /\b([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\.\s*route\s*(?:<[^>]+>)?\s*\(\s*\{/g
	let match: RegExpExecArray | null
	let iter = 0
	while ((match = fastifyRouteRe.exec(masked)) !== null) {
		if ((++iter & 63) === 0 && options?.deadlineMs !== undefined && Date.now() >= options.deadlineMs) break
		const receiver = match[1]
		if (NON_ROUTER_RECEIVERS.has(receiver.toLowerCase())) continue

		const openParen = content.indexOf('(', match.index)
		const closeParen = openParen !== -1 ? findBalancedClose(masked, openParen, '(', ')') : -1
		if (closeParen === -1) continue

		const callRaw = content.slice(match.index, closeParen + 1)
		const urlMatch = callRaw.match(/\burl\s*:\s*(['"`])([^'"`]+)\1/)
		if (!urlMatch || !urlMatch[2].startsWith('/')) continue

		const fullPath = joinRoutePath(basePaths.get(receiver) || '', urlMatch[2])
		const lineStart = offsetToLine(lineStarts, match.index)
		const lineEnd = offsetToLine(lineStarts, closeParen)

		const methodArrayMatch = callRaw.match(/\bmethod\s*:\s*\[([^\]]+)\]/)
		const methodSingleMatch = callRaw.match(/\bmethod\s*:\s*(['"`])([a-zA-Z]+)\1/)
		const methods: Array<string | undefined> = []
		if (methodArrayMatch) {
			for (const item of methodArrayMatch[1].split(',')) {
				const lit = extractStringLiteral(item)
				if (lit) methods.push(lit.toUpperCase())
			}
		} else if (methodSingleMatch) {
			methods.push(methodSingleMatch[2].toUpperCase())
		} else {
			methods.push(undefined)
		}

		const genericMatch = callRaw.match(/route\s*<([\s\S]*?)>\s*\(/)
		const contract = extractRouteContract(callRaw, fullPath, {
			fastifyGenericRaw: genericMatch?.[1]
		})

		for (const method of methods) {
			const dedupKey = `${method || 'ALL'}:${fullPath}:${lineStart}`
			if (seen.has(dedupKey)) continue
			seen.add(dedupKey)
			results.push({
				path: fullPath,
				...(method ? { method } : {}),
				framework,
				lineStart,
				lineEnd,
				isCatchAll: fullPath.includes('*'),
				...(contract ? { contract } : {})
			})
		}
	}

	// 3. Hono app.on('GET' | ['GET', 'POST'], '/path', handler)
	const honoOnRe = /\b([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\.\s*on\s*\(/g
	iter = 0
	while ((match = honoOnRe.exec(masked)) !== null) {
		if ((++iter & 63) === 0 && options?.deadlineMs !== undefined && Date.now() >= options.deadlineMs) break
		const receiver = match[1]
		if (NON_ROUTER_RECEIVERS.has(receiver.toLowerCase())) continue
		const openParen = match.index + match[0].length - 1
		const closeParen = findBalancedClose(masked, openParen, '(', ')')
		if (closeParen === -1) continue

		const args = splitTopLevelArgs(masked.slice(openParen + 1, closeParen), content.slice(openParen + 1, closeParen))
		if (args.length < 3) continue
		const pathLit = extractStringLiteral(args[1].raw)
		if (!pathLit || !pathLit.startsWith('/')) continue

		const fullPath = joinRoutePath(basePaths.get(receiver) || '', pathLit)
		const methods: string[] = []
		const arrMatch = args[0].raw.trim().match(/^\[([\s\S]+)\]$/)
		if (arrMatch) {
			for (const item of arrMatch[1].split(',')) {
				const lit = extractStringLiteral(item)
				if (lit) methods.push(lit.toUpperCase())
			}
		} else {
			const single = extractStringLiteral(args[0].raw)
			if (single) methods.push(single.toUpperCase())
		}
		if (methods.length === 0) continue

		const lineStart = offsetToLine(lineStarts, match.index)
		const lineEnd = offsetToLine(lineStarts, closeParen)
		const contract = extractRouteContract(content.slice(match.index, closeParen + 1), fullPath)

		for (const method of methods) {
			const dedupKey = `${method}:${fullPath}:${lineStart}`
			if (seen.has(dedupKey)) continue
			seen.add(dedupKey)
			results.push({
				path: fullPath,
				method,
				framework,
				lineStart,
				lineEnd,
				isCatchAll: fullPath.includes('*'),
				...(contract ? { contract } : {})
			})
		}
	}

	// 4. Standard router.<method>(path, ...handlers) (Hono, Express, Fastify)
	const methodCallRe = /(?:([a-zA-Z_$][a-zA-Z0-9_$]*)|(\)))\s*\.\s*(get|post|put|patch|delete|head|options|all)\s*(?=<|\()/g
	let chainRootBase = ''
	let lastChainClose = -1
	iter = 0
	while ((match = methodCallRe.exec(masked)) !== null) {
		if ((++iter & 63) === 0 && options?.deadlineMs !== undefined && Date.now() >= options.deadlineMs) break

		const receiver = match[1]
		const isChained = Boolean(match[2])
		const methodName = match[3]

		if (receiver) {
			if (NON_ROUTER_RECEIVERS.has(receiver.toLowerCase())) continue
			chainRootBase = basePaths.get(receiver) || ''
		} else if (isChained) {
			const parenPos = match.index
			if (parenPos > lastChainClose + 8) {
				chainRootBase = ''
			}
		}

		let cursor = match.index + match[0].length
		let genericRaw: string | undefined
		if (masked[cursor] === '<') {
			const afterGen = skipGenericTypeArgs(masked, cursor)
			if (afterGen === -1) continue
			genericRaw = content.slice(cursor + 1, afterGen - 1)
			cursor = afterGen
			while (cursor < masked.length && /\s/.test(masked[cursor])) cursor++
		}

		if (masked[cursor] !== '(') continue
		const closeParen = findBalancedClose(masked, cursor, '(', ')')
		if (closeParen === -1) continue
		lastChainClose = closeParen

		const args = splitTopLevelArgs(masked.slice(cursor + 1, closeParen), content.slice(cursor + 1, closeParen))
		if (args.length < 2) continue

		const pathLit = extractStringLiteral(args[0].raw)
		if (!pathLit || !pathLit.startsWith('/')) continue

		const fullPath = joinRoutePath(chainRootBase, pathLit)
		const lineStart = offsetToLine(lineStarts, receiver ? match.index : cursor)
		const lineEnd = offsetToLine(lineStarts, closeParen)
		const method = methodName === 'all' ? undefined : methodName.toUpperCase()
		const dedupKey = `${method || 'ALL'}:${fullPath}:${lineStart}`
		if (seen.has(dedupKey)) continue
		seen.add(dedupKey)

		const lastArgRaw = args[args.length - 1].raw.trim()
		const extraHandlerBody = findNamedHandlerBody(masked, content, lastArgRaw)
		const sliceRaw = `${content.slice(match.index, closeParen + 1)}\n${extraHandlerBody}`
		const contract = extractRouteContract(sliceRaw, fullPath, {
			fastifyGenericRaw: genericRaw
		})

		results.push({
			path: fullPath,
			...(method ? { method } : {}),
			framework,
			lineStart,
			lineEnd,
			isCatchAll: fullPath.includes('*'),
			...(contract ? { contract } : {})
		})
	}

	return results.sort((a, b) => (a.lineStart ?? 0) - (b.lineStart ?? 0))
}
