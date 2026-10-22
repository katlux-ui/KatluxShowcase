import { defineEventHandler, createError, getCookie } from 'h3'
import { CServerSessionCache } from '@katlux/providers'
import { CApplicationCache } from '@katlux/providers'

export default defineEventHandler(async (event) => {
	// Guard: never expose internal cache snapshots in production environments
	const meta = import.meta as unknown as { dev?: boolean }
	if (process.env.NODE_ENV === 'production' || (typeof meta.dev !== 'undefined' && !meta.dev)) {
		throw createError({
			statusCode: 404,
			statusMessage: 'Not Found'
		})
	}

	const results: Array<{ key: string, type: string, strategy: string, lifetime: number, data: unknown }> = []

	// 1. Session Cache (Server Side)
	try {
		const sessionStorageMap = CServerSessionCache.getSnapshot()
		if (sessionStorageMap) {
			const cookieVal = getCookie(event, '_session_id') || getCookie(event, 'cache:_session_id')
			let sessionId: string | undefined

			if (cookieVal) {
				try {
					const decoded = decodeURIComponent(cookieVal)
					// Handle "j:" prefix if using something like cookie-parser style or just raw JSON
					if (decoded.startsWith('j:')) {
						sessionId = JSON.parse(decoded.substring(2)).data
					} else {
						sessionId = JSON.parse(decoded).data
					}
				} catch (e) {
					sessionId = cookieVal
				}
			}

			// If we have a sessionId, show entries for THIS user
			if (sessionId && sessionStorageMap.has(sessionId)) {
				const sessionData = sessionStorageMap.get(sessionId)
				if (sessionData) {
					for (const [key, entry] of sessionData.entries()) {
						if (key.startsWith('cache:')) {
							results.push({
								key: key.substring(6),
								type: 'Server',
								strategy: 'Session',
								lifetime: Math.max(0, (entry.timestamp + entry.lifetime) - Date.now()),
								data: entry.data
							})
						}
					}
				}
			}

			// Optional: Also look for entries in ALL sessions? 
			// For now, let's just stick to the current user's session for the viewer to match what they see.
		}
	} catch (e) {
		console.error('Debug API: Failed to read Session Cache', e)
	}

	// 2. Application Cache (Server Side)
	try {
		const appCache = CApplicationCache.getSnapshot()
		if (appCache) {
			for (const [key, entry] of appCache.entries()) {
				if (key.startsWith('cache:')) {
					results.push({
						key: key.substring(6),
						type: 'Server',
						strategy: 'Application',
						lifetime: Math.max(0, (entry.timestamp + entry.lifetime) - Date.now()),
						data: entry.data
					})
				}
			}
		}
	} catch (e) {
		console.error('Debug API: Failed to read Application Cache', e)
	}

	return results
})
