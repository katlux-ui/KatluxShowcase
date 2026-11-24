import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { CMemoryCache } from '../../services/CacheProvider/CMemoryCache'

describe('CMemoryCache Client-Side Only & SSR Isolation Tests', () => {
	let cache: CMemoryCache

	beforeEach(() => {
		cache = CMemoryCache.getInstance()
		// Clean up any test entries
		const storage = (CMemoryCache as any).storage as Map<string, any>
		storage.clear()
	})

	describe('Client-side in-memory caching', () => {
		it('sets and retrieves items in client memory', async () => {
			await cache.set('user_profile', { id: 42, name: 'Alice' }, 60000)
			const res = await cache.get<{ id: number; name: string }>('user_profile')
			expect(res).toEqual({ id: 42, name: 'Alice' })
		})

		it('returns null and purges when entry expires', async () => {
			await cache.set('temp_token', 'xyz', 10)
			await new Promise(r => setTimeout(r, 25))
			const res = await cache.get<string>('temp_token')
			expect(res).toBeNull()
		})

		it('removes items and deletes by prefix', async () => {
			await cache.set('pref_color', 'blue', 60000)
			await cache.set('pref_theme', 'dark', 60000)
			await cache.set('other_key', 123, 60000)

			await cache.remove('other_key')
			expect(await cache.get('other_key')).toBeNull()

			await cache.removeByPrefix('pref_')
			expect(await cache.get('pref_color')).toBeNull()
			expect(await cache.get('pref_theme')).toBeNull()
		})

		it('lists active cache keys without prefix', async () => {
			await cache.set('item_a', 1, 60000)
			await cache.set('item_b', 2, 60000)

			const keys = await cache.getKeyList()
			expect(keys).toContain('item_a')
			expect(keys).toContain('item_b')
		})
	})

	describe('SSR Isolation & Zero Server Memory Accumulation', () => {
		it('does NOT store entries in server static Map during SSR, but writes to SSR payload for hydration', async () => {
			const ssrContext = {
				ssrContext: {
					event: { node: { req: { headers: {} } } },
					payload: { data: {} as Record<string, any> }
				}
			}

			await cache.set('ssr_shared_data', { count: 100 }, 60000, ssrContext)

			// 1. Static memory storage MUST be empty — no process-wide memory accumulation
			const storage = (CMemoryCache as any).storage as Map<string, any>
			expect(storage.has('cache:ssr_shared_data')).toBe(false)
			expect(storage.size).toBe(0)

			// 2. SSR payload MUST receive the entry for browser hydration
			expect(ssrContext.ssrContext.payload.data['cache:ssr_shared_data']).toBeDefined()
			expect(ssrContext.ssrContext.payload.data['cache:ssr_shared_data'].data).toEqual({ count: 100 })
		})

		it('server get() reads only from the isolated request payload and returns null for other requests', async () => {
			const reqA = {
				ssrContext: {
					event: { id: 'reqA' },
					payload: {
						data: {
							'cache:tenant_info': {
								data: { org: 'Corp A' },
								timestamp: Date.now(),
								lifetime: 60000
							}
						}
					}
				}
			}

			const reqB = {
				ssrContext: {
					event: { id: 'reqB' },
					payload: { data: {} }
				}
			}

			// Request A reads its payload data
			const dataA = await cache.get('tenant_info', reqA)
			expect(dataA).toEqual({ org: 'Corp A' })

			// Request B cannot see Request A's data (zero cross-tenant leak)
			const dataB = await cache.get('tenant_info', reqB)
			expect(dataB).toBeNull()

			// Server storage remains completely empty
			const storage = (CMemoryCache as any).storage as Map<string, any>
			expect(storage.size).toBe(0)
		})
	})
})
