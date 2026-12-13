import { describe, it, expect, afterEach, vi } from 'vitest'
import { ACacheProvider } from '../../services/CacheProvider/ACacheProvider'
import { CMemoryCache } from '../../services/CacheProvider/CMemoryCache'
import { CLocalStorageCache } from '../../services/CacheProvider/CLocalStorageCache'
import { CIndexedDBCache } from '../../services/CacheProvider/CIndexedDBCache'
import { CCookieCache } from '../../services/CacheProvider/CCookieCache'
import { CApplicationCache } from '../../services/CacheProvider/CApplicationCache'
import { CServerSessionCache } from '../../services/CacheProvider/CServerSessionCache'
import { CBrowserSessionCache } from '../../services/CacheProvider/CBrowserSessionCache'
import { KatluxIndexedDB } from '../../services/CacheProvider/KatluxIndexedDB'

describe('CMemoryCache & ACacheProvider branch coverage', () => {
	afterEach(async () => {
		await CMemoryCache.getInstance().removeByPrefix('')
		CApplicationCache.clear()
		CServerSessionCache.storage.clear()
		localStorage.clear()
		sessionStorage.clear()
		vi.useRealTimers()
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it('ACacheProvider base constructor does not invoke cleanupExpired on subclasses', () => {
		class MinimalCache extends ACacheProvider {
			async getKeyList() { return [] }
			async get<T>(_key: string): Promise<T | null> { return null }
			async set() {}
			async remove() {}
			async removeByPrefix() {}
			async getRemainingTime() { return null }
			async cleanupExpired() {}
		}

		const cleanupSpy = vi.spyOn(MinimalCache.prototype, 'cleanupExpired')
		const instance = new MinimalCache()
		expect(instance).toBeInstanceOf(ACacheProvider)
		expect(cleanupSpy).not.toHaveBeenCalled()
	})

	it('runInitialCleanup guards against synchronous throws and async rejections', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		class RejectingCache extends ACacheProvider {
			constructor() {
				super()
				this.runInitialCleanup('RejectingCache')
			}
			async getKeyList() { return [] }
			async get<T>(_key: string): Promise<T | null> { return null }
			async set() {}
			async remove() {}
			async removeByPrefix() {}
			async getRemainingTime() { return null }
			async cleanupExpired() {
				throw new Error('async cleanup failure')
			}
		}

		class SyncThrowingCache extends ACacheProvider {
			constructor() {
				super()
				this.runInitialCleanup('SyncThrowingCache')
			}
			async getKeyList() { return [] }
			async get<T>(_key: string): Promise<T | null> { return null }
			async set() {}
			async remove() {}
			async removeByPrefix() {}
			async getRemainingTime() { return null }
			cleanupExpired(): Promise<void> {
				throw new Error('sync cleanup failure')
			}
		}

		expect(() => new RejectingCache()).not.toThrow()
		await Promise.resolve()
		expect(warnSpy).toHaveBeenCalledWith(
			'[Katlux Cache] RejectingCache initialization cleanup failed',
			expect.any(Error)
		)

		expect(() => new SyncThrowingCache()).not.toThrow()
		expect(warnSpy).toHaveBeenCalledWith(
			'[Katlux Cache] SyncThrowingCache initialization cleanup failed',
			expect.any(Error)
		)
	})

	it('CMemoryCache triggers initialization cleanup after hydrating on client and skips on server', async () => {
		vi.resetModules()
		const { CMemoryCache: FreshMemoryCache } = await import('../../services/CacheProvider/CMemoryCache')
		const cleanupSpy = vi.spyOn(FreshMemoryCache.prototype, 'cleanupExpired')

		const instance = FreshMemoryCache.getInstance()
		expect(cleanupSpy).toHaveBeenCalledTimes(1)
		expect(await instance.getKeyList()).toEqual([])

		// Server initialization skips client memory cleanup
		;(FreshMemoryCache as any).instance = null
		cleanupSpy.mockClear()
		vi.stubGlobal('window', undefined)
		FreshMemoryCache.getInstance()
		expect(cleanupSpy).not.toHaveBeenCalled()
	})

	it('CLocalStorageCache initializes fields before cleaning expired localStorage entries', async () => {
		;(CLocalStorageCache as any).instance = null
		localStorage.setItem('cache:expired-init', JSON.stringify({ data: 'old', timestamp: 1, lifetime: 10 }))
		localStorage.setItem('cache:fresh-init', JSON.stringify({ data: 'ok', timestamp: Date.now(), lifetime: 60000 }))

		const cleanupSpy = vi.spyOn(CLocalStorageCache.prototype, 'cleanupExpired')
		const cache = CLocalStorageCache.getInstance()
		expect(cleanupSpy).toHaveBeenCalledTimes(1)
		await cleanupSpy.mock.results[0].value

		expect(localStorage.getItem('cache:expired-init')).toBeNull()
		expect(await cache.get('fresh-init')).toBe('ok')
	})

	it('CIndexedDBCache initializes storeName before invoking cleanupExpired', async () => {
		let observedStoreName: string | undefined
		const getStoreSpy = vi.spyOn(KatluxIndexedDB, 'getStore').mockImplementation(async (storeName) => {
			observedStoreName = String(storeName)
			const makeReq = (result?: unknown) => {
				const req: any = { result }
				setTimeout(() => req.onsuccess?.(), 0)
				return req
			}
			return {
				getAllKeys: () => makeReq([]),
			} as any
		})

		const cleanupSpy = vi.spyOn(CIndexedDBCache.prototype, 'cleanupExpired')
		const cache = new CIndexedDBCache('custom-init-store')
		expect(cleanupSpy).toHaveBeenCalledTimes(1)
		await cleanupSpy.mock.results[0].value

		expect(cache.storeName).toBe('custom-init-store')
		expect(observedStoreName).toBe('custom-init-store')
		expect(getStoreSpy).toHaveBeenCalledWith('custom-init-store', 'readwrite')
	})

	it('CCookieCache configures options before invoking cleanupExpired and applies configured attributes', async () => {
		const writes: string[] = []
		const expiredVal = encodeURIComponent(JSON.stringify({ data: 'old', timestamp: 1, lifetime: 10 }))
		vi.stubGlobal('document', {
			get cookie() { return `cache:stale=${expiredVal}` },
			set cookie(v: string) { writes.push(v) }
		})
		vi.stubGlobal('location', { protocol: 'http:' })

		let observedPath: string | undefined
		let observedSameSite: string | undefined
		const origCleanup = CCookieCache.prototype.cleanupExpired
		const cleanupSpy = vi.spyOn(CCookieCache.prototype, 'cleanupExpired').mockImplementation(async function (this: CCookieCache) {
			observedPath = this.path
			observedSameSite = this.sameSite
			return origCleanup.call(this)
		})

		new CCookieCache({ sameSite: 'strict', path: '/app', secure: false })
		expect(cleanupSpy).toHaveBeenCalledTimes(1)
		await cleanupSpy.mock.results[0].value

		expect(observedPath).toBe('/app')
		expect(observedSameSite).toBe('strict')
		expect(writes).toHaveLength(1)
		expect(writes[0]).toContain('cache:stale=; Max-Age=0; Path=/app; SameSite=Strict')
	})

	it('CApplicationCache purges expired server entries on server initialization', async () => {
		;(CApplicationCache as any).instance = null
		CApplicationCache.getSnapshot().set('cache:srv-expired', { data: 'old', timestamp: 1, lifetime: 10 })
		CApplicationCache.getSnapshot().set('cache:srv-live', { data: 'ok', timestamp: Date.now(), lifetime: 60000 })

		vi.stubGlobal('window', undefined)
		const cleanupSpy = vi.spyOn(CApplicationCache.prototype, 'cleanupExpired')
		CApplicationCache.getInstance()
		expect(cleanupSpy).toHaveBeenCalledTimes(1)
		await cleanupSpy.mock.results[0].value

		expect(CApplicationCache.getSnapshot().has('cache:srv-expired')).toBe(false)
		expect(CApplicationCache.getSnapshot().has('cache:srv-live')).toBe(true)
	})

	it('CServerSessionCache initializes sessionIdCache before cleaning expired server sessions', async () => {
		CServerSessionCache.storage.set('expired-sess', new Map([
			['cache:old', { data: 'x', timestamp: 1, lifetime: 10 }]
		]))

		let hasSessionIdCache = false
		const origCleanup = CServerSessionCache.prototype.cleanupExpired
		const cleanupSpy = vi.spyOn(CServerSessionCache.prototype, 'cleanupExpired').mockImplementation(async function (this: CServerSessionCache) {
			hasSessionIdCache = (this as any).sessionIdCache !== null
			return origCleanup.call(this)
		})

		new CServerSessionCache()
		expect(cleanupSpy).toHaveBeenCalledTimes(1)
		await cleanupSpy.mock.results[0].value

		expect(hasSessionIdCache).toBe(true)
		expect(CServerSessionCache.storage.has('expired-sess')).toBe(false)
	})

	it('CBrowserSessionCache initializes PREFIX before cleaning expired sessionStorage entries', async () => {
		sessionStorage.setItem('bscache:expired', JSON.stringify({ data: 'old', timestamp: 1, lifetime: 10 }))
		sessionStorage.setItem('bscache:live', JSON.stringify({ data: 'ok', timestamp: Date.now(), lifetime: 60000 }))

		const cleanupSpy = vi.spyOn(CBrowserSessionCache.prototype, 'cleanupExpired')
		const cache = new CBrowserSessionCache()
		expect(cleanupSpy).toHaveBeenCalledTimes(1)
		await cleanupSpy.mock.results[0].value

		expect(sessionStorage.getItem('bscache:expired')).toBeNull()
		expect(await cache.get('live')).toBe('ok')
	})

	it('handles set, get, getKeyList, getRemainingTime, remove, removeByPrefix, and expiration', async () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))

		const cache = CMemoryCache.getInstance()
		await cache.set('pref:a', 1, 60000)
		await cache.set('pref:b', 2, 60000)
		await cache.set('other:c', 3, 60000)

		expect(await cache.get('pref:a')).toBe(1)
		expect(await cache.get('pref:b')).toBe(2)
		expect(await cache.getKeyList()).toEqual(['pref:a', 'pref:b', 'other:c'])

		const remaining = await cache.getRemainingTime('pref:a')
		expect(remaining).toBe(60000)
		expect(await cache.getRemainingTime('nonexistent')).toBeNull()

		await cache.removeByPrefix('pref:')
		expect(await cache.get('pref:a')).toBeNull()
		expect(await cache.get('pref:b')).toBeNull()
		expect(await cache.get('other:c')).toBe(3)
		expect(await cache.getKeyList()).toEqual(['other:c'])

		// Expiration evicts entry lazily on get and via cleanupExpired
		await cache.set('expiring:get', 'stale1', 1000)
		await cache.set('expiring:sweep', 'stale2', 1000)
		vi.advanceTimersByTime(1500)

		expect(await cache.get('expiring:get')).toBeNull()
		await cache.cleanupExpired()
		expect(await cache.getKeyList()).toEqual(['other:c'])

		await cache.remove('other:c')
		expect(await cache.get('other:c')).toBeNull()
		expect(await cache.getKeyList()).toEqual([])
	})
})

