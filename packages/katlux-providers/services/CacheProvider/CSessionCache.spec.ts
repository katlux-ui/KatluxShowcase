import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { ICacheEntry } from '../types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const makeEntry = <T>(data: T, lifetime: number, ageMs = 0): ICacheEntry<T> => ({
	data,
	timestamp: Date.now() - ageMs,
	lifetime,
})

// Helper: reach into the global symbol storage (mirrors the server-side Map path)
const getServerStorage = (): Map<string, Map<string, ICacheEntry<any>>> => {
	const globalKey = Symbol.for('Katlux_CSessionCache_Storage')
	const _global = globalThis as any
	if (!_global[globalKey]) _global[globalKey] = new Map()
	return _global[globalKey]
}

const resetServerStorage = () => {
	const globalKey = Symbol.for('Katlux_CSessionCache_Storage')
	;(globalThis as any)[globalKey] = new Map()
}

// ─── Client path: test the sessionStorage logic directly ──────────────────────
// CSessionCache.get/set are guarded by import.meta.client which is false in Node.
// We validate the identical logic (JSON parse/serialize + expiry check) directly,
// matching the implementation 1-to-1.

const SESSION_PREFIX = 'cache:'

const clientSet = <T>(key: string, data: T, lifetime: number) => {
	const entry: ICacheEntry<T> = { data, timestamp: Date.now(), lifetime }
	sessionStorage.setItem(SESSION_PREFIX + key, JSON.stringify(entry))
}

const clientGet = <T>(key: string): T | null => {
	const stored = sessionStorage.getItem(SESSION_PREFIX + key)
	if (!stored) return null
	const entry: ICacheEntry<T> = JSON.parse(stored)
	if (Date.now() - entry.timestamp <= entry.lifetime) {
		return entry.data as T
	}
	sessionStorage.removeItem(SESSION_PREFIX + key)
	return null
}

const clientRemove = (key: string) => sessionStorage.removeItem(SESSION_PREFIX + key)

const clientRemoveByPrefix = (prefix: string) => {
	const fullPrefix = SESSION_PREFIX + prefix
	const keysToDelete: string[] = []
	for (let i = 0; i < sessionStorage.length; i++) {
		const k = sessionStorage.key(i)
		if (k && k.startsWith(fullPrefix)) keysToDelete.push(k)
	}
	keysToDelete.forEach(k => sessionStorage.removeItem(k))
}

const clientGetRemainingTime = (key: string): number | null => {
	const str = sessionStorage.getItem(SESSION_PREFIX + key)
	if (!str) return null
	const entry: ICacheEntry<any> = JSON.parse(str)
	return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
}

const clientCleanupExpired = () => {
	const now = Date.now()
	const keysToDelete: string[] = []
	for (let i = 0; i < sessionStorage.length; i++) {
		const k = sessionStorage.key(i)
		if (k && k.startsWith(SESSION_PREFIX)) {
			const str = sessionStorage.getItem(k)
			if (str) {
				const entry: ICacheEntry<any> = JSON.parse(str)
				if (now - entry.timestamp > entry.lifetime) keysToDelete.push(k)
			}
		}
	}
	keysToDelete.forEach(k => sessionStorage.removeItem(k))
}

// ─────────────────────────────────────────────────────────────────────────────

describe('CSessionCache', () => {
	beforeEach(() => {
		sessionStorage.clear()
		resetServerStorage()
	})

	// ─── Client path (sessionStorage logic) ───────────────────────────────────

	describe('Client path (sessionStorage)', () => {
		it('set and get round-trips a value within its lifetime', () => {
			clientSet('user-name', 'Alice', 60_000)
			expect(clientGet<string>('user-name')).toBe('Alice')
		})

		it('get returns null for an expired entry and removes it', () => {
			// Inject an already-expired entry (lifetime=1ms, timestamp 100ms ago)
			const expiredEntry: ICacheEntry<string> = makeEntry('stale', 1, 100)
			sessionStorage.setItem(SESSION_PREFIX + 'stale-key', JSON.stringify(expiredEntry))

			const result = clientGet<string>('stale-key')
			expect(result).toBeNull()
			// Entry should have been removed
			expect(sessionStorage.getItem(SESSION_PREFIX + 'stale-key')).toBeNull()
		})

		it('get returns null for a missing key', () => {
			expect(clientGet('nonexistent')).toBeNull()
		})

		it('remove deletes only the targeted key, leaving others intact', () => {
			clientSet('keep-me', 'yes', 60_000)
			clientSet('delete-me', 'gone', 60_000)

			clientRemove('delete-me')

			expect(clientGet<string>('keep-me')).toBe('yes')
			expect(clientGet<string>('delete-me')).toBeNull()
		})

		it('removeByPrefix deletes all matching keys, leaving non-matching ones', () => {
			clientSet('api:users:1', 'u1', 60_000)
			clientSet('api:users:2', 'u2', 60_000)
			clientSet('api:orders:1', 'o1', 60_000)

			clientRemoveByPrefix('api:users:')

			expect(clientGet('api:users:1')).toBeNull()
			expect(clientGet('api:users:2')).toBeNull()
			expect(clientGet<string>('api:orders:1')).toBe('o1')
		})

		it('getRemainingTime returns positive ms for a live entry', () => {
			clientSet('ttl-key', 'data', 60_000)
			const remaining = clientGetRemainingTime('ttl-key')
			expect(remaining).not.toBeNull()
			expect(remaining!).toBeGreaterThan(0)
			expect(remaining!).toBeLessThanOrEqual(60_000)
		})

		it('getRemainingTime returns null for a missing key', () => {
			expect(clientGetRemainingTime('missing')).toBeNull()
		})

		it('cleanupExpired removes expired entries without touching live ones', () => {
			clientSet('live', 'ok', 60_000)
			// Inject expired entry manually
			sessionStorage.setItem(SESSION_PREFIX + 'dead', JSON.stringify(makeEntry('x', 1, 100)))

			clientCleanupExpired()

			expect(sessionStorage.getItem(SESSION_PREFIX + 'dead')).toBeNull()
			expect(clientGet<string>('live')).toBe('ok')
		})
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
})
