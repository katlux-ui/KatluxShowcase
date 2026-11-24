import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { CApplicationCache } from '../../services/CacheProvider/CApplicationCache'

describe('CApplicationCache Unit & Watermark Tests', () => {
	const cache = CApplicationCache.getInstance()
	const serverContext = { event: {} }

	beforeEach(() => {
		CApplicationCache.clear()
	})

	afterEach(() => {
		CApplicationCache.clear()
	})

	it('stores and retrieves items correctly on server', async () => {
		await cache.set('test-key', { message: 'hello' }, 5000, serverContext)

		const result = await cache.get<{ message: string }>('test-key', serverContext)
		expect(result).toEqual({ message: 'hello' })

		const keyList = await cache.getKeyList(serverContext)
		expect(keyList).toContain('test-key')
	})

	it('evicts expired items on get()', async () => {
		await cache.set('expired-key', 'data', 10, serverContext)

		await new Promise(resolve => setTimeout(resolve, 25))

		const result = await cache.get('expired-key', serverContext)
		expect(result).toBeNull()

		const remaining = await cache.getRemainingTime('expired-key', serverContext)
		expect(remaining).toBeNull()
	})

	it('deletes entries with remove() and removeByPrefix()', async () => {
		await cache.set('user:1', 'Alice', 60000, serverContext)
		await cache.set('user:2', 'Bob', 60000, serverContext)
		await cache.set('post:1', 'Article', 60000, serverContext)

		await cache.remove('user:1', serverContext)
		expect(await cache.get('user:1', serverContext)).toBeNull()
		expect(await cache.get('user:2', serverContext)).toBe('Bob')

		await cache.removeByPrefix('user:', serverContext)
		expect(await cache.get('user:2', serverContext)).toBeNull()
		expect(await cache.get('post:1', serverContext)).toBe('Article')
	})

	it('purges expired entries via purgeExpiredEntries()', async () => {
		await cache.set('active', 'stays', 60000, serverContext)
		await cache.set('expired1', 'goes', 10, serverContext)
		await cache.set('expired2', 'goes', 10, serverContext)

		await new Promise(resolve => setTimeout(resolve, 25))

		CApplicationCache.purgeExpiredEntries()

		const snapshot = CApplicationCache.getSnapshot()
		expect(snapshot.has('cache:active')).toBe(true)
		expect(snapshot.has('cache:expired1')).toBe(false)
		expect(snapshot.has('cache:expired2')).toBe(false)
	})

	it('automatically triggers purgeExpiredEntries on set() when watermark is reached', async () => {
		// Mock MAX_ENTRIES temporarily to a small number
		const originalMax = (CApplicationCache as any).MAX_ENTRIES
		;(CApplicationCache as any).MAX_ENTRIES = 3

		try {
			await cache.set('item1', 'v1', 10, serverContext) // short TTL
			await cache.set('item2', 'v2', 10, serverContext) // short TTL
			await cache.set('item3', 'v3', 60000, serverContext) // long TTL

			await new Promise(resolve => setTimeout(resolve, 25))

			// Setting item4 exceeds MAX_ENTRIES (3), which triggers purgeExpiredEntries()
			await cache.set('item4', 'v4', 60000, serverContext)

			const snapshot = CApplicationCache.getSnapshot()
			expect(snapshot.has('cache:item1')).toBe(false)
			expect(snapshot.has('cache:item2')).toBe(false)
			expect(snapshot.has('cache:item3')).toBe(true)
			expect(snapshot.has('cache:item4')).toBe(true)
		} finally {
			;(CApplicationCache as any).MAX_ENTRIES = originalMax
		}
	})

	it('is server-only: returns null and does not store when called on client without server context', async () => {
		// In happy-dom test environment, window is defined.
		// Calling without server context must be a no-op on client.
		await cache.set('client-key', 'val', 5000)
		const res = await cache.get('client-key')
		expect(res).toBeNull()

		const keys = await cache.getKeyList()
		expect(keys).toEqual([])
	})
})
