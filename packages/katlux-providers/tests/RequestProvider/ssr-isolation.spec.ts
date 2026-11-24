import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { ECacheStrategy } from '../../services/types'
import { CApplicationCache } from '../../services/CacheProvider/CApplicationCache'
import { CServerSessionCache } from '../../services/CacheProvider/CServerSessionCache'
import { CMemoryCache } from '../../services/CacheProvider/CMemoryCache'
import { CacheProviderFactory } from '../../services/CacheProvider/CacheProviderFactory'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'

describe('SSR Data & Session Isolation Suite (Security Hardening)', () => {
	beforeEach(() => {
		vi.restoreAllMocks()
	})

	it('deduplicates requests within the SAME SSR event context', async () => {
		const provider = new RequestProvider(undefined, 60000, true)
		;(provider as any)._useRealRequest = true
		let callCount = 0

		const mockFetch = vi.fn().mockImplementation(async () => {
			callCount++
			await new Promise(r => setTimeout(r, 20))
			return { id: 1, user: 'UserA' }
		})
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		// Same SSR event
		const event = { context: {} }
		const context = { event }

		const req1 = provider.registerRequest('/api/profile', { context })
		const req2 = provider.registerRequest('/api/profile', { context })

		const [res1, res2] = await Promise.all([req1, req2])

		expect(res1).toEqual({ id: 1, user: 'UserA' })
		expect(res2).toEqual({ id: 1, user: 'UserA' })
		expect(callCount).toBe(1) // Successfully deduplicated within the same request
	})

	it('does NOT deduplicate requests across DIFFERENT SSR events when cookies differ', async () => {
		const provider = new RequestProvider(undefined, 60000, true)
		;(provider as any)._useRealRequest = true
		let callCount = 0

		const mockFetch = vi.fn().mockImplementation(async (url, opts) => {
			callCount++
			const isUserA = opts?.headers?.cookie?.includes('user_a')
			await new Promise(r => setTimeout(r, 20))
			return { data: isUserA ? 'Secret_A' : 'Secret_B' }
		})
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		// Event for User A
		const eventA: any = {
			context: {},
			headers: {
				get: (h: string) => h === 'cookie' ? 'session=user_a_token' : null
			},
			node: {
				req: {
					headers: { cookie: 'session=user_a_token' }
				}
			}
		}
		const contextA = { event: eventA }

		// Event for User B
		const eventB: any = {
			context: {},
			headers: {
				get: (h: string) => h === 'cookie' ? 'session=user_b_token' : null
			},
			node: {
				req: {
					headers: { cookie: 'session=user_b_token' }
				}
			}
		}
		const contextB = { event: eventB }

		// Temporarily simulate server environment for SSR branch
		const origServer = import.meta.server
		;(import.meta as any).server = true

		try {
			const reqA = provider.registerRequest('/api/me', { context: contextA })
			const reqB = provider.registerRequest('/api/me', { context: contextB })

			const [resA, resB] = await Promise.all([reqA, reqB])

			expect(callCount).toBe(2) // Never deduplicated across users!
			expect(resA).toEqual({ data: 'Secret_A' })
			expect(resB).toEqual({ data: 'Secret_B' })
		} finally {
			;(import.meta as any).server = origServer
		}
	})

	it('bypasses CApplicationCache when request carries cookie/authorization headers', async () => {
		const appCache = CApplicationCache.getInstance()
		const setSpy = vi.spyOn(appCache, 'set')
		const getSpy = vi.spyOn(appCache, 'get')

		const provider = new RequestProvider(ECacheStrategy.Application, 60000)

		const mockFetch = vi.fn().mockResolvedValue({ accountBalance: 5000 })
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		// Request with cookie
		await provider.request('/api/bank-account', {
			headers: { cookie: 'auth_session=12345' }
		})

		// Should NOT write to global CApplicationCache!
		expect(setSpy).not.toHaveBeenCalled()
		expect(getSpy).not.toHaveBeenCalled()
	})

	it('CServerSessionCache does not leak sessionId across SSR requests on server', async () => {
		const sessionCache = CServerSessionCache.getInstance()

		// Request 1 from User 1 (no existing cookie, gets assigned new session)
		const event1: any = { context: {} }
		const context1 = { event: event1 }

		await sessionCache.set('cart', [{ item: 'Apple' }], 60000, context1)
		const session1 = event1.context.sessionId
		expect(session1).toBeDefined()

		// Request 2 from User 2 (no existing cookie, must get DIFFERENT session)
		const event2: any = { context: {} }
		const context2 = { event: event2 }

		await sessionCache.set('cart', [{ item: 'Banana' }], 60000, context2)
		const session2 = event2.context.sessionId
		expect(session2).toBeDefined()

		// Sessions MUST be unique per request!
		expect(session1).not.toBe(session2)

		// User 2 reading cart should get Banana, User 1 should get Apple
		const cart1 = await sessionCache.get('cart', context1)
		const cart2 = await sessionCache.get('cart', context2)

		expect(cart1).toEqual([{ item: 'Apple' }])
		expect(cart2).toEqual([{ item: 'Banana' }])
	})

	it('does NOT forward cookies to third-party hosts (Finding 7)', async () => {
		const provider = new RequestProvider()
		;(provider as any)._useRealRequest = true

		let capturedHeaders: any = null
		const mockFetch = vi.fn().mockImplementation(async (_url, opts) => {
			capturedHeaders = opts?.headers
			return { status: 'ok' }
		})
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		const event: any = {
			context: {},
			node: { req: { headers: { host: 'mysite.com', cookie: 'secret_session=abc123xyz' } } }
		}
		const context = { event }

		// 1. Same origin (relative URL) -> cookie should be forwarded
		await provider.registerRequest('/api/profile', { context })
		expect(capturedHeaders?.cookie).toBe('secret_session=abc123xyz')

		// 2. Third party URL -> cookie must NOT be forwarded
		capturedHeaders = null
		await provider.registerRequest('https://partner-api.com/v1/webhook', { context })
		expect(capturedHeaders?.cookie).toBeUndefined()
	})

	it('isolates options.key cache keys across users with different auth credentials (Finding 10)', () => {
		const provider = new RequestProvider()

		const eventUserA = {
			context: {},
			node: { req: { headers: { cookie: 'auth=user_A_token' } } }
		}
		const eventUserB = {
			context: {},
			node: { req: { headers: { cookie: 'auth=user_B_token' } } }
		}

		const keyA = (provider as any).getUniqueKey('/api/shared', { key: 'custom_cache_key', context: { event: eventUserA } })
		const keyB = (provider as any).getUniqueKey('/api/shared', { key: 'custom_cache_key', context: { event: eventUserB } })

		expect(keyA).not.toEqual(keyB)
		expect(keyA).toContain('custom_cache_key|')
		expect(keyB).toContain('custom_cache_key|')
	})

	it('ADataProvider notifying setters trigger notify() on loading, error, and rowCount (Finding 8)', () => {
		const provider = new CFlatClientDataProvider({ pageSize: 10 })
		let notifyCount = 0

		provider.subscribe(() => {
			notifyCount++
		})

		// 1. loading
		provider.loading = true
		expect(notifyCount).toBe(1)
		expect(provider.loading).toBe(true)

		provider.loading = true // no change, should not notify
		expect(notifyCount).toBe(1)

		provider.loading = false
		expect(notifyCount).toBe(2)

		// 2. error
		provider.error = new Error('Test error')
		expect(notifyCount).toBe(3)
		expect(provider.error).toBeInstanceOf(Error)

		// 3. rowCount
		provider.rowCount = 150
		expect(notifyCount).toBe(4)
		expect(provider.rowCount).toBe(150)
	})

	describe('BUG-059: SSR cache isolation without event context', () => {
		it('bypasses CMemoryCache reads/writes on SSR when event context is absent', async () => {
			const provider = new RequestProvider(ECacheStrategy.Memory, 60000)
			;(provider as any)._useRealRequest = true

			let callCount = 0
			const mockFetch = vi.fn().mockImplementation(async () => {
				callCount++
				return { message: 'fresh-response', count: callCount }
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const memoryCache = (provider as any).cacheProvider || await CacheProviderFactory.getProvider(ECacheStrategy.Memory)
			const getSpy = vi.spyOn(memoryCache, 'get')
			const setSpy = vi.spyOn(memoryCache, 'set')

			// 1. Request without event context on server
			const res1 = await provider.registerRequest<any>('/api/tenant-data', {
				context: { isServer: true } // no event
			})
			expect(res1).toEqual({ message: 'fresh-response', count: 1 })
			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(getSpy).not.toHaveBeenCalled()
			expect(setSpy).not.toHaveBeenCalled()

			// 2. Second request to same URL without event context must NOT read from cache
			const res2 = await provider.registerRequest<any>('/api/tenant-data', {
				context: { isServer: true }
			})
			expect(res2).toEqual({ message: 'fresh-response', count: 2 })
			expect(mockFetch).toHaveBeenCalledTimes(2)
			expect(getSpy).not.toHaveBeenCalled()
			expect(setSpy).not.toHaveBeenCalled()
		})

		it('logs a developer warning on SSR when event context is missing and cookies cannot be forwarded', async () => {
			const provider = new RequestProvider()
			;(provider as any)._useRealRequest = true

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const mockFetch = vi.fn().mockResolvedValue({ status: 'ok' })
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			await provider.registerRequest('/api/profile', {
				context: { isServer: true } // no event context on SSR for same-origin relative URL
			})

			expect(warnSpy).toHaveBeenCalledWith(
				expect.stringContaining("[RequestProvider] SSR request to '/api/profile' executed without request event context; Cookie headers cannot be forwarded")
			)
			warnSpy.mockRestore()
		})
	})
})
