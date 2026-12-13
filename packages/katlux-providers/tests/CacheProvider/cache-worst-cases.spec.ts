import { describe, it, expect, beforeEach } from 'vitest'
import { CLocalStorageCache } from '#providers/CacheProvider/CLocalStorageCache'
import { CMemoryCache } from '#providers/CacheProvider/CMemoryCache'

describe('Cache Providers — Worst Cases & Resilient Recovery (TASK-010)', () => {
	beforeEach(() => {
		localStorage.clear()
	})

	describe('Corrupted & Tampered Serialized Data', () => {
		it('recovers gracefully when LocalStorage contains unparseable / malformed JSON', async () => {
			;(globalThis as any).allowExpectedWarnings()
			const cache = CLocalStorageCache.getInstance()

			// Intentionally write invalid non-JSON strings directly to cache keys
			localStorage.setItem('cache:corrupted_key_1', 'NOT_JSON{bad[syntax')
			localStorage.setItem('cache:corrupted_key_2', 'undefined')
			localStorage.setItem('cache:corrupted_key_3', '{"data": unquoted}')

			// Getting corrupted key should return null and not throw
			expect(await cache.get('corrupted_key_1')).toBeNull()
			expect(await cache.get('corrupted_key_2')).toBeNull()
			expect(await cache.get('corrupted_key_3')).toBeNull()

			// Cleanup expired should also handle corrupted items without crashing
			await expect(cache.cleanupExpired()).resolves.not.toThrow()
		})

		it('handles entries with invalid, NaN, or negative timestamps cleanly', async () => {
			const cache = CLocalStorageCache.getInstance()

			// Write entries with invalid timestamps
			localStorage.setItem('cache:nan_time', JSON.stringify({ data: 'nan', timestamp: NaN, lifetime: 60000 }))
			localStorage.setItem('cache:negative_time', JSON.stringify({ data: 'neg', timestamp: -1000, lifetime: 500 }))
			localStorage.setItem('cache:infinite_lifetime', JSON.stringify({ data: 'inf', timestamp: Date.now(), lifetime: Infinity }))

			// NaN time will fail difference check (Date.now() - NaN is NaN > lifetime is false)
			// Negative time is expired (Date.now() - (-1000) > 500)
			expect(await cache.get('negative_time')).toBeNull()

			// Remaining time for invalid timestamp returns null or 0, never throws
			expect(await cache.getRemainingTime('nan_time')).toBeDefined()
		})
	})

	describe('Memory Cache Extreme Boundaries', () => {
		it('CMemoryCache handles keys with special characters, emojis, and URL escapes', async () => {
			const mem = CMemoryCache.getInstance()
			const complexKeys = [
				'api/v1/users?page=1&sort=desc',
				'key with spaces and \n newlines',
				'🚀_emoji_key_🔥',
				'<script>alert("xss")</script>',
				'../../path/traversal/attempt'
			]

			for (const k of complexKeys) {
				await mem.set(k, { key: k, status: 'ok' }, 5000)
				const retrieved = await mem.get(k)
				expect(retrieved).toEqual({ key: k, status: 'ok' })
				await mem.remove(k)
				expect(await mem.get(k)).toBeNull()
			}
		})
	})
})
