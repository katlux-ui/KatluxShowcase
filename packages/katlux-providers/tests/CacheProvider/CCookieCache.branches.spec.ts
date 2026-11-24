import { describe, it, expect, beforeEach, vi } from 'vitest'
import { CCookieCache } from '../../services/CacheProvider/CCookieCache'

function makeEvent(cookieHeader = '', proto = 'http') {
	const headers: Record<string, string> = {}
	if (cookieHeader) headers.cookie = cookieHeader
	return {
		node: {
			req: {
				headers,
				socket: { encrypted: proto === 'https' }
			},
			res: {
				getHeader: vi.fn(),
				setHeader: vi.fn()
			}
		}
	}
}

describe('CCookieCache branch coverage', () => {
	beforeEach(() => {
		vi.restoreAllMocks()
		document.cookie.split(';').forEach((c) => {
			const eq = c.indexOf('=')
			const name = eq > -1 ? c.slice(0, eq).trim() : c.trim()
			if (name) {
				document.cookie = `${name}=; Max-Age=0; Path=/`
			}
		})
	})

	it('getInstance and configure options', () => {
		const inst1 = CCookieCache.getInstance()
		const inst2 = CCookieCache.getInstance()
		expect(inst1).toBe(inst2)

		const custom = new CCookieCache({
			sameSite: 'strict',
			secure: true,
			httpOnly: false,
			path: '/app'
		})
		expect(custom.sameSite).toBe('strict')
		expect(custom.secure).toBe(true)
		expect(custom.httpOnly).toBe(false)
		expect(custom.path).toBe('/app')
	})

	it('getKeyList on client and server', async () => {
		const cache = new CCookieCache({ secure: false })
		expect(await cache.getKeyList()).toEqual([])

		await cache.set('k1', 'v1', 5000)
		document.cookie = 'other_cookie=123; Path=/'
		expect(await cache.getKeyList()).toEqual(['k1'])

		// Server with event
		const ev1 = makeEvent('cache:s1=x; non_cache=y')
		expect(await cache.getKeyList({ event: ev1 })).toEqual(['s1'])

		// Server with ssrContext.event
		const ev2 = makeEvent('cache:s2=x')
		expect(await cache.getKeyList({ ssrContext: { event: ev2 } })).toEqual(['s2'])

		// Non-server context falls back to client
		expect(await cache.getKeyList({ other: true })).toEqual(['k1'])
	})

	it('get on client and server including expiration and malformed values', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const cache = new CCookieCache({ secure: false })

		// Client valid
		await cache.set('valid', { a: 1 }, 5000)
		expect(await cache.get('valid')).toEqual({ a: 1 })

		// Client expired
		const expiredEntry = encodeURIComponent(JSON.stringify({ data: 'old', timestamp: Date.now() - 10000, lifetime: 1000 }))
		document.cookie = `cache:expired=${expiredEntry}; Path=/`
		expect(await cache.get('expired')).toBeNull()

		// Client malformed JSON & bad decodeURIComponent
		document.cookie = 'cache:badjson=%E0%A4%A; Path=/'
		expect(await cache.get('badjson')).toBeNull()
		expect(warnSpy).toHaveBeenCalled()

		// Client missing timestamp/lifetime
		document.cookie = `cache:incomplete=${encodeURIComponent(JSON.stringify({ data: 1 }))}; Path=/`
		expect(await cache.get('incomplete')).toBeNull()

		// Server valid
		const srvVal = encodeURIComponent(JSON.stringify({ data: 'srv', timestamp: Date.now(), lifetime: 5000 }))
		const ev = makeEvent(`cache:srvKey=${srvVal}`)
		expect(await cache.get('srvKey', { event: ev })).toBe('srv')

		// Server missing / invalid event
		expect(await cache.get('srvErr', { node: true })).toBeNull()
	})

	it('set and remove on server with resolveSecure branches', async () => {
		const cache = new CCookieCache() // secure undefined
		const evHttps = makeEvent('', 'https')
		await cache.set('s1', 'v', 5000, { event: evHttps })
		expect(evHttps.node.res.setHeader).toHaveBeenCalled()

		const evBad = { node: true }
		await cache.remove('s1', { event: evBad })
		await cache.remove('s1', { event: evHttps })
	})

	it('removeByPrefix, getRemainingTime, and cleanupExpired', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const cache = new CCookieCache({ secure: false })

		await cache.set('pre_1', 'a', 5000)
		await cache.set('pre_2', 'b', 5000)
		await cache.set('keep_1', 'c', 5000)

		expect(await cache.getRemainingTime('pre_1')).toBeGreaterThan(0)
		expect(await cache.getRemainingTime('missing')).toBeNull()

		// Server getRemainingTime
		const srvVal = encodeURIComponent(JSON.stringify({ data: 'x', timestamp: Date.now(), lifetime: 5000 }))
		const ev = makeEvent(`cache:srv=${srvVal}`)
		expect(await cache.getRemainingTime('srv', { event: ev })).toBeGreaterThan(0)
		expect(await cache.getRemainingTime('srvErr', { node: true })).toBeNull()

		// Malformed getRemainingTime
		document.cookie = 'cache:badrem=%E0%A4%A; Path=/'
		expect(await cache.getRemainingTime('badrem')).toBeNull()

		document.cookie = `cache:nots=${encodeURIComponent(JSON.stringify({ data: 1 }))}; Path=/`
		expect(await cache.getRemainingTime('nots')).toBeNull()

		// removeByPrefix
		await cache.removeByPrefix('pre_')
		expect(await cache.get('pre_1')).toBeNull()
		expect(await cache.get('keep_1')).toBe('c')

		// cleanupExpired
		const expiredEntry = encodeURIComponent(JSON.stringify({ data: 'old', timestamp: Date.now() - 10000, lifetime: 1000 }))
		document.cookie = `cache:exp_clean=${expiredEntry}; Path=/`
		document.cookie = 'cache:bad_clean=%E0%A4%A; Path=/'
		await cache.cleanupExpired()
		expect(warnSpy).toHaveBeenCalled()
	})
})
