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

		const nuxtAppSession1 = { ssrContext: { event: { context: { sessionId: 'sess-1' } } } }
		const nuxtAppSession2 = { ssrContext: { event: { context: { sessionId: 'sess-2' } } } }

		// Set entries with 1000ms lifetime
		await cache.set('user:1', { name: 'Alice' }, 1000, nuxtAppSession1)
		await cache.set('user:2', { name: 'Bob' }, 1000, nuxtAppSession2)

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
			const nuxtApp = { ssrContext: { event: { context: { sessionId: `transient-${i}` } } } }
			await cache.set(`key-${i}`, { val: i }, 500, nuxtApp)
		}

		expect(CSessionCache.storage.size).toBe(50)

		// Fast-forward time so all 50 sessions expire
		vi.advanceTimersByTime(1000)

		// Calling cleanup or standard cache operation cleans up expired entries
		await cache.cleanupExpired()

		expect(CSessionCache.storage.size).toBe(0)
	})
})
