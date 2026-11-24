import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import type { ICacheEntry } from '../../services/types'
import { CBrowserSessionCache } from '../../services/CacheProvider/CBrowserSessionCache'
import { CacheProviderFactory } from '../../services/CacheProvider/CacheProviderFactory'
import { ECacheStrategy } from '../../services/types'

const PREFIX = 'bscache:'

const makeEntry = <T>(data: T, lifetime: number, ageMs = 0): ICacheEntry<T> => ({
	data,
	timestamp: Date.now() - ageMs,
	lifetime,
})

// ─────────────────────────────────────────────────────────────────────────────

describe('CBrowserSessionCache', () => {
	beforeEach(() => {
		sessionStorage.clear()
		CBrowserSessionCache['instance'] = null
		CacheProviderFactory.clearInstances()
	})

	// ─── SSR guard (typeof window === 'undefined') ────────────────────────────

	describe('SSR guard — server-side no-ops', () => {
		afterEach(() => {
			vi.unstubAllGlobals()
		})

		it('get() returns null on the server', async () => {
			vi.stubGlobal('window', undefined)
			const cache = new CBrowserSessionCache()
			const result = await cache.get('any-key')
			expect(result).toBeNull()
		})

		it('set() on the server writes to SSR payload only', async () => {
			vi.stubGlobal('window', undefined)
			const cache = new CBrowserSessionCache()
			const payload: Record<string, any> = {}
			const ctx = { payload: { data: payload } }

			await cache.set('ssr-key', { hello: 'world' }, 60_000, ctx)

			expect(payload[PREFIX + 'ssr-key']).toBeDefined()
			expect(payload[PREFIX + 'ssr-key'].data).toEqual({ hello: 'world' })
		})

		it('set() on the server is a no-op when no context is provided', async () => {
			vi.stubGlobal('window', undefined)
			const cache = new CBrowserSessionCache()
			// Should not throw
			await expect(cache.set('ghost', 'data', 60_000)).resolves.toBeUndefined()
		})

		it('remove() is a no-op on the server', async () => {
			vi.stubGlobal('window', undefined)
			const cache = new CBrowserSessionCache()
			await expect(cache.remove('key')).resolves.toBeUndefined()
		})

		it('getKeyList() returns empty array on the server', async () => {
			vi.stubGlobal('window', undefined)
			const cache = new CBrowserSessionCache()
			expect(await cache.getKeyList()).toEqual([])
		})
	})

	// ─── Client path — happy path ─────────────────────────────────────────────

	describe('Client path (sessionStorage)', () => {
		it('set and get round-trips a value within its lifetime', async () => {
			const cache = new CBrowserSessionCache()
			await cache.set('my-key', { value: 42 }, 60_000)
			const result = await cache.get<{ value: number }>('my-key')
			expect(result).toEqual({ value: 42 })
		})

		it('get returns null for an expired entry and removes it from sessionStorage', async () => {
			const cache = new CBrowserSessionCache()
			const expiredEntry: ICacheEntry<string> = makeEntry('stale', 1, 500)
			sessionStorage.setItem(PREFIX + 'stale-key', JSON.stringify(expiredEntry))

			const result = await cache.get('stale-key')
			expect(result).toBeNull()
			expect(sessionStorage.getItem(PREFIX + 'stale-key')).toBeNull()
		})

		it('get returns null for a missing key', async () => {
			const cache = new CBrowserSessionCache()
			expect(await cache.get('nonexistent')).toBeNull()
		})

		it('remove deletes the targeted key from sessionStorage', async () => {
			const cache = new CBrowserSessionCache()
			await cache.set('keep', 'yes', 60_000)
			await cache.set('del', 'gone', 60_000)

			await cache.remove('del')

			expect(await cache.get<string>('keep')).toBe('yes')
			expect(await cache.get('del')).toBeNull()
		})

		it('removeByPrefix deletes all matching keys, leaving others intact', async () => {
			const cache = new CBrowserSessionCache()
			await cache.set('api:users:1', 'u1', 60_000)
			await cache.set('api:users:2', 'u2', 60_000)
			await cache.set('api:orders:1', 'o1', 60_000)

			await cache.removeByPrefix('api:users:')

			expect(await cache.get('api:users:1')).toBeNull()
			expect(await cache.get('api:users:2')).toBeNull()
			expect(await cache.get<string>('api:orders:1')).toBe('o1')
		})

		it('getRemainingTime returns positive ms for a live entry', async () => {
			const cache = new CBrowserSessionCache()
			await cache.set('ttl-key', 'data', 60_000)
			const remaining = await cache.getRemainingTime('ttl-key')
			expect(remaining).not.toBeNull()
			expect(remaining!).toBeGreaterThan(0)
			expect(remaining!).toBeLessThanOrEqual(60_000)
		})

		it('getRemainingTime returns null for a missing key', async () => {
			const cache = new CBrowserSessionCache()
			expect(await cache.getRemainingTime('missing')).toBeNull()
		})

		it('cleanupExpired removes expired entries without touching live ones', async () => {
			const cache = new CBrowserSessionCache()
			await cache.set('live', 'ok', 60_000)
			sessionStorage.setItem(PREFIX + 'dead', JSON.stringify(makeEntry('x', 1, 100)))

			await cache.cleanupExpired()

			expect(sessionStorage.getItem(PREFIX + 'dead')).toBeNull()
			expect(await cache.get<string>('live')).toBe('ok')
		})

		it('getKeyList returns all stored bscache: keys without prefix', async () => {
			const cache = new CBrowserSessionCache()
			await cache.set('k1', 'a', 60_000)
			await cache.set('k2', 'b', 60_000)
			const keys = await cache.getKeyList()
			expect(keys).toContain('k1')
			expect(keys).toContain('k2')
		})
	})

	// ─── Hydration: SSR payload → sessionStorage ──────────────────────────────

	describe('Hydration (SSR payload → sessionStorage)', () => {
		it('promotes a valid SSR payload entry into sessionStorage on first get()', async () => {
			const cache = new CBrowserSessionCache()
			const entry = makeEntry({ user: 'hydrated' }, 60_000)
			const prefixedKey = PREFIX + 'hydrated-key'

			// Mock getSSRPayload to return our entry
			const hydrationMod = await import('../../services/hydration')
			vi.spyOn(hydrationMod, 'getSSRPayload').mockReturnValue({ [prefixedKey]: entry })

			const result = await cache.get<{ user: string }>('hydrated-key')

			expect(result).toEqual({ user: 'hydrated' })
			// Must be promoted into sessionStorage for subsequent reads
			expect(sessionStorage.getItem(prefixedKey)).not.toBeNull()

			vi.restoreAllMocks()
		})

		it('does NOT hydrate an expired SSR payload entry', async () => {
			const cache = new CBrowserSessionCache()
			const expiredEntry = makeEntry({ user: 'stale' }, 1, 500) // expired 500ms ago
			const prefixedKey = PREFIX + 'expired-hydrate'

			const hydrationMod = await import('../../services/hydration')
			vi.spyOn(hydrationMod, 'getSSRPayload').mockReturnValue({ [prefixedKey]: expiredEntry })

			const result = await cache.get('expired-hydrate')

			expect(result).toBeNull()
			expect(sessionStorage.getItem(prefixedKey)).toBeNull()

			vi.restoreAllMocks()
		})
	})

	// ─── CacheProviderFactory integration ────────────────────────────────────

	describe('CacheProviderFactory integration', () => {
		it('ECacheStrategy.BrowserSession resolves to CBrowserSessionCache', async () => {
			const provider = await CacheProviderFactory.getProvider(ECacheStrategy.BrowserSession)
			expect(provider).toBeInstanceOf(CBrowserSessionCache)
		})

		it('returns the same singleton instance on subsequent calls', async () => {
			const p1 = await CacheProviderFactory.getProvider(ECacheStrategy.BrowserSession)
			const p2 = await CacheProviderFactory.getProvider(ECacheStrategy.BrowserSession)
			expect(p1).toBe(p2)
		})
	})
})
