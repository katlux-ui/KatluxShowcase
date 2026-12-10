import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { RequestQueue } from '#providers/RequestProvider/RequestQueue'
import { EQueueStorage } from '#providers/types'
import { CFlatServerDataProvider } from '#providers/DataProvider/CFlatServerDataProvider'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'

describe('BUG-046: Server Request Deduplication, Context Isolation, Abort Fan-Out & Async Pagination', () => {
	beforeEach(() => {
		RequestProvider.resetEphemeralKeyDiscriminators()
		RequestProvider.setContextResolver(undefined)
		RequestQueue._reset()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
	})

	afterEach(() => {
		vi.restoreAllMocks()
		RequestProvider.setContextResolver(undefined)
	})

	// ── 1. Tenant- and Auth-Aware Deduplication Key ──────────────────────────
	describe('1. Tenant- and Auth-Aware Deduplication Key', () => {
		it('isolates cache and dedup keys for different authorization headers on server', () => {
			const rp = new RequestProvider()
			const eventA = { headers: { get: (name: string) => (name === 'authorization' ? 'Bearer token-user-a' : null) } }
			const eventB = { headers: { get: (name: string) => (name === 'authorization' ? 'Bearer token-user-b' : null) } }
			const keyUserA = rp.getUniqueKey('/api/profile', {
				headers: { authorization: 'Bearer token-user-a' },
				context: { event: eventA }
			})
			const keyUserB = rp.getUniqueKey('/api/profile', {
				headers: { authorization: 'Bearer token-user-b' },
				context: { event: eventB }
			})

			expect(keyUserA).not.toBe(keyUserB)
		})

		it('isolates cache and dedup keys for different tenant IDs (x-tenant-id)', () => {
			const rp = new RequestProvider()
			const keyTenant1 = rp.getUniqueKey('/api/data', {
				headers: { 'x-tenant-id': 'tenant-alpha' }
			})
			const keyTenant2 = rp.getUniqueKey('/api/data', {
				headers: { 'x-tenant-id': 'tenant-beta' }
			})

			expect(keyTenant1).not.toBe(keyTenant2)
		})

		it('isolates keys when tenant or user identity is present in SSR event context', () => {
			const rp = new RequestProvider()
			const eventA: any = {
				headers: { get: (name: string) => (name === 'x-tenant-id' ? 'tenant-1' : null) },
				context: { user: { id: 'usr-1' } }
			}
			const eventB: any = {
				headers: { get: (name: string) => (name === 'x-tenant-id' ? 'tenant-2' : null) },
				context: { user: { id: 'usr-2' } }
			}

			const keyA = rp.getUniqueKey('/api/resource', { context: { event: eventA } })
			const keyB = rp.getUniqueKey('/api/resource', { context: { event: eventB } })

			expect(keyA).not.toBe(keyB)
		})
	})

	// ── 2. Safe SSR Context Resolution ──────────────────────────────────────
	describe('2. Safe SSR Context Resolution', () => {
		it('does not throw when useRequestEvent is missing from globalThis', () => {
			const orig = (globalThis as any).useRequestEvent
			delete (globalThis as any).useRequestEvent

			const rp = new RequestProvider()
			expect(() => (rp as any).resolveContext()).not.toThrow()
			expect((rp as any).resolveContext()).toBeNull()

			if (orig) (globalThis as any).useRequestEvent = orig
		})

		it('resolves request event via injected RequestProvider.setContextResolver', () => {
			const mockEvent: any = { context: { __katluxRequestsInFlight: new Map() } }
			RequestProvider.setContextResolver(() => ({ event: mockEvent }))

			const rp = new RequestProvider()
			const ctx = (rp as any).resolveContext()
			expect(ctx).toEqual({ event: mockEvent })
		})

		it('resolves context directly when options.event is provided', () => {
			const directEvent: any = { context: {} }
			const rp = new RequestProvider()
			const ctx = (rp as any).resolveContext({ event: directEvent })
			expect(ctx).toEqual({ event: directEvent })
		})
	})

	// ── 3. Independent Abort Handling via Multi-Subscriber Bridge ───────────
	describe('3. Independent Abort Handling via Multi-Subscriber Bridge', () => {
		it('preserves underlying in-flight fetch when leader aborts but subscriber is active', async () => {
			const rp = new RequestProvider(undefined, undefined, true)

			let underlyingSignal: AbortSignal | undefined
			let resolveFetch: (data: any) => void
			const fetchPromise = new Promise((resolve) => {
				resolveFetch = resolve
			})

			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				underlyingSignal = opts?.signal
				return fetchPromise
			})
			;(globalThis as any).$fetch = mockFetch

			const leaderController = new AbortController()

			// Caller 1 (leader) starts the request with its signal
			const leaderPromise = rp.registerRequest('/api/products', {
				deduplicate: true,
				signal: leaderController.signal
			})

			// Caller 2 (subscriber) joins the in-flight request without aborting
			const subscriberPromise = rp.registerRequest('/api/products', {
				deduplicate: true
			})

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(underlyingSignal?.aborted).toBe(false)

			// Caller 1 aborts mid-flight!
			leaderController.abort()

			// Caller 1 must reject immediately with AbortError
			await expect(leaderPromise).rejects.toThrow(/abort/i)

			// Underlying fetch must NOT be aborted because subscriber is still active
			expect(underlyingSignal?.aborted).toBe(false)

			// Server responds to the underlying fetch
			resolveFetch!({ data: ['item-1', 'item-2'] })

			// Caller 2 successfully receives the data!
			const result = await subscriberPromise
			expect(result).toEqual({ data: ['item-1', 'item-2'] })
		})

		it('aborts underlying fetch only when ALL subscribers have aborted', async () => {
			const rp = new RequestProvider(undefined, undefined, true)

			let underlyingSignal: AbortSignal | undefined
			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				underlyingSignal = opts?.signal
				return new Promise(() => {}) // pending
			})
			;(globalThis as any).$fetch = mockFetch

			const leaderController = new AbortController()
			const subController = new AbortController()

			const leaderPromise = rp.registerRequest('/api/shared', {
				deduplicate: true,
				signal: leaderController.signal
			})
			const subPromise = rp.registerRequest('/api/shared', {
				deduplicate: true,
				signal: subController.signal
			})

			expect(underlyingSignal?.aborted).toBe(false)

			// Leader aborts — underlying stays alive
			leaderController.abort()
			await expect(leaderPromise).rejects.toThrow(/abort/i)
			expect(underlyingSignal?.aborted).toBe(false)

			// Subscriber aborts — now all subscribers have aborted, underlying aborts!
			subController.abort()
			await expect(subPromise).rejects.toThrow(/abort/i)
			expect(underlyingSignal?.aborted).toBe(true)
		})

		it('immediately rejects already-aborted subscriber without affecting in-flight fetch', async () => {
			const rp = new RequestProvider(undefined, undefined, true)

			let resolveFetch: (data: any) => void
			const mockFetch = vi.fn().mockImplementation(() => new Promise((res) => { resolveFetch = res }))
			;(globalThis as any).$fetch = mockFetch

			// Active request
			const activePromise = rp.registerRequest('/api/active', { deduplicate: true })

			// Already aborted signal
			const abortedController = new AbortController()
			abortedController.abort()

			const abortedPromise = rp.registerRequest('/api/active', {
				deduplicate: true,
				signal: abortedController.signal
			})

			await expect(abortedPromise).rejects.toThrow(/abort/i)

			// Active caller continues
			resolveFetch!({ ok: true })
			await expect(activePromise).resolves.toEqual({ ok: true })
		})
	})

	// ── 4. Asynchronous Page Navigation Synchronization ────────────────────
	describe('4. Asynchronous Page Navigation Synchronization', () => {
		it('ensures setCurrentPage and nextPage in CFlatServerDataProvider resolve only after data arrives', async () => {
			const provider = new CFlatServerDataProvider<{ id: number; name: string }>({ pageSize: 10 })

			let resolveData: (res: any) => void
			const initPromise = provider.setPageDataHandler(async (_page, _size) => {
				return new Promise((resolve) => {
					resolveData = resolve
				})
			})

			// Resolve initial page load
			resolveData!({
				rows: [{ id: 1, name: 'Item 1' }],
				rowCount: 30
			})
			await initPromise

			expect(provider.currentPage).toBe(1)
			expect(provider.pageData[0].name).toBe('Item 1')

			let pageChangeResolved = false
			const navPromise = provider.nextPage().then(() => {
				pageChangeResolved = true
			})

			// While server fetch is pending, navigation has NOT resolved
			expect(pageChangeResolved).toBe(false)
			expect(provider.loading).toBe(true)

			// Server responds to page 2 fetch
			resolveData!({
				rows: [{ id: 11, name: 'Item 11' }],
				rowCount: 30
			})

			await navPromise

			expect(pageChangeResolved).toBe(true)
			expect(provider.currentPage).toBe(2)
			expect(provider.loading).toBe(false)
			expect(provider.pageData[0].name).toBe('Item 11')
		})

		it('ensures loadMore in CAPIFlatServerDataProvider accumulates data after promise resolution', async () => {
			const mockFetch = vi.fn()
				.mockResolvedValueOnce({ rows: [{ id: 1, name: 'Row 1' }], rowCount: 20 })
				.mockResolvedValueOnce({ rows: [{ id: 2, name: 'Row 2' }], rowCount: 20 })
			;(globalThis as any).$fetch = mockFetch

			const provider = new CAPIFlatServerDataProvider<{ id: number; name: string }>({ pageSize: 1 })
			await provider.setAPIUrl('/api/items')
			provider.rowCount = 20

			expect(provider.pageData.length).toBe(1)
			expect(provider.pageData[0].name).toBe('Row 1')

			// Call loadMore
			await provider.loadMore()

			// Must resolve after accumulating row 2
			expect(provider.pageData.length).toBe(2)
			expect(provider.pageData[1].name).toBe('Row 2')
		})
	})

	// ── 5. Dynamic encSuffix Key Invalidation ────────────────────────────────
	describe('5. Dynamic encSuffix Key Invalidation', () => {
		it('generates unique cache key discriminators when rotating CryptoKey instances', () => {
			const rp = new RequestProvider()

			// Emulate two distinct CryptoKey objects
			const keyObj1 = { type: 'secret', algorithm: { name: 'AES-GCM' } }
			const keyObj2 = { type: 'secret', algorithm: { name: 'AES-GCM' } }

			const key1 = rp.getUniqueKey('/api/secure', {
				encryption: { enabled: true, key: keyObj1 as any }
			})
			const key2 = rp.getUniqueKey('/api/secure', {
				encryption: { enabled: true, key: keyObj2 as any }
			})

			expect(key1).not.toBe(key2)
			expect(key1).toContain('|enc_ephem_')
			expect(key2).toContain('|enc_ephem_')
		})
	})

	// ── 6. Encrypted Offline Queue for Binary Payloads ───────────────────────
	describe('6. Encrypted Offline Queue for Binary Payloads', () => {
		it('encrypts FormData payload at rest in queue and decrypts upon flush', async () => {
			let flushedOptions: any = null
			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				flushedOptions = opts
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: '01234567890123456789012345678901' // 32-byte secret
			})

			const fd = new FormData()
			fd.append('secretFile', 'classified-payload-content')

			await rp.registerRequest('/api/upload', {
				method: 'POST',
				body: fd,
				queue: true
			})

			const queue = RequestQueue.getQueue()
			expect(queue).toHaveLength(1)

			// Assert payload is stored encrypted in offline storage (no plaintext FormData)
			const queuedBody = queue[0].options.body as {
				__katlux_encrypted_binary_payload?: boolean
				payload?: { ciphertext?: string }
				encryption?: unknown
			}
			expect(queuedBody.__katlux_encrypted_binary_payload).toBe(true)
			expect(queuedBody.payload?.ciphertext).toBeDefined()
			expect(queuedBody.payload?.ciphertext).not.toContain('classified-payload-content')

			// BUG-063: Secret key material and plaintext encryption options must never be persisted in queue storage
			const serializedQueue = JSON.stringify(queue)
			expect(serializedQueue).not.toContain('01234567890123456789012345678901')
			expect(serializedQueue).not.toContain('"encryption":')
			expect(queuedBody.encryption).toBeUndefined()
			expect((queue[0].options as any).encryption).toBeUndefined()

			// Flush queue
			await RequestQueue.flushAll()

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(flushedOptions.body).toBeInstanceOf(FormData)
			expect(flushedOptions.body.get('secretFile')).toBe('classified-payload-content')
		})
	})
})
