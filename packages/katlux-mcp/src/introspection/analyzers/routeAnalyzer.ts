/**
 * Nuxt server route analyzer and API route matcher.
 * Supports Nuxt 3/4 single applications, app/ directory, and monorepo workspaces (apps/*).
 */

import type { IRouteFact } from '../types.js'

const HTTP_METHODS = new Set(['get', 'post', 'put', 'delete', 'patch', 'head', 'options'])

/**
 * Checks if a relative file path represents a Nuxt server route handler.
 */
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

/**
 * Extracts route path, method, and catch-all status from a server file path.
 */
export function parseServerRoute(relPath: string): IRouteFact | undefined {
	const norm = relPath.replace(/\\/g, '/')
	if (!isServerRouteFile(norm)) return undefined

	const isApi = norm.includes('/server/api/') || norm.startsWith('server/api/')
	const marker = isApi ? '/server/api/' : '/server/routes/'
	const markerIndex = norm.indexOf(marker)
	const relToMarker = markerIndex >= 0 ? norm.slice(markerIndex + marker.length) : norm.replace(/^server\/(?:api|routes)\//, '')

	// Remove extension (.ts, .js, .mjs)
	const withoutExt = relToMarker.replace(/\.(ts|js|mjs)$/, '')
	const parts = withoutExt.split('/')

	// Check last segment for method suffix (e.g. list.post, [id].get)
	let lastPart = parts[parts.length - 1]
	let method: string | undefined
	const dotParts = lastPart.split('.')
	if (dotParts.length > 1 && HTTP_METHODS.has(dotParts[dotParts.length - 1].toLowerCase())) {
		method = dotParts.pop()!.toUpperCase()
		lastPart = dotParts.join('.')
		parts[parts.length - 1] = lastPart
	}

	// Transform [param] to :param and [...slug] to :slug*
	const transformedParts = parts.map(part => {
		if (part.startsWith('[...') && part.endsWith(']')) {
			return `:${part.slice(4, -1)}*`
		}
		if (part.startsWith('[') && part.endsWith(']')) {
			return `:${part.slice(1, -1)}`
		}
		return part
	})

	// Handle index route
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

/**
 * Matches a query/provider API url against known project routes.
 * Returns exact match (preferring GET/POST/default over DELETE/PUT) or candidate matches for dynamic URLs.
 */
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

	// 1. Exact path match (collect all method handlers for the route and pick highest priority method)
	const exactMatches = routes
		.filter(r => r.path === cleanTarget)
		.sort((a, b) => getMethodRank(a.method) - getMethodRank(b.method))
	if (exactMatches.length > 0) {
		return {
			matched: exactMatches[0],
			allMatched: exactMatches
		}
	}

	// 2. Param route match (e.g. cleanTarget = /api/orders/123, r.path = /api/orders/:id)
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

	// 3. Dynamic prefix match (e.g. /api/${entity} or dynamic:entity)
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

