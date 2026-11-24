import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { CAPIFlatServerDataProvider } from '../../services/DataProvider/CAPIFlatServerDataProvider'
import { ACacheProvider } from '../../services/CacheProvider/ACacheProvider'
import { EDataFilterOperator } from '../../services/types'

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
	async getRemainingTime(): Promise<number | null> { return 1000 }
	async getKeyList(): Promise<string[]> { return [...this.store.keys()] }
	async cleanupExpired(): Promise<void> {}
}

describe('Generation Guard Specification (Bug 1 - Stale-response guard)', () => {
	beforeEach(() => {
		vi.restoreAllMocks()
		;(RequestProvider as any).requestsInFlight = new Map()
		;(RequestProvider as any).requestQueue = []
		;(RequestProvider as any).executing = false
		delete (globalThis as any).$fetch
	})

	it('G-01: generation matches → callback fires, pageData updated', () => {
		const provider = new CAPIFlatServerDataProvider()
		const sampleData = {
			rows: [{ id: 1, name: 'Item 1' }],
			rowCount: 1,
		}

		;(provider as any)._requestGeneration = 5
		const callback = (provider.requestProvider as any).dataReceivedCallback
		expect(callback).toBeDefined()

		callback(sampleData, 5)

		expect(provider.pageData).toEqual([{ id: 1, name: 'Item 1' }])
		expect(provider.rowCount).toBe(1)
	})

	it('G-02: generation=undefined (old signature) → callback still fires (backward compat)', () => {
		const provider = new CAPIFlatServerDataProvider()
		const sampleData = {
			rows: [{ id: 2, name: 'Legacy Item' }],
			rowCount: 1,
		}

		;(provider as any)._requestGeneration = 10
		const callback = (provider.requestProvider as any).dataReceivedCallback
		expect(callback).toBeDefined()

		callback(sampleData)

		expect(provider.pageData).toEqual([{ id: 2, name: 'Legacy Item' }])
		expect(provider.rowCount).toBe(1)
	})

	it('G-03: cache hit path → generation echoed in callback', async () => {
		const cache = new StubCache()
		const uniqueKey = '/api/items|{}|null|{}|GET'
		await cache.set(uniqueKey, { rows: [{ id: 99 }], rowCount: 1 }, 60_000)

		const provider = new RequestProvider(cache, 60_000)
		let receivedGen: number | undefined = undefined
		let receivedData: any = null

		provider.onDataReceived((data, gen) => {
			receivedData = data
			receivedGen = gen
		})

		await provider.request('/api/items', { _generation: 42 })

		expect(receivedData).toEqual({ rows: [{ id: 99 }], rowCount: 1 })
		expect(receivedGen).toBe(42)
	})

	it('G-04: dedup inflight join path → generation echoed in callback', async () => {
		const provider = new RequestProvider(undefined, undefined, true)
		let resolveFetch: (val: any) => void
		const fetchPromise = new Promise((resolve) => {
			resolveFetch = resolve
		})
		const mockFetch = vi.fn().mockReturnValue(fetchPromise)
		;(globalThis as any).$fetch = mockFetch

		const capturedGenerations: (number | undefined)[] = []
		provider.onDataReceived((_data, gen) => {
			capturedGenerations.push(gen)
		})

		// First request with generation 100
		const req1 = provider.request('/api/dedup', { deduplicate: true, _generation: 100 })
		// Second concurrent request joining the inflight promise with generation 200
		const req2 = provider.request('/api/dedup', { deduplicate: true, _generation: 200 })

		resolveFetch!({ rows: [{ id: 10 }], rowCount: 1 })
		await Promise.all([req1, req2])

		// Both callbacks should have executed with their respective generation counters
		expect(capturedGenerations).toContain(100)
		expect(capturedGenerations).toContain(200)
	})

	it('G-05: slow gen=1 after fast gen=2 → gen=1 discarded, pageData = gen=2 rows (core regression test)', async () => {
		// Mock $fetch for setAPIUrl initial load
		;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
		const provider = new CAPIFlatServerDataProvider()
		;(provider.requestProvider as any)._useRealRequest = true
		await provider.setAPIUrl('/api/items')

		let resolveFirst: (val: any) => void
		const firstNetworkPromise = new Promise((resolve) => {
			resolveFirst = resolve
		})

		let resolveSecond: (val: any) => void
		const secondNetworkPromise = new Promise((resolve) => {
			resolveSecond = resolve
		})

		let requestCount = 0
		const mockFetch = vi.fn().mockImplementation(() => {
			requestCount++
			if (requestCount === 1) return firstNetworkPromise
			return secondNetworkPromise
		})
		;(globalThis as any).$fetch = mockFetch

		// Fire request 1 (older gen, slow)
		const req1 = provider.pageDataHandler!(1, 10, null as any, [])
		// Fire request 2 (newer gen, fast)
		const req2 = provider.pageDataHandler!(2, 10, null as any, [])

		// Wait for microtask queue to dispatch
		await new Promise(r => setTimeout(r, 20))

		// Request 2 (fast) resolves first with newer data
		resolveSecond!({ rows: [{ id: 2, title: 'Page 2 Data' }], rowCount: 20 })
		const res2 = await req2
		expect(provider.pageData).toEqual([{ id: 2, title: 'Page 2 Data' }])
		expect(res2).toEqual({ rows: [{ id: 2, title: 'Page 2 Data' }], rowCount: 20 })

		// Request 1 (slow) resolves later with stale data
		resolveFirst!({ rows: [{ id: 1, title: 'Stale Page 1 Data' }], rowCount: 20 })
		const res1 = await req1

		// Stale response MUST NOT overwrite newer pageData!
		expect(provider.pageData).toEqual([{ id: 2, title: 'Page 2 Data' }])
		// Stale response returned value must be empty result, not stale data
		expect(res1).toEqual({ rows: [], rowCount: 0 })
	})

	it('G-06: 10-page rapid storm → only page-10 data survives', async () => {
		;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
		const provider = new CAPIFlatServerDataProvider()
		;(provider.requestProvider as any)._useRealRequest = true
		await provider.setAPIUrl('/api/pages')

		const deferredResolvers: ((val: any) => void)[] = []
		const mockFetch = vi.fn().mockImplementation(() => {
			return new Promise((resolve) => {
				deferredResolvers.push(resolve)
			})
		})
		;(globalThis as any).$fetch = mockFetch

		const promises = []
		for (let p = 1; p <= 10; p++) {
			promises.push(provider.pageDataHandler!(p, 10, null as any, []))
		}

		// Wait for microtask queue to dispatch all 10 requests to mockFetch
		await new Promise(r => setTimeout(r, 20))

		expect(deferredResolvers.length).toBe(10)

		// Resolve in reverse order (10 resolves first, down to 1 last)
		for (let i = 9; i >= 0; i--) {
			const pageNum = i + 1
			deferredResolvers[i]({ rows: [{ page: pageNum, name: `Data for Page ${pageNum}` }], rowCount: 100 })
		}

		await Promise.all(promises)

		// Only page 10 data must survive in provider.pageData
		expect(provider.pageData).toEqual([{ page: 10, name: 'Data for Page 10' }])
	})

	it('G-07: concurrent filter + page change → only higher gen survives', async () => {
		;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
		const provider = new CAPIFlatServerDataProvider()
		;(provider.requestProvider as any)._useRealRequest = true
		await provider.setAPIUrl('/api/filter-test')

		let resolveA: (val: any) => void
		const promiseA = new Promise(r => { resolveA = r })
		let resolveB: (val: any) => void
		const promiseB = new Promise(r => { resolveB = r })

		let callNum = 0
		;(globalThis as any).$fetch = vi.fn().mockImplementation(() => {
			callNum++
			return callNum === 1 ? promiseA : promiseB
		})

		const reqA = provider.pageDataHandler!(1, 10, { field: { status: 'pending' }, operator: EDataFilterOperator.Equal, active: true }, [])
		const reqB = provider.pageDataHandler!(1, 10, { field: { status: 'active' }, operator: EDataFilterOperator.Equal, active: true }, [])

		// Wait for microtask queue to dispatch
		await new Promise(r => setTimeout(r, 15))

		// Resolve newer filter B first
		resolveB!({ rows: [{ id: 999, status: 'active' }], rowCount: 1 })
		await reqB
		expect(provider.pageData).toEqual([{ id: 999, status: 'active' }])

		// Resolve older filter A later
		resolveA!({ rows: [{ id: 111, status: 'pending' }], rowCount: 1 })
		await reqA

		// Stale filter A data is dropped
		expect(provider.pageData).toEqual([{ id: 999, status: 'active' }])
	})

	it('G-08: _requestGeneration wraps Number.MAX_SAFE_INTEGER → no crash', () => {
		const provider = new CAPIFlatServerDataProvider()
		;(provider as any)._requestGeneration = Number.MAX_SAFE_INTEGER

		const callback = (provider.requestProvider as any).dataReceivedCallback
		callback({ rows: [{ id: 'max' }] }, Number.MAX_SAFE_INTEGER)
		expect(provider.pageData).toEqual([{ id: 'max' }])

		callback({ rows: [{ id: 'stale' }] }, Number.MAX_SAFE_INTEGER - 1)
		expect(provider.pageData).toEqual([{ id: 'max' }])
	})

	it('G-09: provider unmounted with in-flight requests → no post-destroy mutation', async () => {
		;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
		const provider = new CAPIFlatServerDataProvider()
		;(provider.requestProvider as any)._useRealRequest = true
		await provider.setAPIUrl('/api/unmount-test')

		let resolveFetch: (val: any) => void
		const mockFetch = vi.fn().mockImplementation(() => new Promise((resolve) => {
			resolveFetch = resolve
		}))
		;(globalThis as any).$fetch = mockFetch

		const req = provider.pageDataHandler!(1, 10, null as any, [])

		// Wait for microtask queue to dispatch
		await new Promise(r => setTimeout(r, 10))

		// Advance generation to simulate invalidation/unmount
		;(provider as any)._requestGeneration = 999

		resolveFetch!({ rows: [{ id: 'should_not_crash' }], rowCount: 1 })
		await req

		expect(provider.pageData).toEqual([])
	})

	it('G-10: callback throws → exception doesn\'t escape request()', async () => {
		const provider = new RequestProvider()
		;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ data: 'success' })

		provider.onDataReceived(() => {
			throw new Error('Explosive callback failure')
		})

		await expect(provider.request('/api/safe-throw')).resolves.toEqual({ data: 'success' })
	})

	it('G-11: existing CAPIFlatServerDataProvider callback test still passes with generation arg', () => {
		const provider = new CAPIFlatServerDataProvider()
		const sampleData = {
			rows: [
				{ id: 1, name: 'Team Sync' },
				{ id: 2, name: 'Code Review' },
			],
			rowCount: 2,
		}

		const callback = (provider.requestProvider as any).dataReceivedCallback
		expect(callback).toBeDefined()
		callback(sampleData, 0)

		expect(provider.pageData.length).toBe(2)
		expect(provider.rowCount).toBe(2)
	})

	it('G-12: 1-arg callback registered → calling with 2 args doesn\'t throw TypeError', async () => {
		const provider = new RequestProvider()
		;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ id: 123 })

		let receivedArg: any = null
		provider.onDataReceived((data) => {
			receivedArg = data
		})

		await expect(provider.request('/api/test-arity', { _generation: 7 })).resolves.toBeDefined()
		expect(receivedArg).toEqual({ id: 123 })
	})
})
