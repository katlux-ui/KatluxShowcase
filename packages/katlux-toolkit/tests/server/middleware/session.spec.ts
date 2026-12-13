import { describe, it, expect, vi } from 'vitest'
import handler from '#toolkit/server/middleware/session'

describe('session middleware', () => {
	it('skips static assets and internal nuxt paths', () => {
		const ev1: any = { path: '/_nuxt/chunk.js', context: {} }
		handler(ev1)
		expect(ev1.context.sessionId).toBeUndefined()

		const ev2: any = { node: { req: { url: '/style.css' } }, context: {} }
		handler(ev2)
		expect(ev2.context.sessionId).toBeUndefined()
	})

	it('reuses existing _session_id cookie or generates a new one', () => {
		const evExisting: any = {
			path: '/dashboard',
			node: { req: { headers: { cookie: '_session_id=abc-123' } }, res: { getHeader: vi.fn(), setHeader: vi.fn() } },
			context: {}
		}
		handler(evExisting)
		expect(evExisting.context.sessionId).toBe('abc-123')

		const evNew: any = {
			path: '/dashboard',
			node: { req: { headers: {} }, res: { getHeader: vi.fn(), setHeader: vi.fn() } },
			context: {}
		}
		handler(evNew)
		expect(typeof evNew.context.sessionId).toBe('string')
		expect(evNew.context.sessionId.length).toBeGreaterThan(10)
	})

	it('falls back to getRandomValues and Math.random when randomUUID is unavailable', () => {
		const origCrypto = globalThis.crypto
		vi.stubGlobal('crypto', { getRandomValues: (arr: Uint8Array) => arr.fill(0xab) })
		const ev1: any = { path: '/p1', node: { req: { headers: {} }, res: { getHeader: vi.fn(), setHeader: vi.fn() } }, context: {} }
		handler(ev1)
		expect(ev1.context.sessionId).toMatch(/^[0-9a-f-]{36}$/)

		vi.stubGlobal('crypto', undefined)
		const ev2: any = { path: '/p2', node: { req: { headers: {} }, res: { getHeader: vi.fn(), setHeader: vi.fn() } }, context: {} }
		handler(ev2)
		expect(ev2.context.sessionId).toMatch(/^[0-9a-f-]{36}$/)
		vi.stubGlobal('crypto', origCrypto)
	})
})

