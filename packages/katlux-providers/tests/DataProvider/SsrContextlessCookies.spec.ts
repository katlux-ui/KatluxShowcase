import { AsyncLocalStorage } from 'node:async_hooks'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { resolveAmbientContext } from '#providers/RequestProvider/requestHelpers/requestIdentityHelpers'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'

describe('SSR context resolution & cross-request isolation', () => {
	const origUseRequestEvent = (globalThis as any).useRequestEvent
	const origUseNuxtApp = (globalThis as any).useNuxtApp
	const origUseRequestHeaders = (globalThis as any).useRequestHeaders
	const origKatluxEvent = (globalThis as any).__katlux_event
	const origH3Event = (globalThis as any).__h3_event
	const origGetEvent = (globalThis as any).__katlux_get_event
	const origFetch = (globalThis as any).$fetch

	beforeEach(() => {
		delete (globalThis as any).useRequestEvent
		delete (globalThis as any).useNuxtApp
		delete (globalThis as any).useRequestHeaders
		delete (globalThis as any).__katlux_event
		delete (globalThis as any).__h3_event
		delete (globalThis as any).__katlux_get_event
		RequestProvider.setContextResolver(undefined)
	})

	afterEach(() => {
		if (origUseRequestEvent !== undefined) (globalThis as any).useRequestEvent = origUseRequestEvent
		else delete (globalThis as any).useRequestEvent

		if (origUseNuxtApp !== undefined) (globalThis as any).useNuxtApp = origUseNuxtApp
		else delete (globalThis as any).useNuxtApp

		if (origUseRequestHeaders !== undefined) (globalThis as any).useRequestHeaders = origUseRequestHeaders
		else delete (globalThis as any).useRequestHeaders

		if (origKatluxEvent !== undefined) (globalThis as any).__katlux_event = origKatluxEvent
		else delete (globalThis as any).__katlux_event

		if (origH3Event !== undefined) (globalThis as any).__h3_event = origH3Event
		else delete (globalThis as any).__h3_event

		if (origGetEvent !== undefined) (globalThis as any).__katlux_get_event = origGetEvent
		else delete (globalThis as any).__katlux_get_event

		if (origFetch !== undefined) (globalThis as any).$fetch = origFetch
		else delete (globalThis as any).$fetch

		RequestProvider.setContextResolver(undefined)
		vi.restoreAllMocks()
	})

	it('resolveAmbientContext falls back to AsyncLocalStorage when useRequestEvent and useNuxtApp throw', () => {
		const alsEvent = {
			node: { req: { headers: { cookie: 'als_session=token123' } } }
		}
		;(globalThis as any).useRequestEvent = () => {
			throw new Error('Nuxt instance unavailable')
		}
		;(globalThis as any).useNuxtApp = () => {
			throw new Error('Nuxt instance unavailable')
		}
		;(globalThis as any).__katlux_get_event = () => alsEvent

		const resolved = resolveAmbientContext()
		expect(resolved).toEqual({ event: alsEvent })
	})

	it('resolveAmbientContext falls back to AsyncLocalStorage when custom contextResolver throws', () => {
		const alsEvent = {
			node: { req: { headers: { cookie: 'als_session=from_als' } } }
		}
		;(globalThis as any).__katlux_get_event = () => alsEvent

		const resolved = resolveAmbientContext(undefined, () => {
			throw new Error('Resolver failure')
		})
		expect(resolved).toEqual({ event: alsEvent })
	})

	it('resolveAmbientContext falls back to useRequestHeaders when earlier resolvers throw', () => {
		;(globalThis as any).useRequestEvent = () => {
			throw new Error('useRequestEvent unavailable')
		}
		;(globalThis as any).useNuxtApp = () => {
			throw new Error('useNuxtApp unavailable')
		}
		;(globalThis as any).__katlux_get_event = () => {
			throw new Error('ALS unavailable')
		}
		;(globalThis as any).useRequestHeaders = () => ({ cookie: 'header_cookie=abc' })

		const resolved = resolveAmbientContext()
		expect(resolved).toEqual({ headers: { cookie: 'header_cookie=abc' }, isServer: true })
	})

	it('does not leak setup-time cookie on a singleton RequestProvider during a subsequent contextless request', async () => {
		const userAEvent = {
			node: { req: { headers: { cookie: '_session_id=userA_secret', host: 'localhost:3000' } } },
			headers: new Headers({ cookie: '_session_id=userA_secret', host: 'localhost:3000' }),
			context: {}
		}

		// Singleton created during User A's SSR request
		;(globalThis as any).useRequestEvent = () => userAEvent
		const singletonRp = new RequestProvider()

		// Subsequent contextless request (e.g. background job or another request where no ambient event exists)
		;(globalThis as any).useRequestEvent = () => null

		const fetchSpy = vi.fn().mockResolvedValue({ ok: true })
		;(globalThis as any).$fetch = fetchSpy

		await singletonRp.registerRequest('/api/protected')

		expect(fetchSpy).toHaveBeenCalledTimes(1)
		const [, fetchOpts] = fetchSpy.mock.calls[0]
		const headers = fetchOpts?.headers || {}
		const cookieVal = headers.cookie || headers.Cookie
		expect(cookieVal).toBeUndefined()
	})

	it('does not leak User A cookie to User B on a singleton RequestProvider using AsyncLocalStorage across await', async () => {
		const als = new AsyncLocalStorage<any>()
		;(globalThis as any).__katlux_get_event = () => als.getStore()
		;(globalThis as any).useRequestEvent = () => {
			throw new Error('Nuxt instance unavailable after await')
		}

		const userAEvent = {
			node: { req: { headers: { cookie: 'session=userA', host: 'localhost:3000' } } },
			headers: new Headers({ cookie: 'session=userA', host: 'localhost:3000' }),
			context: {}
		}
		const userBEvent = {
			node: { req: { headers: { cookie: 'session=userB', host: 'localhost:3000' } } },
			headers: new Headers({ cookie: 'session=userB', host: 'localhost:3000' }),
			context: {}
		}

		const fetchSpy = vi.fn().mockResolvedValue({ ok: true })
		;(globalThis as any).$fetch = fetchSpy

		// Singleton created inside User A's request scope
		const singletonRp = als.run(userAEvent, () => new RequestProvider())

		await als.run(userAEvent, async () => {
			await Promise.resolve()
			await singletonRp.registerRequest('/api/profile')
		})

		await als.run(userBEvent, async () => {
			await Promise.resolve()
			await singletonRp.registerRequest('/api/profile')
		})

		// Contextless request after both users
		await singletonRp.registerRequest('/api/profile')

		expect(fetchSpy).toHaveBeenCalledTimes(3)
		expect(fetchSpy.mock.calls[0][1]?.headers?.cookie).toContain('session=userA')
		expect(fetchSpy.mock.calls[1][1]?.headers?.cookie).toContain('session=userB')
		expect(fetchSpy.mock.calls[1][1]?.headers?.cookie).not.toContain('session=userA')
		expect(fetchSpy.mock.calls[2][1]?.headers?.cookie).toBeUndefined()

		// Identity cache keys must differ per user and never reuse User A's identity
		const keyA = als.run(userAEvent, () => singletonRp.getUniqueKey('/api/profile'))
		const keyB = als.run(userBEvent, () => singletonRp.getUniqueKey('/api/profile'))
		const keyAnon = singletonRp.getUniqueKey('/api/profile')
		expect(keyA).not.toBe(keyB)
		expect(keyA).not.toBe(keyAnon)
		expect(keyB).not.toBe(keyAnon)
	})

	it('does not capture setup-time SSR context in ADataProvider constructor and isolates singleton data providers across requests', async () => {
		const als = new AsyncLocalStorage<any>()
		;(globalThis as any).__katlux_get_event = () => als.getStore()

		const userAEvent = {
			node: { req: { headers: { cookie: 'session=userA_data', host: 'localhost:3000' } } },
			headers: new Headers({ cookie: 'session=userA_data', host: 'localhost:3000' }),
			context: {}
		}
		const userBEvent = {
			node: { req: { headers: { cookie: 'session=userB_data', host: 'localhost:3000' } } },
			headers: new Headers({ cookie: 'session=userB_data', host: 'localhost:3000' }),
			context: {}
		}

		// Simulate module-level singleton created while User A's SSR event is active
		;(globalThis as any).useRequestEvent = () => userAEvent
		const singletonProvider = new CAPIFlatServerDataProvider({
			initialLoad: false,
			SSR: true
		})
		await singletonProvider.setAPIUrl('/api/items')

		// Constructor must not pin ambient context on the provider instance
		expect(singletonProvider.context).toBeNull()

		// Now useRequestEvent throws outside setup; ALS provides the active request
		;(globalThis as any).useRequestEvent = () => {
			throw new Error('Nuxt instance unavailable')
		}

		const fetchSpy = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
		;(globalThis as any).$fetch = fetchSpy

		await als.run(userBEvent, async () => {
			await singletonProvider.loadPageData()
		})

		// Contextless request must not leak either User A or User B's cookie
		await singletonProvider.loadPageData()

		expect(fetchSpy).toHaveBeenCalledTimes(2)
		const userBCookie = fetchSpy.mock.calls[0][1]?.headers?.cookie
		const anonCookie = fetchSpy.mock.calls[1][1]?.headers?.cookie
		expect(userBCookie).toContain('session=userB_data')
		expect(userBCookie).not.toContain('session=userA_data')
		expect(anonCookie).toBeUndefined()
	})

	it('preserves explicitly passed options.context on ADataProvider', () => {
		const explicitEvent = {
			node: { req: { headers: { cookie: 'session=explicit', host: 'localhost:3000' } } },
			context: {}
		}
		const provider = new CAPIFlatServerDataProvider({
			apiUrl: '/api/items',
			initialLoad: false,
			context: { event: explicitEvent }
		})

		expect(provider.context).toEqual({ event: explicitEvent })
	})

	it('strips options.event from lastOptions on SSR so refresh() does not leak User A cookie', async () => {
		const userAEvent = {
			node: { req: { headers: { cookie: 'session=userA_refresh', host: 'localhost:3000' } } },
			headers: new Headers({ cookie: 'session=userA_refresh', host: 'localhost:3000' }),
			context: {}
		}

		const fetchSpy = vi.fn().mockResolvedValue({ ok: true })
		;(globalThis as any).$fetch = fetchSpy

		const singletonRp = new RequestProvider()
		singletonRp.onDataReceived(() => {})

		await singletonRp.registerRequest('/api/profile', { event: userAEvent as any })
		await singletonRp.refresh()

		expect(fetchSpy).toHaveBeenCalledTimes(2)
		expect(fetchSpy.mock.calls[0][1]?.headers?.cookie).toContain('session=userA_refresh')
		expect(fetchSpy.mock.calls[1][1]?.headers?.cookie).toBeUndefined()
	})
})
