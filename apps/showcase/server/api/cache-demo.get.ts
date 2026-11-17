import { CApplicationCache, CServerSessionCache } from '@katlux/providers'

let requestSequence = 0

interface ICacheDemoPayload {
	strategy: string
	key: string
	requestSeq: number
	generatedAt: string
	items: Array<{ id: number; label: string }>
}

const SERVER_STRATEGIES = {
	ServerSession: {
		getProvider: () => CServerSessionCache.getInstance(),
		storageTarget: 'SessionStorage (Server Session)',
	},
	Application: {
		getProvider: () => CApplicationCache.getInstance(),
		storageTarget: 'Server Application Map',
	},
} as const

function buildLivePayload(strategy: string, key: string): ICacheDemoPayload {
	requestSequence += 1
	return {
		strategy,
		key,
		requestSeq: requestSequence,
		generatedAt: new Date().toISOString(),
		items: [
			{ id: 1, label: 'Katlux Cache Record A' },
			{ id: 2, label: 'Katlux Cache Record B' },
		],
	}
}

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const strategy = typeof query.strategy === 'string' && query.strategy.trim() ? query.strategy.trim() : 'Memory'
	const key = typeof query.key === 'string' && query.key.trim() ? query.key.trim() : 'demo_cache_key'
	const bust = query.bust === '1' || query.bust === 'true'
	const clear = query.clear === '1' || query.clear === 'true'
	const parsedTtl = Number(query.ttl)
	const ttlMs = Number.isFinite(parsedTtl) ? Math.min(300_000, Math.max(5_000, parsedTtl)) : 30_000

	if (typeof setResponseHeader === 'function') {
		setResponseHeader(event, 'Cache-Control', 'no-store')
	}

	const serverConfig = SERVER_STRATEGIES[strategy as keyof typeof SERVER_STRATEGIES]
	if (serverConfig) {
		const cache = serverConfig.getProvider()
		if (clear) {
			await cache.remove(key, event)
			return {
				hit: false,
				busted: false,
				cleared: true,
				key,
				strategy,
				storageTarget: serverConfig.storageTarget,
				durationMs: 0,
				remainingTtlMs: null,
				payload: null,
			}
		}

		if (bust) {
			await cache.remove(key, event)
		}

		const t0 = performance.now()
		const cached = await cache.get<ICacheDemoPayload>(key, event)
		if (cached) {
			const elapsed = Number((performance.now() - t0).toFixed(2))
			const remainingTtlMs = await cache.getRemainingTime(key, event)
			return {
				hit: true,
				busted: false,
				cleared: false,
				key,
				strategy,
				storageTarget: serverConfig.storageTarget,
				durationMs: elapsed,
				remainingTtlMs,
				payload: cached,
			}
		}

		const freshPayload = buildLivePayload(strategy, key)
		await cache.set(key, freshPayload, ttlMs, event)
		const elapsed = Number((performance.now() - t0).toFixed(2))
		const remainingTtlMs = await cache.getRemainingTime(key, event)
		return {
			hit: false,
			busted: bust,
			cleared: false,
			key,
			strategy,
			storageTarget: serverConfig.storageTarget,
			durationMs: elapsed,
			remainingTtlMs,
			payload: freshPayload,
		}
	}

	return {
		hit: false,
		busted: bust,
		cleared: false,
		key,
		strategy,
		storageTarget: 'Source Endpoint',
		durationMs: 0,
		remainingTtlMs: ttlMs,
		payload: buildLivePayload(strategy, key),
	}
})

