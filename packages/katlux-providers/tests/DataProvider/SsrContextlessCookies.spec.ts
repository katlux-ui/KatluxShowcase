import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { resolveAmbientContext } from '../../services/RequestProvider/requestHelpers/requestIdentityHelpers'
import { CAPIFlatServerDataProvider } from '../../services/DataProvider/CAPIFlatServerDataProvider'

describe('SSR contextless requests across await boundaries (BUG-107)', () => {
	const origUseRequestEvent = (globalThis as any).useRequestEvent
	const origGetEvent = (globalThis as any).__katlux_get_event
	const origFetch = (globalThis as any).$fetch

	beforeEach(() => {
		delete (globalThis as any).useRequestEvent
		delete (globalThis as any).__katlux_get_event
	})

	afterEach(() => {
		if (origUseRequestEvent !== undefined) (globalThis as any).useRequestEvent = origUseRequestEvent
		else delete (globalThis as any).useRequestEvent

		if (origGetEvent !== undefined) (globalThis as any).__katlux_get_event = origGetEvent
		else delete (globalThis as any).__katlux_get_event

		if (origFetch !== undefined) (globalThis as any).$fetch = origFetch
		else delete (globalThis as any).$fetch

		vi.restoreAllMocks()
	})

	it('captures ambient SSR context in ADataProvider constructor and preserves it across await', async () => {
		const mockEvent = {
			node: { req: { headers: { cookie: 'session=abc123', host: 'localhost:3000' } } },
			context: {}
		}
		let inSyncSetup = true
		;(globalThis as any).useRequestEvent = () => (inSyncSetup ? mockEvent : null)

		const provider = new CAPIFlatServerDataProvider({
			apiUrl: '/api/items',
			initialLoad: false
		})

		// Simulate crossing an await boundary where unctx loses useRequestEvent()
		await Promise.resolve()
		inSyncSetup = false

		expect(provider.context).toEqual({ event: mockEvent })
	})

	it('captures ambient SSR context in RequestProvider constructor and forwards Cookie header after await', async () => {
		const mockEvent = {
			node: { req: { headers: { cookie: '_session_id=xyz789', host: 'localhost:3000' } } },
			headers: new Headers({ cookie: '_session_id=xyz789', host: 'localhost:3000' }),
			context: {}
		}
		let inSyncSetup = true
		;(globalThis as any).useRequestEvent = () => (inSyncSetup ? mockEvent : null)

		const rp = new RequestProvider()

		// Simulate crossing an await boundary where unctx loses useRequestEvent()
		await Promise.resolve()
		inSyncSetup = false

		const fetchSpy = vi.fn().mockResolvedValue({ ok: true })
		;(globalThis as any).$fetch = fetchSpy

		await rp.registerRequest('/api/protected')

		expect(fetchSpy).toHaveBeenCalledTimes(1)
		const [, fetchOpts] = fetchSpy.mock.calls[0]
		const headers = fetchOpts?.headers || {}
		const cookieVal = headers.cookie || headers.Cookie
		expect(cookieVal).toContain('_session_id=xyz789')
	})

	it('resolveAmbientContext falls back to __katlux_get_event AsyncLocalStorage getter when useRequestEvent is null', () => {
		const alsEvent = {
			node: { req: { headers: { cookie: 'als_cookie=1' } } }
		}
		;(globalThis as any).useRequestEvent = () => null
		;(globalThis as any).__katlux_get_event = () => alsEvent

		const resolved = resolveAmbientContext()
		expect(resolved).toEqual({ event: alsEvent })
	})
})
