import { describe, it, expect, beforeEach } from 'vitest'
import { CServerSessionCache } from '../../services/CacheProvider/CServerSessionCache'

describe('CServerSessionCache branch coverage', () => {
	beforeEach(() => {
		CServerSessionCache.storage.clear()
	})

	it('purgeExpiredServerSessions removes expired entries and empty sessions, and respects maxSessionsToCheck', () => {
		const now = Date.now()
		const s1 = new Map<string, any>([
			['cache:expired', { data: 1, timestamp: now - 10000, lifetime: 1000 }],
			['cache:valid', { data: 2, timestamp: now, lifetime: 60000 }]
		])
		const s2 = new Map<string, any>([
			['cache:onlyExpired', { data: 3, timestamp: now - 10000, lifetime: 1000 }]
		])
		CServerSessionCache.storage.set('s1', s1)
		CServerSessionCache.storage.set('s2', s2)

		// Bounded check: only 1 session
		CServerSessionCache.purgeExpiredServerSessions(1)
		expect(CServerSessionCache.storage.get('s1')?.has('cache:expired')).toBe(false)
		expect(CServerSessionCache.storage.get('s1')?.has('cache:valid')).toBe(true)
		expect(CServerSessionCache.storage.has('s2')).toBe(true)

		// Full check: s2 becomes empty and is deleted
		CServerSessionCache.purgeExpiredServerSessions()
		expect(CServerSessionCache.storage.has('s2')).toBe(false)
	})

	it('getSessionId resolves string context, object.sessionId, __no_session__, event.context.sessionId, and cookie header', async () => {
		const cache = CServerSessionCache.getInstance()

		// String context
		await cache.set('k1', 'v1', 60000, 'sess-str')
		expect(await cache.get('k1', 'sess-str')).toBe('v1')

		// Object { sessionId }
		await cache.set('k2', 'v2', 60000, { sessionId: 'sess-obj' })
		expect(await cache.get('k2', { sessionId: 'sess-obj' })).toBe('v2')

		// No event context -> __no_session__ sentinel skips writes
		await cache.set('k3', 'v3', 60000)
		expect(await cache.get('k3')).toBeNull()

		// event.context.sessionId
		const eventWithCtx = { node: {}, context: { sessionId: 'sess-ctx' } }
		await cache.set('k4', 'v4', 60000, eventWithCtx)
		expect(await cache.get('k4', eventWithCtx)).toBe('v4')

		// Cookie header _session_id
		const eventWithCookie = { node: { req: { headers: { cookie: 'foo=1; _session_id=sess-cookie' } } } }
		await cache.set('k5', 'v5', 60000, eventWithCookie)
		expect(await cache.get('k5', eventWithCookie)).toBe('v5')

		// remove
		await cache.remove('k5', eventWithCookie)
		expect(await cache.get('k5', eventWithCookie)).toBeNull()
	})
})
