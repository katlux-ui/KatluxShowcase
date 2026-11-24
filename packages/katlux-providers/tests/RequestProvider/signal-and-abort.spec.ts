import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { CAPIFlatServerDataProvider } from '../../services/DataProvider/CAPIFlatServerDataProvider'
import { CAPITreeServerDataProvider } from '../../services/DataProvider/CAPITreeServerDataProvider'

describe('Signal Forwarding, Abort Handling & Worst-Case Scenarios', () => {
	beforeEach(() => {
		vi.restoreAllMocks()
		;(RequestProvider as any).requestsInFlight = new Map()
		;(RequestProvider as any).requestQueue = []
		;(RequestProvider as any).executing = false
		;(RequestProvider.prototype as any)._useRealRequest = true
		delete (globalThis as any).$fetch
	})

	afterEach(() => {
		delete (RequestProvider.prototype as any)._useRealRequest
		delete (globalThis as any).$fetch
	})

	describe('1. RequestProvider AbortSignal Forwarding', () => {
		it('passes signal from options into fetchOptions when calling $fetch', async () => {
			const provider = new RequestProvider()
			const controller = new AbortController()
			let capturedOptions: any = null

			const mockFetch = vi.fn().mockImplementation(async (_url, opts) => {
				capturedOptions = opts
				return { ok: true }
			})
			;(globalThis as any).$fetch = mockFetch

			await provider.registerRequest('/api/data', {
				signal: controller.signal
			})

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(capturedOptions).toBeDefined()
			expect(capturedOptions.signal).toBeDefined()
			expect(capturedOptions.signal.aborted).toBe(false)
		})

		it('rejects with AbortError when signal is aborted before/during $fetch', async () => {
			const provider = new RequestProvider()
			const controller = new AbortController()

			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				return new Promise((_resolve, reject) => {
					if (opts.signal) {
						opts.signal.addEventListener('abort', () => {
							const abortErr = new Error('The operation was aborted')
							abortErr.name = 'AbortError'
							reject(abortErr)
						})
					}
				})
			})
			;(globalThis as any).$fetch = mockFetch

			const requestPromise = provider.registerRequest('/api/slow', {
				signal: controller.signal
			})

			// Abort in-flight
			controller.abort()

			await expect(requestPromise).rejects.toThrow('The operation was aborted')
		})
	})

	describe('2. CAPIFlatServerDataProvider Abort & Stale Prevention', () => {
		it('forwards AbortController signal from loadPageData to $fetch', async () => {
			;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
			const provider = new CAPIFlatServerDataProvider()
			await provider.setAPIUrl('/api/items')

			let capturedSignal: AbortSignal | undefined

			const mockFetch = vi.fn().mockImplementation(async (_url, opts) => {
				capturedSignal = opts.signal
				return { rows: [{ id: 1, name: 'Item 1' }], rowCount: 1 }
			})
			;(globalThis as any).$fetch = mockFetch

			await provider.loadPageData()

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(capturedSignal).toBeDefined()
			expect(capturedSignal?.aborted).toBe(false)
		})

		it('worst-case: rapid page switch cancels page 1 via AbortSignal and displays page 2', async () => {
			;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
			const provider = new CAPIFlatServerDataProvider()
			await provider.setAPIUrl('/api/items')

			const signals: AbortSignal[] = []
			let resolvePage2: (val: any) => void

			const page2Promise = new Promise(r => { resolvePage2 = r })

			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				signals.push(opts.signal)
				const page = opts.query?.pageNumber
				if (page === 1) {
					return new Promise((_resolve, reject) => {
						// Page 1 is slow and waits for abort or long network
						opts.signal?.addEventListener('abort', () => {
							const abortErr = new Error('aborted')
							abortErr.name = 'AbortError'
							reject(abortErr)
						})
					})
				}
				return page2Promise
			})
			;(globalThis as any).$fetch = mockFetch

			// Trigger Page 1
			provider.currentPage = 1
			const p1Promise = provider.loadPageData()

			// Immediately switch to Page 2 while Page 1 is in-flight
			provider.currentPage = 2
			const p2Promise = provider.loadPageData()

			// Page 1's signal MUST be aborted
			expect(signals[0].aborted).toBe(true)

			// Page 2 resolves
			resolvePage2!({ rows: [{ id: 20, name: 'Page 2 Item' }], rowCount: 50 })

			await Promise.allSettled([p1Promise, p2Promise])

			// Final state must reflect page 2 without error
			expect(provider.pageData).toEqual([{ id: 20, name: 'Page 2 Item' }])
			expect(provider.error).toBeNull()
			expect(provider.loading).toBe(false)
		})

		it('worst-case: network ignores abort and page 1 returns after page 2; generation guard prevents corruption', async () => {
			;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
			const provider = new CAPIFlatServerDataProvider()
			await provider.setAPIUrl('/api/items')

			let resolvePage1: (val: any) => void
			let resolvePage2: (val: any) => void

			const page1Promise = new Promise(r => { resolvePage1 = r })
			const page2Promise = new Promise(r => { resolvePage2 = r })

			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				const page = opts.query?.pageNumber
				return page === 1 ? page1Promise : page2Promise
			})
			;(globalThis as any).$fetch = mockFetch

			provider.currentPage = 1
			const p1 = provider.loadPageData()

			provider.currentPage = 2
			const p2 = provider.loadPageData()

			// Page 2 finishes first
			resolvePage2!({ rows: [{ id: 2, title: 'Page 2 Data' }], rowCount: 20 })
			await p2
			expect(provider.pageData).toEqual([{ id: 2, title: 'Page 2 Data' }])

			// Page 1 finishes later (stale out-of-order response)
			resolvePage1!({ rows: [{ id: 1, title: 'Stale Page 1 Data' }], rowCount: 20 })
			await p1

			// Page 1 data MUST NOT overwrite page 2
			expect(provider.pageData).toEqual([{ id: 2, title: 'Page 2 Data' }])
			expect(provider.error).toBeNull()
		})
	})

	describe('3. CAPITreeServerDataProvider Abort & Generation Guard', () => {
		it('forwards AbortController signal to $fetch for tree queries', async () => {
			;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
			const treeProvider = new CAPITreeServerDataProvider()
			await treeProvider.setAPIUrl('/api/tree')

			let capturedSignal: AbortSignal | undefined
			const mockFetch = vi.fn().mockImplementation(async (_url, opts) => {
				capturedSignal = opts.signal
				return { rows: [{ id: 'node-1', parentId: null }], rowCount: 1 }
			})
			;(globalThis as any).$fetch = mockFetch

			await treeProvider.loadPageData()

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(capturedSignal).toBeDefined()
			expect(capturedSignal?.aborted).toBe(false)
		})

		it('discards stale tree responses when out-of-order network occurs', async () => {
			;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
			const treeProvider = new CAPITreeServerDataProvider()
			await treeProvider.setAPIUrl('/api/tree')

			let resolveGen1: (val: any) => void
			let resolveGen2: (val: any) => void

			const p1 = new Promise(r => { resolveGen1 = r })
			const p2 = new Promise(r => { resolveGen2 = r })

			let callCount = 0
			const mockFetch = vi.fn().mockImplementation(() => {
				callCount++
				return callCount === 1 ? p1 : p2
			})
			;(globalThis as any).$fetch = mockFetch

			// Request 1: initial page
			const req1 = treeProvider.loadPageData()

			// Request 2: user toggled node or page immediately
			treeProvider.currentPage = 2
			const req2 = treeProvider.loadPageData()

			// Gen 2 arrives first
			resolveGen2!({ rows: [{ id: 'node-2', title: 'Tree Page 2' }], rowCount: 10 })
			await req2
			expect(treeProvider.pageData).toEqual([{ id: 'node-2', title: 'Tree Page 2' }])

			// Gen 1 arrives late
			resolveGen1!({ rows: [{ id: 'node-1', title: 'Stale Tree Page 1' }], rowCount: 10 })
			await req1

			// Stale data is discarded
			expect(treeProvider.pageData).toEqual([{ id: 'node-2', title: 'Tree Page 2' }])
		})
	})

	describe('4. Server Auth Hash Identity Collision & Determinism', () => {
		it('produces distinct hash identities for distinct credentials', () => {
			const provider = new RequestProvider()
			const key1 = (provider as any).getUniqueKey('/api/test', {
				context: { event: { headers: { get: () => 'token-user-A' } } }
			})
			const key2 = (provider as any).getUniqueKey('/api/test', {
				context: { event: { headers: { get: () => 'token-user-B' } } }
			})

			expect(key1).not.toBe(key2)
		})

		it('produces deterministic hash identities for identical credentials', () => {
			const provider = new RequestProvider()
			const key1 = (provider as any).getUniqueKey('/api/test', {
				context: { event: { headers: { get: () => 'identical-token-12345' } } }
			})
			const key2 = (provider as any).getUniqueKey('/api/test', {
				context: { event: { headers: { get: () => 'identical-token-12345' } } }
			})

			expect(key1).toBe(key2)
		})

		it('zero collision across 1,000 distinct session identities', () => {
			const provider = new RequestProvider()
			const seenKeys = new Set<string>()

			for (let i = 0; i < 1000; i++) {
				const key = (provider as any).getUniqueKey('/api/resource', {
					context: { event: { headers: { get: () => `session_cookie_${i}_auth_token_${i * 31}` } } }
				})
				expect(seenKeys.has(key)).toBe(false)
				seenKeys.add(key)
			}

			expect(seenKeys.size).toBe(1000)
		})
	})
})
