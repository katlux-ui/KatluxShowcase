export default defineEventHandler(async (event) => {
	const results: Array<{ key: string, type: string, strategy: string, lifetime: number, data: any }> = []

	// Session Cache (Server Side)
	const globalAny = globalThis as any
	const sessionStorageMap = globalAny._sessionCacheStorage as Map<string, Map<string, any>>
	if (sessionStorageMap) {
		const cookieVal = getCookie(event, 'cache:_session_id')
		let sessionId: string | undefined

		if (cookieVal) {
			try {
				// The cookie is stored as a JSON object (ICacheEntry) by CCookieCache
				const decoded = decodeURIComponent(cookieVal)
				if (decoded.startsWith('j:')) {
					sessionId = JSON.parse(decoded.substring(2)).data
				} else {
					sessionId = JSON.parse(decoded).data
				}
			} catch (e) {
				// Fallback to raw value if not JSON
				sessionId = cookieVal
			}
		}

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
	}

	// Application Cache (Server Side)
	try {
		const { CApplicationCache } = await import('~/components/NUIToolkit/services/CacheProvider/CApplicationCache')
		const appCache = CApplicationCache.debugStorage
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
		// Ignore if unable to load CApplicationCache
	}

	return results
})
