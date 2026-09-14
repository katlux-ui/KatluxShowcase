import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RequestProvider } from './RequestProvider'
import { getPlatformApp } from '../hydration/index'
import { useKatluxContext } from '@katlux/toolkit/composables/useKatluxContext'

describe('SSR Context & Isolation Specification (Bug 2 - SSR Isolation)', () => {
	const originalWindow = globalThis.window
	const originalKatluxApp = (globalThis as any).__KATLUX_APP__
	const originalUseRequestEvent = (globalThis as any).useRequestEvent

	beforeEach(() => {
		vi.restoreAllMocks()
		;(RequestProvider as any).requestsInFlight = new Map()
		;(RequestProvider as any).requestQueue = []
		;(RequestProvider as any).executing = false
		delete (globalThis as any).$fetch
		delete (globalThis as any).__KATLUX_APP__
		delete (globalThis as any).useRequestEvent
	})

	afterEach(() => {
		if (originalKatluxApp !== undefined) {
			;(globalThis as any).__KATLUX_APP__ = originalKatluxApp
		} else {
			delete (globalThis as any).__KATLUX_APP__
		}
		if (originalUseRequestEvent !== undefined) {
			;(globalThis as any).useRequestEvent = originalUseRequestEvent
		} else {
			delete (globalThis as any).useRequestEvent
		}
	})

	it('S-01: context = { event } → event-local in-flight map used (not static)', () => {
		const provider = new RequestProvider()
		const mockEvent: any = { context: {} }
		const options = { context: { event: mockEvent } }

		const map = (provider as any).getInFlightMap(options)

		expect(map).toBeDefined()
		expect(map).toBe(mockEvent.context.__katluxRequestsInFlight)
		expect(map).not.toBe((RequestProvider as any).requestsInFlight)
		expect((RequestProvider as any).requestsInFlight.size).toBe(0)
	})

	it('S-02: no context → static RequestProvider.requestsInFlight used', () => {
		const provider = new RequestProvider()

		const mapNoOptions = (provider as any).getInFlightMap(undefined)
		const mapEmptyOptions = (provider as any).getInFlightMap({})

		expect(mapNoOptions).toBe((RequestProvider as any).requestsInFlight)
		expect(mapEmptyOptions).toBe((RequestProvider as any).requestsInFlight)
	})

	it('S-03: two different events (user A/B) same URL → maps isolated', () => {
		const provider = new RequestProvider()
		const eventA: any = { context: {} }
		const eventB: any = { context: {} }

		const mapA = (provider as any).getInFlightMap({ context: { event: eventA } })
		const mapB = (provider as any).getInFlightMap({ context: { event: eventB } })

		expect(mapA).not.toBe(mapB)

		// Setting in map A does not pollute map B
		const dummyPromise = Promise.resolve('dataA')
		mapA.set('same_key', dummyPromise)

		expect(mapA.has('same_key')).toBe(true)
		expect(mapB.has('same_key')).toBe(false)
	})

	it('S-04: after globalThis.__KATLUX_APP__ = mockApp → getPlatformApp() returns mock (not null)', () => {
		const mockApp = { id: 'nuxt-test-app-instance', $router: {} }
		;(globalThis as any).__KATLUX_APP__ = mockApp

		expect(getPlatformApp()).toBe(mockApp)
	})

	it('S-05: before assignment → getPlatformApp() returns null', () => {
		delete (globalThis as any).__KATLUX_APP__

		expect(getPlatformApp()).toBeNull()
	})

	it('S-06: same-origin URL + event with cookie → $fetch called with cookie', async () => {
		const provider = new RequestProvider()
		;(provider as any)._useRealRequest = true

		let capturedOptions: any = null
		const mockFetch = vi.fn().mockImplementation(async (_url, opts) => {
			capturedOptions = opts
			return { success: true }
		})
		;(globalThis as any).$fetch = mockFetch

		const event = {
			context: {},
			node: {
				req: {
					headers: {
						host: 'example.com',
						cookie: 'session_token=secret_user_cookie',
					},
				},
			},
		}

		await provider.registerRequest('/api/profile/me', {
			context: { event },
		})

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(capturedOptions?.headers?.cookie).toBe('session_token=secret_user_cookie')
	})

	it('S-07: cross-origin URL + event with cookie → cookie NOT forwarded', async () => {
		const provider = new RequestProvider()
		;(provider as any)._useRealRequest = true

		let capturedOptions: any = null
		const mockFetch = vi.fn().mockImplementation(async (_url, opts) => {
			capturedOptions = opts
			return { data: 'public' }
		})
		;(globalThis as any).$fetch = mockFetch

		const event = {
			context: {},
			node: {
				req: {
					headers: {
						host: 'example.com',
						cookie: 'session_token=secret_user_cookie',
					},
				},
			},
		}

		await provider.registerRequest('https://third-party-api.com/v1/public-data', {
			context: { event },
		})

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(capturedOptions?.headers?.cookie).toBeUndefined()
	})

	it('S-08: raw Node.js event (no event.headers.get) → cookie forwarded via fallback', async () => {
		const provider = new RequestProvider()
		;(provider as any)._useRealRequest = true

		let capturedOptions: any = null
		const mockFetch = vi.fn().mockImplementation(async (_url, opts) => {
			capturedOptions = opts
			return { ok: true }
		})
		;(globalThis as any).$fetch = mockFetch

		// Pure Node event without web standard Fetch Headers interface
		const event: any = {
			context: {},
			node: {
				req: {
					headers: {
						cookie: 'raw_node_session=node123',
					},
				},
			},
		}

		await provider.registerRequest('/api/node-check', {
			context: { event },
		})

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(capturedOptions?.headers?.cookie).toBe('raw_node_session=node123')
	})

	it('S-09: 50 concurrent SSR requests same event same URL → $fetch called once only', async () => {
		const provider = new RequestProvider(undefined, undefined, true)
		;(provider as any)._useRealRequest = true

		let fetchCalls = 0
		const mockFetch = vi.fn().mockImplementation(async () => {
			fetchCalls++
			await new Promise((r) => setTimeout(r, 20))
			return { data: 'shared-result' }
		})
		;(globalThis as any).$fetch = mockFetch

		const event = { context: {} }
		const context = { event }

		const requests = Array.from({ length: 50 }, () =>
			provider.registerRequest<{ data: string }>('/api/heavy-ssr-resource', {
				deduplicate: true,
				context,
			})
		)

		const results = await Promise.all(requests)

		expect(fetchCalls).toBe(1)
		expect(results.length).toBe(50)
		expect(results.every((r) => r.data === 'shared-result')).toBe(true)
	})

	it('S-10: event without context object → getInFlightMap no crash, map created lazily', () => {
		const provider = new RequestProvider()
		// Naked event object without context property
		const bareEvent: any = {}

		const map = (provider as any).getInFlightMap({ context: { event: bareEvent } })

		expect(map).toBeInstanceOf(Map)
		expect(bareEvent.context).toBeDefined()
		expect(bareEvent.context.__katluxRequestsInFlight).toBe(map)
	})

	it('S-11: useKatluxContext() on client → returns null', () => {
		// Mock client environment where window exists and import.meta.server is false
		const clientContext = useKatluxContext()
		// In happy-dom test environment, window exists by default and import.meta.server is falsy/undefined
		expect(clientContext).toBeNull()
	})

	it('S-12: useKatluxContext() on server → returns { event }', () => {
		// Simulate server environment
		const mockEvent = { req: { url: '/test' }, context: {} }

		// Test 1: Via global useRequestEvent
		;(globalThis as any).useRequestEvent = () => mockEvent

		// Temporarily simulate server environment by saving window and deleting it
		const win = (globalThis as any).window
		delete (globalThis as any).window

		try {
			const ctx = useKatluxContext()
			expect(ctx).toEqual({ event: mockEvent })
		} finally {
			;(globalThis as any).window = win
		}

		// Test 2: Via __KATLUX_APP__.ssrContext.event
		delete (globalThis as any).useRequestEvent
		const mockSsrEvent = { id: 'ssr-event-999' }
		;(globalThis as any).__KATLUX_APP__ = {
			ssrContext: { event: mockSsrEvent },
		}

		delete (globalThis as any).window
		try {
			const ctx = useKatluxContext()
			expect(ctx).toEqual({ event: mockSsrEvent })
		} finally {
			;(globalThis as any).window = win
		}
	})
})
