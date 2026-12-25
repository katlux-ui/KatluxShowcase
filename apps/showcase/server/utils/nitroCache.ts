export const NITRO_API_CACHE_GROUP = 'api'
export const DEFAULT_API_CACHE_MAX_AGE_SECONDS = 3600

type TServerEvent = Parameters<typeof getQuery>[0]

export function hasBustQueryParam(event: TServerEvent): boolean {
	const bust = getQuery(event).bust
	if (Array.isArray(bust)) {
		return bust.some((v) => v !== undefined && v !== null && v !== '' && v !== '0' && v !== 'false')
	}
	return bust !== undefined && bust !== null && bust !== '' && bust !== '0' && bust !== 'false'
}

export function buildNormalizedQueryKey(query: Record<string, unknown>): string {
	const normalized: Record<string, unknown> = {}
	for (const key of Object.keys(query).sort()) {
		if (key === 'bust') continue
		const value = query[key]
		if (value !== undefined) {
			normalized[key] = value
		}
	}
	return JSON.stringify(normalized)
}

export function createGetOnlyCacheOptions(
	name: string,
	maxAge: number = DEFAULT_API_CACHE_MAX_AGE_SECONDS
) {
	return {
		group: NITRO_API_CACHE_GROUP,
		name,
		maxAge,
		swr: true,
		shouldBypassCache: (event: TServerEvent): boolean => {
			if (event.method && event.method !== 'GET') {
				return true
			}
			return hasBustQueryParam(event)
		},
		getKey: (event: TServerEvent): string => {
			return buildNormalizedQueryKey(getQuery(event) as Record<string, unknown>)
		},
	}
}

export async function invalidateNitroApiCache(name: string): Promise<void> {
	try {
		if (typeof useStorage !== 'function') return
		const storage = useStorage('cache')
		const prefix = `${NITRO_API_CACHE_GROUP}:${name}:`
		const keys = await storage.getKeys(prefix)
		if (Array.isArray(keys) && keys.length > 0) {
			await Promise.all(keys.map((key) => storage.removeItem(key)))
		}
	} catch {
		// Ignore Nitro storage invalidation errors in stateless/test environments
	}
}
