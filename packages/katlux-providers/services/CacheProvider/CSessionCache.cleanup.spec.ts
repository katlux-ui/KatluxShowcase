import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { CSessionCache } from './CSessionCache'

describe('CSessionCache Server Cleanup (Issue 5)', () => {
	beforeEach(() => {
		CSessionCache.storage.clear()
		vi.useFakeTimers()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('purges expired entries across all sessions and deletes empty sessions', async () => {
		const cache = new CSessionCache()

		const contextSession1 = { event: { context: { sessionId: 'sess-1' } } }
		const contextSession2 = { event: { context: { sessionId: 'sess-2' } } }

		// Set entries with 1000ms lifetime
		await cache.set('user:1', { name: 'Alice' }, 1000, contextSession1)
		await cache.set('user:2', { name: 'Bob' }, 1000, contextSession2)

		expect(CSessionCache.storage.has('sess-1')).toBe(true)
		expect(CSessionCache.storage.has('sess-2')).toBe(true)

		// Advance time past lifetime
		vi.advanceTimersByTime(2000)

		// Execute cleanup
		await cache.cleanupExpired()

		// Expired items and empty session maps must be cleaned up
		expect(CSessionCache.storage.has('sess-1')).toBe(false)
		expect(CSessionCache.storage.has('sess-2')).toBe(false)
	})

	it('opportunistically or periodically cleans up stale sessions without unbounded growth', async () => {
		const cache = new CSessionCache()

		// Simulate 50 transient sessions that expire
		for (let i = 0; i < 50; i++) {
			const contextSession = { event: { context: { sessionId: `transient-${i}` } } }
			await cache.set(`key-${i}`, { val: i }, 500, contextSession)
		}

		expect(CSessionCache.storage.size).toBe(50)

		// Fast-forward time so all 50 sessions expire
		vi.advanceTimersByTime(1000)

		// Calling cleanup or standard cache operation cleans up expired entries
		await cache.cleanupExpired()

		expect(CSessionCache.storage.size).toBe(0)
	})

	it('automatically purges expired sessions when reaching MAX_SERVER_SESSIONS on set()', async () => {
		const cache = new CSessionCache()
		const originalMax = CSessionCache.MAX_SERVER_SESSIONS
		CSessionCache.MAX_SERVER_SESSIONS = 5 // low watermark for test

		try {
			// Add 5 sessions that expire in 100ms
			for (let i = 0; i < 5; i++) {
				const ctx = { event: { context: { sessionId: `exp-${i}` } } }
				await cache.set('test', { i }, 100, ctx)
			}
			expect(CSessionCache.storage.size).toBe(5)

			// Advance time past expiration
			vi.advanceTimersByTime(200)

			// Next set() should trigger purgeExpiredServerSessions() without background interval
			const newCtx = { event: { context: { sessionId: 'new-sess' } } }
			await cache.set('test', { ok: true }, 5000, newCtx)

			// All 5 expired sessions were purged; only new session remains
			expect(CSessionCache.storage.size).toBe(1)
			expect(CSessionCache.storage.has('new-sess')).toBe(true)
		} finally {
			CSessionCache.MAX_SERVER_SESSIONS = originalMax
		}
	})
})
