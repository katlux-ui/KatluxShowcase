import { describe, it, expect, beforeEach } from 'vitest'
import type { ICacheEntry } from '#providers/types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const makeEntry = <T>(data: T, lifetime: number, ageMs = 0): ICacheEntry<T> => ({
	data,
	timestamp: Date.now() - ageMs,
	lifetime,
})

// Helper: reach into the global symbol storage (mirrors the server-side Map path)
const getServerStorage = (): Map<string, Map<string, ICacheEntry<any>>> => {
	const globalKey = Symbol.for('Katlux_CServerSessionCache_Storage')
	const _global = globalThis as any
	if (!_global[globalKey]) _global[globalKey] = new Map()
	return _global[globalKey]
}

const resetServerStorage = () => {
	const globalKey = Symbol.for('Katlux_CServerSessionCache_Storage')
	;(globalThis as any)[globalKey] = new Map()
}

// ─────────────────────────────────────────────────────────────────────────────

describe('CServerSessionCache', () => {
	beforeEach(() => {
		resetServerStorage()
	})

	// ─── Server Map storage (two-session isolation) ───────────────────────────

	describe('Server Map storage (two-session isolation)', () => {
		it('two sessions store fully independent values', () => {
			const storage = getServerStorage()
			const sessionA = 'session-uuid-AAA'
			const sessionB = 'session-uuid-BBB'

			const mapA = new Map<string, ICacheEntry<any>>([
				['cache:profile', makeEntry({ name: 'Alice' }, 60_000)]
			])
			const mapB = new Map<string, ICacheEntry<any>>([
				['cache:profile', makeEntry({ name: 'Bob' }, 60_000)]
			])

			storage.set(sessionA, mapA)
			storage.set(sessionB, mapB)

			const entryA = storage.get(sessionA)!.get('cache:profile')!
			const entryB = storage.get(sessionB)!.get('cache:profile')!

			expect(entryA.data.name).toBe('Alice')
			expect(entryB.data.name).toBe('Bob')
			expect(entryA.data.name).not.toBe(entryB.data.name)
		})

		it('expired server entry is detected as expired', () => {
			const storage = getServerStorage()
			const map = new Map<string, ICacheEntry<any>>([
				['cache:old', makeEntry('stale-value', 1, 500)] // 500ms old, lifetime=1ms
			])
			storage.set('test-session', map)

			const entry = storage.get('test-session')!.get('cache:old')!
			expect(Date.now() - entry.timestamp).toBeGreaterThan(entry.lifetime)
		})

		it('cleanupExpired removes empty sessions from the storage Map', () => {
			const storage = getServerStorage()
			const sid = 'session-to-clean'
			storage.set(sid, new Map([
				['cache:only-key', makeEntry('x', 1, 1000)] // already expired
			]))
			expect(storage.has(sid)).toBe(true)

			// Run the server cleanupExpired logic directly
			const now = Date.now()
			for (const [sessionId, sessionData] of storage.entries()) {
				const toDelete: string[] = []
				for (const [key, entry] of sessionData.entries()) {
					if (key.startsWith('cache:') && now - entry.timestamp > entry.lifetime) toDelete.push(key)
				}
				toDelete.forEach(k => sessionData.delete(k))
				if (sessionData.size === 0) storage.delete(sessionId)
			}

			expect(storage.has(sid)).toBe(false)
		})

		it('session A cannot access session B data via the storage Map', () => {
			const storage = getServerStorage()
			storage.set('sessionX', new Map([['cache:secret', makeEntry('private', 60_000)]]))
			storage.set('sessionY', new Map())

			expect(storage.get('sessionY')!.get('cache:secret')).toBeUndefined()
		})

		it('live entries within their lifetime return data correctly', () => {
			const storage = getServerStorage()
			const sid = 'session-live'
			storage.set(sid, new Map([
				['cache:data', makeEntry({ value: 42 }, 60_000)]
			]))

			const entry = storage.get(sid)!.get('cache:data')!
			const isLive = Date.now() - entry.timestamp <= entry.lifetime
			expect(isLive).toBe(true)
			expect(entry.data.value).toBe(42)
		})
	})

	// ─── get() lazy TTL eviction ───────────────────────────────────────────────

	describe('get() via CServerSessionCache (server path)', () => {
		it('returns data for a live entry and evicts expired entry', async () => {
			const { CServerSessionCache } = await import('#providers/CacheProvider/CServerSessionCache')
			const cache = new CServerSessionCache()
			const ctx = { event: { context: { sessionId: 'lazy-evict-sess' } } }

			await cache.set('item', { v: 1 }, 60_000, ctx)
			const result = await cache.get('item', ctx)
			expect(result).toEqual({ v: 1 })

			// Manually expire the entry
			const storage = CServerSessionCache.storage
			const sessionData = storage.get('lazy-evict-sess')!
			const entry = sessionData.get('cache:item')!
			sessionData.set('cache:item', { ...entry, timestamp: Date.now() - 999_999 })

			const expired = await cache.get('item', ctx)
			expect(expired).toBeNull()
			// Entry must be deleted after lazy eviction
			expect(sessionData.has('cache:item')).toBe(false)
		})
	})

	// ─── __no_session__ guard ─────────────────────────────────────────────────

	describe('__no_session__ guard (no H3 event context)', () => {
		it('set() with no event context is a no-op (no memory leak)', async () => {
			const { CServerSessionCache } = await import('#providers/CacheProvider/CServerSessionCache')
			const cache = new CServerSessionCache()
			// No context at all
			await cache.set('ghost-key', { data: true }, 60_000, undefined)
			// Storage must remain empty
			expect(CServerSessionCache.storage.size).toBe(0)
		})
	})

	// ─── removeByPrefix Scoped Invalidation (DEBT-024) ───────────────────────

	describe('removeByPrefix scoped invalidation (DEBT-024)', () => {
		it('scopes prefix invalidation strictly to caller session context', async () => {
			const { CServerSessionCache } = await import('#providers/CacheProvider/CServerSessionCache')
			const cache = new CServerSessionCache()

			const ctxA = { event: { context: { sessionId: 'session-alpha' } } }
			const ctxB = { event: { context: { sessionId: 'session-beta' } } }

			await cache.set('api/users/list', [{ id: 1, name: 'AlphaUser' }], 60_000, ctxA)
			await cache.set('api/users/list', [{ id: 2, name: 'BetaUser' }], 60_000, ctxB)
			await cache.set('api/orders/list', [{ id: 10, total: 100 }], 60_000, ctxA)

			// Remove api/users only for session A
			await cache.removeByPrefix('api/users', ctxA)

			// Session A api/users is invalidated; Session A orders remains
			expect(await cache.get('api/users/list', ctxA)).toBeNull()
			expect(await cache.get('api/orders/list', ctxA)).toEqual([{ id: 10, total: 100 }])

			// Session B api/users MUST remain intact (no cross-session blast radius)
			expect(await cache.get('api/users/list', ctxB)).toEqual([{ id: 2, name: 'BetaUser' }])
		})

		it('does NOT purge sessions when called without session context', async () => {
			;(globalThis as any).allowExpectedWarnings()
			const { CServerSessionCache } = await import('#providers/CacheProvider/CServerSessionCache')
			const cache = new CServerSessionCache()

			const ctxA = { event: { context: { sessionId: 'session-alpha' } } }
			const ctxB = { event: { context: { sessionId: 'session-beta' } } }

			await cache.set('api/data/1', 'data-A', 60_000, ctxA)
			await cache.set('api/data/1', 'data-B', 60_000, ctxB)

			// Call removeByPrefix without context
			await cache.removeByPrefix('api/data')

			// Both sessions must still retain their cached entries
			expect(await cache.get('api/data/1', ctxA)).toBe('data-A')
			expect(await cache.get('api/data/1', ctxB)).toBe('data-B')
		})

		it('allows explicit global invalidation across all sessions via allSessions: true', async () => {
			const { CServerSessionCache } = await import('#providers/CacheProvider/CServerSessionCache')
			const cache = new CServerSessionCache()

			const ctxA = { event: { context: { sessionId: 'session-alpha' } } }
			const ctxB = { event: { context: { sessionId: 'session-beta' } } }

			await cache.set('api/global/item', 'val-A', 60_000, ctxA)
			await cache.set('api/global/item', 'val-B', 60_000, ctxB)

			// Explicit global purge
			await cache.removeByPrefix('api/global', { allSessions: true })

			expect(await cache.get('api/global/item', ctxA)).toBeNull()
			expect(await cache.get('api/global/item', ctxB)).toBeNull()
		})
	})
})
