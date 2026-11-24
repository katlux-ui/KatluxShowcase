import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { ACacheProvider } from '../../services/CacheProvider/ACacheProvider'

// ─── Minimal in-memory cache stub ───────────────────────────────────────────
// ACacheProvider calls cleanupExpired() in its constructor, before subclass field
// initializers run. We initialise store in the declaration AND guard cleanupExpired.
class StubCache extends ACacheProvider {
	private store = new Map<string, { data: any; timestamp: number; lifetime: number }>()

	async get<T>(key: string): Promise<T | null> {
		const entry = this.store.get(key)
		if (!entry) return null
		if (Date.now() - entry.timestamp > entry.lifetime) {
			this.store.delete(key)
			return null
		}
		return entry.data as T
	}

	async set<T>(key: string, data: T, lifetime: number): Promise<void> {
		this.store.set(key, { data, timestamp: Date.now(), lifetime })
	}

	async remove(key: string): Promise<void> { this.store.delete(key) }
	async removeByPrefix(prefix: string): Promise<void> {
		for (const k of [...this.store.keys()]) {
			if (k.startsWith(prefix)) this.store.delete(k)
		}
	}
	async getRemainingTime(key: string): Promise<number | null> {
		const entry = this.store.get(key)
		if (!entry) return null
		return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
	}
	async getKeyList(): Promise<string[]> { return [...this.store.keys()] }
	async cleanupExpired(): Promise<void> {
		// Guard: this.store may be undefined during ACacheProvider's constructor
		if (!this.store) return
		const now = Date.now()
		for (const [k, v] of this.store) {
			if (now - v.timestamp > v.lifetime) this.store.delete(k)
		}
	}

	snapshot() { return this.store }
}


// ─── Helpers ─────────────────────────────────────────────────────────────────
const makeProvider = (deduplicate = true) => {
	const provider = new RequestProvider(undefined, undefined, deduplicate)
	// Expose internal key builder for white-box assertions
	return provider
}

// Access private method for testing
const getKey = (provider: RequestProvider, url: string, options?: any): string => {
	return (provider as any).getUniqueKey(url, options)
}

