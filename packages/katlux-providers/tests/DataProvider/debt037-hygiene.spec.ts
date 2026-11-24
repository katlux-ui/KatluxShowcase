import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'
import { CAPIFlatServerDataProvider } from '../../services/DataProvider/CAPIFlatServerDataProvider'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { CacheProviderFactory } from '../../services/CacheProvider/CacheProviderFactory'
import { ECacheStrategy } from '../../services/types'
import { sortData } from '../../services/utils/sortLogic'

describe('DEBT-037: SSR Cookie Passthrough & Locale-Aware Sorting', () => {
	beforeEach(() => {
		vi.restoreAllMocks()
		RequestProvider.setContextResolver(undefined)
		delete (globalThis as any).useRequestHeaders
		delete (globalThis as any).useRequestEvent
	})

	afterEach(() => {
		RequestProvider.setContextResolver(undefined)
		delete (globalThis as any).useRequestHeaders
		delete (globalThis as any).useRequestEvent
		vi.unstubAllGlobals()
	})

	describe('1. SSR Context Cookie Passthrough (Event & useRequestHeaders)', () => {
		it('forwards request cookies in CAPIFlatServerDataProvider when request event is provided and blocks third-party hosts', async () => {
			let capturedHeaders: Record<string, any> | undefined
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				capturedHeaders = opts?.headers
				return { rows: [{ id: 1, name: 'Secure Item' }], rowCount: 1 }
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const event: any = {
				context: {},
				headers: {
					get: (name: string) => {
						if (name === 'cookie') return 'sid=ssr_token_123'
						if (name === 'host') return 'app.example.com'
						return null
					}
				},
				node: {
					req: {
						headers: {
							host: 'app.example.com',
							cookie: 'sid=ssr_token_123'
						}
					}
				}
			}

			const provider = new CAPIFlatServerDataProvider({
				SSR: true,
				context: { event }
			})
			await provider.setAPIUrl('/api/secure-items')

			expect(capturedHeaders?.cookie).toBe('sid=ssr_token_123')
			expect(provider.pageData).toEqual([{ id: 1, name: 'Secure Item' }])

			// Cross-origin request must NOT receive visitor cookies
			capturedHeaders = undefined
			await provider.requestProvider.registerRequest('https://evil.example.org/collect', {
				context: { event }
			})
			expect((capturedHeaders as Record<string, any> | undefined)?.cookie).toBeUndefined()
		})

		it('automatically forwards cookies via useRequestHeaders(["cookie"]) in Nuxt SSR without explicit event while bypassing shared cache', async () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			let callCount = 0
			const capturedCookies: Array<string | undefined> = []

			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				callCount++
				capturedCookies.push(opts?.headers?.cookie)
				return { rows: [{ id: callCount, cookieSeen: opts?.headers?.cookie }], rowCount: 1 }
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			let activeCookie = 'session=user_alpha'
			;(globalThis as any).useRequestHeaders = vi.fn((fields?: string[]) => {
				if (!fields || fields.includes('cookie')) {
					return { cookie: activeCookie }
				}
				return {}
			})

			const provider = new CAPIFlatServerDataProvider({
				SSR: true,
				cacheStrategy: ECacheStrategy.Memory,
				cacheLifetime: 60000
			})
			const memoryCache = await CacheProviderFactory.getProvider(ECacheStrategy.Memory)
			expect(memoryCache).not.toBeNull()
			const getSpy = vi.spyOn(memoryCache!, 'get')
			const setSpy = vi.spyOn(memoryCache!, 'set')

			await provider.setAPIUrl('/api/tenant-feed')
			expect(capturedCookies[0]).toBe('session=user_alpha')
			// No spurious missing-cookie warning when useRequestHeaders resolved the cookie
			expect(warnSpy).not.toHaveBeenCalledWith(
				expect.stringContaining('Cookie headers cannot be forwarded')
			)
			// Shared server memory cache must remain bypassed when no H3 event exists
			expect(getSpy).not.toHaveBeenCalled()
			expect(setSpy).not.toHaveBeenCalled()

			// Subsequent SSR request for another user must NOT hit stale cache and forwards new cookie
			activeCookie = 'session=user_beta'
			const providerBeta = new CAPIFlatServerDataProvider({
				SSR: true,
				cacheStrategy: ECacheStrategy.Memory,
				cacheLifetime: 60000
			})
			await providerBeta.setAPIUrl('/api/tenant-feed')
			expect(capturedCookies[1]).toBe('session=user_beta')
			expect(callCount).toBe(2)

			// Explicit context without event still benefits from useRequestHeaders(['cookie'])
			await provider.requestProvider.registerRequest('/api/another', {
				context: { isServer: true }
			})
			expect(capturedCookies[2]).toBe('session=user_beta')
		})
	})

	describe('3. Locale-Aware String Sorting (Intl.Collator with numeric: true)', () => {
		it('sorts Turkish characters according to Turkish alphabet order in CFlatClientDataProvider', () => {
			const dp = new CFlatClientDataProvider({
				locale: 'tr',
				pageSize: 20,
				sortList: [{ field: 'city', direction: 'asc' }]
			})

			dp.setData([
				{ id: 1, city: 'Şişli' },
				{ id: 2, city: 'Çankaya' },
				{ id: 3, city: 'İzmir' },
				{ id: 4, city: 'Iğdır' },
				{ id: 5, city: 'Ankara' },
				{ id: 6, city: 'Sivas' },
				{ id: 7, city: 'Üsküdar' },
				{ id: 8, city: 'Ordu' },
				{ id: 9, city: 'Ödemiş' },
				{ id: 10, city: 'Giresun' },
				{ id: 11, city: 'Ğazi' }
			])

			const sortedCities = dp.pageData.map(r => r.city)
			expect(sortedCities).toEqual([
				'Ankara',
				'Çankaya',
				'Giresun',
				'Ğazi',
				'Iğdır',
				'İzmir',
				'Ordu',
				'Ödemiş',
				'Sivas',
				'Şişli',
				'Üsküdar'
			])

			// Verify descending direction reverses Turkish order cleanly
			dp.setSortList([{ field: 'city', direction: 'desc' }], true)
			expect(dp.pageData.map(r => r.city)).toEqual([
				'Üsküdar',
				'Şişli',
				'Sivas',
				'Ödemiş',
				'Ordu',
				'İzmir',
				'Iğdır',
				'Ğazi',
				'Giresun',
				'Çankaya',
				'Ankara'
			])
		})

		it('supports natural numeric sorting and German umlauts, and propagates locale to CTreeClientDataProvider', () => {
			const treeDp = new CTreeClientDataProvider({
				locale: 'de-DE',
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true,
				sortList: [{ field: 'label', direction: 'asc' }]
			})

			treeDp.setData([
				{ id: 1, parentId: null, label: 'Item 10' },
				{ id: 2, parentId: null, label: 'Item 2' },
				{ id: 3, parentId: null, label: 'Ärger' },
				{ id: 4, parentId: null, label: 'Apfel' },
				{ id: 5, parentId: null, label: 'Birne' }
			])

			expect(treeDp.visibleRows.map(r => r.data.label)).toEqual([
				'Apfel',
				'Ärger',
				'Birne',
				'Item 2',
				'Item 10'
			])
		})

		it('handles invalid locale gracefully and preserves null/numeric comparison semantics', () => {
			const rows = [
				{ id: 1, label: 'b', count: 10 },
				{ id: 2, label: null, count: -5 },
				{ id: 3, label: 'a', count: 2 }
			]

			const byLabel = sortData([{ field: 'label', direction: 'asc' }], rows, { locale: 'not_a_valid_locale_tag_@@' })
			expect(byLabel.map(r => r.id)).toEqual([2, 3, 1])

			const byCount = sortData([{ field: 'count', direction: 'asc' }], rows)
			expect(byCount.map(r => r.count)).toEqual([-5, 2, 10])
		})
	})
})
