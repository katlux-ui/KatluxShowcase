/**
 * Server route analyzer and API route matcher.
 */

import type { IRouteFact } from '../types.js'

const HTTP_METHODS = new Set(['get', 'post', 'put', 'delete', 'patch', 'head', 'options'])

export function isServerRouteFile(relPath: string): boolean {
	const norm = relPath.replace(/\\/g, '/')
	if (norm.endsWith('.spec.ts') || norm.endsWith('.test.ts') || norm.endsWith('.d.ts')) {
		return false
	}
	return (
		norm.includes('/server/api/') ||
		norm.startsWith('server/api/') ||
		norm.includes('/server/routes/') ||
		norm.startsWith('server/routes/')
	)
}

export function parseServerRoute(relPath: string): IRouteFact | undefined {
	const norm = relPath.replace(/\\/g, '/')
	if (!isServerRouteFile(norm)) return undefined

	const isApi = norm.includes('/server/api/') || norm.startsWith('server/api/')
	const marker = isApi ? '/server/api/' : '/server/routes/'
	const markerIndex = norm.indexOf(marker)
	const relToMarker = markerIndex >= 0 ? norm.slice(markerIndex + marker.length) : norm.replace(/^server\/(?:api|routes)\//, '')

	const withoutExt = relToMarker.replace(/\.(ts|js|mjs)$/, '')
	const parts = withoutExt.split('/')

	let lastPart = parts[parts.length - 1]
	let method: string | undefined
	const dotParts = lastPart.split('.')
	if (dotParts.length > 1 && HTTP_METHODS.has(dotParts[dotParts.length - 1].toLowerCase())) {
		method = dotParts.pop()!.toUpperCase()
		lastPart = dotParts.join('.')
		parts[parts.length - 1] = lastPart
	}

	const transformedParts = parts.map(part => {
		if (part.startsWith('[...') && part.endsWith(']')) {
			return `:${part.slice(4, -1)}*`
		}
		if (part.startsWith('[') && part.endsWith(']')) {
			return `:${part.slice(1, -1)}`
		}
		return part
	})

	if (transformedParts[transformedParts.length - 1] === 'index') {
		transformedParts.pop()
	}

	const routeSuffix = transformedParts.join('/')
	const fullPath = isApi
		? `/api${routeSuffix ? '/' + routeSuffix : ''}`
		: `/${routeSuffix}`

	const isCatchAll = fullPath.includes('*')

	return {
		path: fullPath || '/',
		method,
		isCatchAll
	}
}

function getMethodRank(method?: string): number {
	if (!method) return 0
	const upper = method.toUpperCase()
	if (upper === 'GET') return 1
	if (upper === 'POST') return 2
	if (upper === 'PUT' || upper === 'PATCH') return 3
	if (upper === 'DELETE') return 4
	return 5
}

export function matchApiRoute(
	targetUrl: string,
	routes: Array<{ path: string; method?: string; filePath: string; lineStart?: number; lineEnd?: number }>
): {
	matched?: { path: string; method?: string; filePath: string; lineStart?: number; lineEnd?: number }
	allMatched?: Array<{ path: string; method?: string; filePath: string; lineStart?: number; lineEnd?: number }>
	candidates?: string[]
} {
	if (!targetUrl) return {}

	const cleanTarget = targetUrl.split('?')[0].trim()

	const exactMatches = routes
		.filter(r => r.path === cleanTarget)
		.sort((a, b) => getMethodRank(a.method) - getMethodRank(b.method))
	if (exactMatches.length > 0) {
		return {
			matched: exactMatches[0],
			allMatched: exactMatches
		}
	}

	const paramMatches = routes
		.filter(r => {
			if (!r.path.includes(':')) return false
			const routeRegexStr = '^' + r.path
				.replace(/:[a-zA-Z0-9_]+\*/g, '.*')
				.replace(/:[a-zA-Z0-9_]+/g, '[^/]+') + '$'
			return new RegExp(routeRegexStr).test(cleanTarget)
		})
		.sort((a, b) => getMethodRank(a.method) - getMethodRank(b.method))
	if (paramMatches.length > 0) {
		return {
			matched: paramMatches[0],
			allMatched: paramMatches
		}
	}

	let prefix = cleanTarget
	if (prefix.includes('${')) {
		prefix = prefix.split('${')[0]
	} else if (prefix.startsWith('<dynamic:')) {
		prefix = '/api/'
	}

	if (prefix.length > 1) {
		const candidates: string[] = []
		for (const r of routes) {
			if (r.path.startsWith(prefix) || r.filePath.includes(cleanTarget.replace(/[^a-zA-Z0-9]/g, ''))) {
				candidates.push(r.filePath)
			}
		}
		if (candidates.length > 0) {
			return { candidates: Array.from(new Set(candidates)) }
		}
	}

	return {}
}

