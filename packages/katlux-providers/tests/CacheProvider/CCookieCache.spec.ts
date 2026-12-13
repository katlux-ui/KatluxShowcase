import { describe, it, expect, beforeEach } from 'vitest'
import { CCookieCache } from '#providers/CacheProvider/CCookieCache'

describe('CCookieCache (Issue 3 & 11)', () => {
	let cache: CCookieCache
	let mockCookieStore = new Map<string, string>()

	beforeEach(() => {
		cache = new CCookieCache()
		mockCookieStore = new Map<string, string>()

		// Mock document.cookie
		Object.defineProperty(globalThis, 'document', {
			value: {
				get cookie() {
					return Array.from(mockCookieStore.entries())
						.map(([k, v]) => `${k}=${v}`)
						.join('; ')
				},
				set cookie(val: string) {
					// Parse "key=value; Max-Age=..."
					const parts = val.split(';')
					const [k, v] = parts[0].split('=')
					if (k && v !== undefined) {
						// If max-age=0 or empty, delete
						if (val.includes('Max-Age=0')) {
							mockCookieStore.delete(k.trim())
						} else {
							mockCookieStore.set(k.trim(), v.trim())
						}
					}
				}
			},
			configurable: true,
			writable: true
		})
	})

	it('properly round-trips data on the client by decoding URI components on get()', async () => {
		const key = 'user_profile'
		const data = { id: 42, name: 'Alice Smith', roles: ['admin', 'editor'] }

		await cache.set(key, data, 60000)
		const cached = await cache.get(key)

		expect(cached).toEqual(data)
	})

	it('safely handles keys with special characters like |, =, and whitespace', async () => {
		const complexKey = 'https://api.example.com/items?filter={"name":"foo"}|sort=asc'
		const data = { status: 'ok', count: 10 }

		await cache.set(complexKey, data, 60000)
		const cached = await cache.get(complexKey)

		expect(cached).toEqual(data)
	})

	it('guards against payloads exceeding the 4KB browser cookie limit', async () => {
		const key = 'oversized_entry'
		// Generate ~5KB string
		const hugeData = { data: 'x'.repeat(5000) }

		await (globalThis as any).allowExpectedWarnings(() => cache.set(key, hugeData, 60000))
		// Oversized data should not be written to cookie store to avoid silent truncation / HTTP 431 errors
		const cached = await cache.get(key)
		expect(cached).toBeNull()
	})

	it('removes entries by prefix via removeByPrefix()', async () => {
		await cache.set('api/users/1', { id: 1 }, 60000)
		await cache.set('api/users/2', { id: 2 }, 60000)
		await cache.set('api/posts/1', { title: 'Post 1' }, 60000)

		await cache.removeByPrefix('api/users')

		expect(await cache.get('api/users/1')).toBeNull()
		expect(await cache.get('api/users/2')).toBeNull()
		expect(await cache.get('api/posts/1')).toEqual({ title: 'Post 1' })
	})
})
