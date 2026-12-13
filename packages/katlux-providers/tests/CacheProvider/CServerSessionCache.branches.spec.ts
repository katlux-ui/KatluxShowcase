import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { CServerSessionCache } from '../../services/CacheProvider/CServerSessionCache'

describe('CServerSessionCache branch coverage', () => {
	beforeEach(() => {
		CServerSessionCache.storage.clear()
	})

	afterEach(() => {
		vi.restoreAllMocks()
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
		expect(CServerSessionCache.storage.get('s1')?.get('cache:valid')?.data).toBe(2)
	})

	it('getSessionId resolves all context shapes, enforces session isolation, and skips writes for __no_session__', async () => {
		const cache = CServerSessionCache.getInstance()

		// String context
		await cache.set('k1', 'v1', 60000, 'sess-str')
		expect(await cache.get('k1', 'sess-str')).toBe('v1')

		// Object { sessionId } — isolated from sess-str
		await cache.set('k2', 'v2', 60000, { sessionId: 'sess-obj' })
		expect(await cache.get('k2', { sessionId: 'sess-obj' })).toBe('v2')
		expect(await cache.get('k1', { sessionId: 'sess-obj' })).toBeNull()

		// No event context -> __no_session__ sentinel skips writes without creating storage bucket
		await cache.set('k3', 'v3', 60000)
		expect(await cache.get('k3')).toBeNull()
		expect(CServerSessionCache.storage.has('__no_session__')).toBe(false)

		// event.context.sessionId
		const eventWithCtx = { node: {}, context: { sessionId: 'sess-ctx' } }
		await cache.set('k4', 'v4', 60000, eventWithCtx)
		expect(await cache.get('k4', eventWithCtx)).toBe('v4')

		// Cookie header _session_id
		const eventWithCookie = { node: { req: { headers: { cookie: 'foo=1; _session_id=sess-cookie' } } } }
		await cache.set('k5', 'v5', 60000, eventWithCookie)
		expect(await cache.get('k5', eventWithCookie)).toBe('v5')
		expect(await cache.getKeyList(eventWithCookie)).toEqual(['k5'])
		expect(await cache.getKeyList('unknown-session')).toEqual([])

		// remove deletes only targeted key
		await cache.remove('k5', eventWithCookie)
		expect(await cache.get('k5', eventWithCookie)).toBeNull()
		expect(await cache.get('k4', eventWithCtx)).toBe('v4')
	})

	it('handles lazy TTL eviction, getRemainingTime, scoped/global removeByPrefix, and cleanupExpired', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const cache = CServerSessionCache.getInstance()
		const now = Date.now()

		await cache.set('grp:a', 's1-a', 60000, 's1')
		await cache.set('grp:b', 's1-b', 60000, 's1')
		await cache.set('keep:c', 's1-c', 60000, 's1')
		await cache.set('grp:a', 's2-a', 60000, 's2')
		await cache.set('keep:z', 's2-z', 60000, 's2')

		// getRemainingTime
		const rem = await cache.getRemainingTime('grp:a', 's1')
		expect(rem).toBeGreaterThan(0)
		expect(rem).toBeLessThanOrEqual(60000)
		expect(await cache.getRemainingTime('missing', 's1')).toBeNull()
		expect(await cache.getRemainingTime('grp:a', 'nonexistent-sess')).toBeNull()

		// removeByPrefix without session context warns and does NOT purge any session
		await cache.removeByPrefix('grp:')
		expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('removeByPrefix called without session context'))
		expect(await cache.get('grp:a', 's1')).toBe('s1-a')
		expect(await cache.get('grp:a', 's2')).toBe('s2-a')

		// Scoped removeByPrefix only invalidates matching prefix within that session
		await cache.removeByPrefix('grp:', 's1')
		expect(await cache.get('grp:a', 's1')).toBeNull()
		expect(await cache.get('grp:b', 's1')).toBeNull()
		expect(await cache.get('keep:c', 's1')).toBe('s1-c')
		expect(await cache.get('grp:a', 's2')).toBe('s2-a')

		// Global removeByPrefix ({ allSessions: true }) clears matching prefix across all sessions
		await cache.set('grp:x', 's1-x', 60000, 's1')
		await cache.removeByPrefix('grp:', { allSessions: true })
		expect(await cache.get('grp:x', 's1')).toBeNull()
		expect(await cache.get('grp:a', 's2')).toBeNull()
		expect(await cache.get('keep:c', 's1')).toBe('s1-c')
		expect(await cache.get('keep:z', 's2')).toBe('s2-z')

		// Lazy TTL eviction on get + cleanupExpired removes empty sessions
		CServerSessionCache.storage.get('s1')!.set('cache:lazy_exp', { data: 'old', timestamp: now - 5000, lifetime: 1000 })
		expect(await cache.getRemainingTime('lazy_exp', 's1')).toBe(0)
		expect(await cache.get('lazy_exp', 's1')).toBeNull()
		expect(CServerSessionCache.storage.get('s1')!.has('cache:lazy_exp')).toBe(false)

		CServerSessionCache.storage.set('s-expired-only', new Map([
			['cache:gone', { data: 'stale', timestamp: now - 5000, lifetime: 1000 }]
		]))
		await cache.cleanupExpired()
		expect(CServerSessionCache.storage.has('s-expired-only')).toBe(false)
		expect(await cache.get('keep:c', 's1')).toBe('s1-c')
	})
})