describe('RequestProvider', () => {
	beforeEach(() => {
		// Reset static dedup map and queue between tests
		;(RequestProvider as any).requestsInFlight = new Map()
		;(RequestProvider as any).requestQueue = []
		;(RequestProvider as any).executing = false
	})

	// ─── getUniqueKey isolation ────────────────────────────────────────────────

	describe('getUniqueKey — request isolation', () => {
		it('produces different keys for different query params', () => {
			const provider = makeProvider()
			const keyA = getKey(provider, '/api/data', { query: { page: 1 } })
			const keyB = getKey(provider, '/api/data', { query: { page: 2 } })
			expect(keyA).not.toBe(keyB)
		})

		it('produces different keys for different non-auth headers', () => {
			const provider = makeProvider()
			const keyA = getKey(provider, '/api/profile', { headers: { 'accept-language': 'en' } })
			const keyB = getKey(provider, '/api/profile', { headers: { 'accept-language': 'fr' } })
			expect(keyA).not.toBe(keyB)
		})

		it('on client side, ignores cookie and authorization headers to prevent phantom cache fragmentation (Finding E)', () => {
			const provider = makeProvider()
			const keyA = getKey(provider, '/api/profile', { headers: { cookie: 'session=AAA', authorization: 'Bearer token1' } })
			const keyB = getKey(provider, '/api/profile', { headers: { cookie: 'session=BBB', authorization: 'Bearer token2' } })
			expect(keyA).toBe(keyB)
		})

		it('on server side, produces different keys for different cookies via server context (Finding D)', () => {
			const provider = makeProvider()
			const eventA = { headers: { get: (h: string) => h === 'cookie' ? 'session=AAA' : null } }
			const eventB = { headers: { get: (h: string) => h === 'cookie' ? 'session=BBB' : null } }
			const keyA = getKey(provider, '/api/profile', { context: { event: eventA } })
			const keyB = getKey(provider, '/api/profile', { context: { event: eventB } })
			expect(keyA).not.toBe(keyB)
		})

		it('produces identical keys for identical URL + headers (dedup collapse)', () => {
			const provider = makeProvider()
			const opts = { query: { q: 'test' }, headers: { 'x-client-ver': '1.0' } }
			expect(getKey(provider, '/api/search', opts)).toBe(getKey(provider, '/api/search', opts))
		})

		it('produces different keys for different HTTP methods', () => {
			const provider = makeProvider()
			const keyGet = getKey(provider, '/api/resource', { method: 'GET' })
			const keyPost = getKey(provider, '/api/resource', { method: 'POST' })
			expect(keyGet).not.toBe(keyPost)
		})

		it('uses options.key when explicitly provided', () => {
			const provider = makeProvider()
			const key = getKey(provider, '/api/anything', { key: 'my-custom-key' })
			expect(key).toBe('my-custom-key')
		})
	})

	// ─── refresh() ────────────────────────────────────────────────────────────

	describe('refresh()', () => {
		it('returns null when no request has been made yet', async () => {
			const provider = makeProvider()
			const result = await provider.refresh()
			expect(result).toBeNull()
		})

		it('returns null when dataReceivedCallback is not set', async () => {
			const provider = makeProvider()
			;(provider as any).lastUrl = '/api/data'
			const result = await provider.refresh()
			expect(result).toBeNull()
		})

		it('re-invokes request with stored URL when called after a fetch', async () => {
			const provider = makeProvider(false) // disable dedup so request actually runs
			const mockFetch = vi.fn().mockResolvedValue({ rows: [{ id: 1 }], rowCount: 1 })
			;(globalThis as any).$fetch = mockFetch

			let received: any = null
			provider.onDataReceived((data) => { received = data })

			await provider.request('/api/items')
			expect(mockFetch).toHaveBeenCalledTimes(1)

			await provider.refresh()
			expect(mockFetch).toHaveBeenCalledTimes(2)
			expect(received).toEqual({ rows: [{ id: 1 }], rowCount: 1 })
		})

		it('refresh(true) passes disableCache to the next request', async () => {
			const provider = makeProvider(false)
			const mockFetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
			;(globalThis as any).$fetch = mockFetch

			provider.onDataReceived(() => {})
			await provider.request('/api/items')

			// Spy on the internal request to check options
			const requestSpy = vi.spyOn(provider, 'request')
			await provider.refresh(true)

			expect(requestSpy).toHaveBeenCalledWith('/api/items', expect.objectContaining({ disableCache: true }))
		})
	})

	// ─── Cache hit / miss ─────────────────────────────────────────────────────

	describe('Cache behavior', () => {
		it('cache hit: skips network call and invokes dataReceivedCallback with cached value', async () => {
			const mockFetch = vi.fn()
			;(globalThis as any).$fetch = mockFetch

			const cache = new StubCache()
			const uniqueKey = '/api/cached|{}|null|{}|GET'
			await cache.set(uniqueKey, { rows: [{ id: 99 }], rowCount: 1 }, 60_000)

			const provider = new RequestProvider(cache, 60_000)
			let received: any = null
			provider.onDataReceived((d) => { received = d })

			await provider.request('/api/cached')

			expect(mockFetch).not.toHaveBeenCalled()
			expect(received).toEqual({ rows: [{ id: 99 }], rowCount: 1 })
		})

		it('POST request does not write to cache', async () => {
			const mockFetch = vi.fn().mockResolvedValue({ success: true })
			;(globalThis as any).$fetch = mockFetch

			const cache = new StubCache()
			const provider = new RequestProvider(cache, 60_000)

			await provider.request('/api/items', { method: 'POST', body: { name: 'test' } })

			// Cache should remain empty
			expect(await cache.getKeyList()).toHaveLength(0)
		})

		it('successfully caches and retrieves falsy responses like false, 0, and empty string', async () => {
			const mockFetch = vi.fn()
				.mockResolvedValueOnce(false)
				.mockResolvedValueOnce(0)
				.mockResolvedValueOnce('')

			;(globalThis as any).$fetch = mockFetch

			const cache = new StubCache()
			const provider = new RequestProvider(cache, 60_000)

			// 1. Boolean false
			const resFalse = await provider.request('/api/check-flag')
			expect(resFalse).toBe(false)
			expect(mockFetch).toHaveBeenCalledTimes(1)

			// Fetch again — must be served from cache, not mockFetch
			const cachedFalse = await provider.request('/api/check-flag')
			expect(cachedFalse).toBe(false)
			expect(mockFetch).toHaveBeenCalledTimes(1)

			// 2. Number 0
			const resZero = await provider.request('/api/count')
			expect(resZero).toBe(0)
			expect(mockFetch).toHaveBeenCalledTimes(2)

			const cachedZero = await provider.request('/api/count')
			expect(cachedZero).toBe(0)
			expect(mockFetch).toHaveBeenCalledTimes(2)

			// 3. Empty string
			const resEmpty = await provider.request('/api/text')
			expect(resEmpty).toBe('')
			expect(mockFetch).toHaveBeenCalledTimes(3)

			const cachedEmpty = await provider.request('/api/text')
			expect(cachedEmpty).toBe('')
			expect(mockFetch).toHaveBeenCalledTimes(3)
		})
	})

	// ─── Deduplication ────────────────────────────────────────────────────────

	describe('Deduplication', () => {
		it('deduplicate:false — each call gets its own in-flight promise', async () => {
			const mockFetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
			;(globalThis as any).$fetch = mockFetch

			const provider = makeProvider(false)
			provider.onDataReceived(() => {})

			await Promise.all([
				provider.request('/api/data'),
				provider.request('/api/data'),
			])

			// Each call should hit the network independently
			expect(mockFetch.mock.calls.length).toBeGreaterThanOrEqual(2)
		})

		it('mutations (POST, PUT, DELETE) are never deduplicated even when deduplicate is true', async () => {
			const mockFetch = vi.fn().mockImplementation(() => Promise.resolve({ success: true }))
			;(globalThis as any).$fetch = mockFetch

			const provider = makeProvider(true)

			// Fire two identical POST mutations concurrently
			await Promise.all([
				provider.request('/api/orders', { method: 'POST', body: { item: 1 } }),
				provider.request('/api/orders', { method: 'POST', body: { item: 1 } }),
			])

			// Both POST mutations must execute independently
			expect(mockFetch).toHaveBeenCalledTimes(2)
		})
	})
})
