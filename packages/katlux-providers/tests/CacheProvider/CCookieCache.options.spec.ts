import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const h3 = vi.hoisted(() => ({
	setCookie: vi.fn(),
	deleteCookie: vi.fn(),
	getCookie: vi.fn(),
	parseCookies: vi.fn(() => ({})),
	getRequestProtocol: vi.fn(() => 'http')
}))
vi.mock('h3', () => h3)

vi.resetModules()
const { CCookieCache } = await import('../../services/CacheProvider/CCookieCache')

describe('CCookieCache security options (sameSite / secure / httpOnly / path)', () => {
	let writes: string[]

	beforeEach(() => {
		writes = []
		vi.stubGlobal('document', {
			get cookie() { return '' },
			set cookie(v: string) { writes.push(v) }
		})
		vi.stubGlobal('location', { protocol: 'http:' })
	})

	afterEach(() => {
		vi.unstubAllGlobals()
		vi.clearAllMocks()
		h3.getRequestProtocol.mockReturnValue('http')
	})

	describe('client writes (document.cookie)', () => {
		it('defaults to SameSite=Lax and Path=/ without Secure over plain HTTP', async () => {
			await new CCookieCache().set('k', 'v', 60000)
			expect(writes[0]).toContain('SameSite=Lax')
			expect(writes[0]).toContain('Path=/')
			expect(writes[0]).not.toContain('Secure')
		})

		it('auto-enables Secure when the page is served over HTTPS', async () => {
			vi.stubGlobal('location', { protocol: 'https:' })
			await new CCookieCache().set('k', 'v', 60000)
			expect(writes[0]).toContain('; Secure')
		})

		it('lets an explicit secure option override auto-detection in both directions', async () => {
			await new CCookieCache({ secure: true }).set('k', 'v', 60000)
			expect(writes[0]).toContain('; Secure')

			vi.stubGlobal('location', { protocol: 'https:' })
			await new CCookieCache({ secure: false }).set('k', 'v', 60000)
			expect(writes[1]).not.toContain('Secure')
		})

		it('honours custom sameSite and path, and reuses them when removing', async () => {
			const cache = new CCookieCache({ sameSite: 'strict', path: '/app' })
			await cache.set('k', 'v', 60000)
			await cache.remove('k')
			for (const w of writes) {
				expect(w).toContain('SameSite=Strict')
				expect(w).toContain('Path=/app')
			}
		})
	})

	describe('server writes (h3 setCookie)', () => {
		const event = { node: { req: { headers: {} }, res: {} } }

		it('is HttpOnly by default and Secure only when the request protocol is https', async () => {
			h3.getRequestProtocol.mockReturnValue('https')
			await new CCookieCache().set('k', 'v', 60000, { event })
			expect(h3.setCookie).toHaveBeenCalledWith(
				event,
				expect.any(String),
				expect.any(String),
				expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/', secure: true })
			)

			h3.getRequestProtocol.mockReturnValue('http')
			await new CCookieCache().set('k', 'v', 60000, { event })
			expect(h3.setCookie).toHaveBeenLastCalledWith(
				event,
				expect.any(String),
				expect.any(String),
				expect.objectContaining({ secure: false })
			)
		})

		it('lets explicit options override the defaults', async () => {
			await new CCookieCache({ secure: true, httpOnly: false, sameSite: 'none' }).set('k', 'v', 60000, { event })
			expect(h3.setCookie).toHaveBeenCalledWith(
				event,
				expect.any(String),
				expect.any(String),
				expect.objectContaining({ secure: true, httpOnly: false, sameSite: 'none' })
			)
		})

		it('applies the same attributes when deleting', async () => {
			h3.getRequestProtocol.mockReturnValue('https')
			await new CCookieCache().remove('k', { event })
			expect(h3.deleteCookie).toHaveBeenCalledWith(
				event,
				expect.any(String),
				expect.objectContaining({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' })
			)
		})
	})
})
