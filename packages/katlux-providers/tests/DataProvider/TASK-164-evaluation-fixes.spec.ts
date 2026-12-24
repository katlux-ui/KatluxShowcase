import { describe, it, expect, vi, afterEach } from 'vitest'
import { CFlatServerDataProvider } from '#providers/DataProvider/CFlatServerDataProvider'
import { CAPIFlatClientDataProvider } from '#providers/DataProvider/CAPIFlatClientDataProvider'
import { CAPITreeClientDataProvider } from '#providers/DataProvider/CAPITreeClientDataProvider'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { resolveNormalizeOptions } from '#providers/DataProvider/dataProviderHelpers/paginationBatchHelpers'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { EDataFilterOperator } from '#providers/types'

describe('TASK-164: Evaluation fixes', () => {
	afterEach(() => {
		vi.useRealTimers()
		vi.restoreAllMocks()
	})

	describe('1. Range resolution page-1 shortcut on non-page-1', () => {
		it('fetches page 1 rows (1-10) instead of returning page 3 rows (21-30) when currentPage is 3', async () => {
			const makeRows = (page: number, pageSize: number) =>
				Array.from({ length: pageSize }, (_, i) => {
					const id = (page - 1) * pageSize + i + 1
					return { id, label: `Row ${id}` }
				})

			const handler = vi.fn(async (page: number, pageSize: number) => ({
				rows: makeRows(page, pageSize),
				rowCount: 100
			}))

			const provider = new CFlatServerDataProvider<{ id: number; label: string }>({
				pageSize: 10,
				initialLoad: false
			})
			await provider.setPageDataHandler(handler)
			await provider.setCurrentPage(3)

			expect(provider.pageData.map(r => r.id)).toEqual([21, 22, 23, 24, 25, 26, 27, 28, 29, 30])
			handler.mockClear()

			// Resolving rows 0..10 (page 1) while on page 3 must fetch page 1, NOT return page 3's rows 21..30
			const page1Rows = await provider.resolveRangeRows(0, 10)
			expect(page1Rows.map(r => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
			expect(handler).toHaveBeenCalledTimes(1)
			expect(handler).toHaveBeenCalledWith(1, 10, null, [], expect.objectContaining({ sideChannel: true }))

			// Resolving rows 20..30 (current page 3) can reuse already-loaded _allData without another fetch
			handler.mockClear()
			const page3Rows = await provider.resolveRangeRows(20, 30)
			expect(page3Rows.map(r => r.id)).toEqual([21, 22, 23, 24, 25, 26, 27, 28, 29, 30])
			expect(handler).not.toHaveBeenCalled()
		})
	})

	describe('8. Bounded _rangeCache', () => {
		it('evicts least-recently-used pages so _rangeCache never grows unbounded', async () => {
			const handler = vi.fn(async (page: number, pageSize: number) => ({
				rows: Array.from({ length: pageSize }, (_, i) => ({
					id: (page - 1) * pageSize + i + 1
				})),
				rowCount: 1000
			}))

			const provider = new CFlatServerDataProvider<{ id: number }>({
				pageSize: 10,
				initialLoad: false
			})
			await provider.setPageDataHandler(handler)

			// Resolve 75 distinct pages (exceeding DEFAULT_RANGE_CACHE_MAX_PAGES = 50)
			for (let page = 1; page <= 75; page++) {
				const start = (page - 1) * 10
				const rows = await provider.resolveRangeRows(start, start + 10)
				expect(rows[0].id).toBe(start + 1)
			}

			const cache = (provider as any)._rangeCache as Map<number, any[]>
			expect(cache.size).toBeLessThanOrEqual(50)
			expect(cache.has(75)).toBe(true)
			expect(cache.has(1)).toBe(false)
		})
	})

	describe('3. Filtered streaming rowCount flicker', () => {
		it('does not flicker rowCount to unfiltered server total during filtered flat streaming', async () => {
			const provider = new CAPIFlatClientDataProvider<{ id: number; category: string }>({
				pageSize: 10,
				batchSize: 5,
				initialLoad: false,
				filter: {
					active: true,
					field: { category: 'target' },
					operator: EDataFilterOperator.Equal
				}
			})

			const observedRowCounts: number[] = []
			provider.subscribe(() => {
				observedRowCounts.push(provider.rowCount)
			})

			const batches: Record<number, { rows: Array<{ id: number; category: string }>; rowCount: number }> = {
				1: {
					rows: [
						{ id: 1, category: 'target' },
						{ id: 2, category: 'other' },
						{ id: 3, category: 'other' },
						{ id: 4, category: 'other' },
						{ id: 5, category: 'other' }
					],
					rowCount: 20
				},
				2: {
					rows: [
						{ id: 6, category: 'target' },
						{ id: 7, category: 'other' },
						{ id: 8, category: 'other' },
						{ id: 9, category: 'other' },
						{ id: 10, category: 'other' }
					],
					rowCount: 20
				},
				3: {
					rows: [
						{ id: 11, category: 'other' },
						{ id: 12, category: 'other' },
						{ id: 13, category: 'other' },
						{ id: 14, category: 'other' },
						{ id: 15, category: 'other' }
					],
					rowCount: 20
				},
				4: {
					rows: [
						{ id: 16, category: 'target' },
						{ id: 17, category: 'other' },
						{ id: 18, category: 'other' },
						{ id: 19, category: 'other' },
						{ id: 20, category: 'other' }
					],
					rowCount: 20
				}
			}

			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, opts) => {
				const pageNumber = Number(opts?.query?.pageNumber ?? 1)
				const payload = batches[pageNumber] ?? { rows: [], rowCount: 20 }
				const cb = (provider.requestProvider as any).dataReceivedCallback
				if (cb) cb(payload, opts?._generation, url)
				return payload
			})

			provider.setAPIUrl('/api/filtered-stream')
			await provider.refresh()

			// Unfiltered server total (20) must NEVER appear in provider.rowCount while filter is active
			expect(observedRowCounts).not.toContain(20)
			expect(provider.rowCount).toBe(3)
			expect(provider.pageData.map(r => r.id)).toEqual([1, 6, 16])
		})

		it('does not flicker rowCount to unfiltered server total during filtered tree streaming', async () => {
			const provider = new CAPITreeClientDataProvider<{ id: number; parentId: number | null; tag: string }>({
				pageSize: 10,
				batchSize: 2,
				initialLoad: false,
				filter: {
					active: true,
					field: { tag: 'match' },
					operator: EDataFilterOperator.Equal
				}
			})

			const observedRowCounts: number[] = []
			provider.subscribe(() => {
				observedRowCounts.push(provider.rowCount)
			})

			const batches: Record<number, { rows: Array<{ id: number; parentId: number | null; tag: string }>; rowCount: number }> = {
				1: { rows: [{ id: 1, parentId: null, tag: 'match' }, { id: 2, parentId: null, tag: 'skip' }], rowCount: 20 },
				2: { rows: [{ id: 3, parentId: null, tag: 'match' }, { id: 4, parentId: null, tag: 'skip' }], rowCount: 20 },
				3: { rows: [], rowCount: 20 }
			}

			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, opts) => {
				const pageNumber = Number(opts?.query?.pageNumber ?? 1)
				const payload = batches[pageNumber] ?? { rows: [], rowCount: 20 }
				const cb = (provider.requestProvider as any).dataReceivedCallback
				if (cb) cb(payload, opts?._generation, url)
				return payload
			})

			provider.setAPIUrl('/api/tree-filtered-stream')
			await provider.refresh()

			expect(observedRowCounts).not.toContain(20)
			expect(provider.rowCount).toBe(2)
		})

		it('does not overwrite rowCount with unfiltered server total during filtered tree onDemand batch-1 fallback', async () => {
			vi.spyOn(console, 'warn').mockImplementation(() => {})
			const provider = new CAPITreeClientDataProvider<{ id: number; parentId: number | null; tag: string }>({
				pageSize: 10,
				batchSize: 2,
				batchLoad: 'onDemand',
				onDemandFilterPolicy: 'warnOnly',
				initialLoad: false,
				filter: {
					active: true,
					field: { tag: 'match' },
					operator: EDataFilterOperator.Equal
				}
			})

			const observedRowCounts: number[] = []
			provider.subscribe(() => {
				observedRowCounts.push(provider.rowCount)
			})

			const payload = {
				rows: [{ id: 1, parentId: null, tag: 'match' }, { id: 2, parentId: null, tag: 'skip' }],
				rowCount: 20
			}
			// Do not invoke dataReceivedCallback so _fetchBatchedTree takes the onDemand fallback path
			vi.spyOn(provider.requestProvider, 'registerRequest').mockResolvedValue(payload)

			provider.setAPIUrl('/api/tree-filtered-ondemand')
			await provider.refresh()

			expect(observedRowCounts).not.toContain(20)
			expect(provider.rowCount).toBe(1)
		})
	})

	describe('4. 16 ms stream refresh throttle (no starvation on fast chunks)', () => {
		it('fires loadPageData progressively when chunks arrive faster than 16 ms instead of starving until completion', () => {
			vi.useFakeTimers()

			const flat = new CAPIFlatClientDataProvider<{ id: number }>({
				pageSize: 10,
				batchSize: 2,
				initialLoad: false
			})
			const loadSpy = vi.spyOn(flat, 'loadPageData')
			const reqGen = (flat as any)._requestGeneration

			// Simulate fast chunks arriving every 5ms for 40ms (8 chunks)
			for (let t = 0; t < 8; t++) {
				;(flat as any)._filterDirty = true
				;(flat as any)._scheduleStreamRefresh(reqGen)
				vi.advanceTimersByTime(5)
			}

			// Under a debounce, loadSpy would have been called 0 times (reset every 5ms).
			// Under a 16ms throttle, it must have fired at least twice during the 40ms window.
			expect(loadSpy.mock.calls.length).toBeGreaterThanOrEqual(2)

			const tree = new CAPITreeClientDataProvider<{ id: number; parentId: number | null }>({
				pageSize: 10,
				batchSize: 2,
				initialLoad: false
			})
			const treeLoadSpy = vi.spyOn(tree, 'loadPageData')
			const treeGen = (tree as any)._requestGeneration

			for (let t = 0; t < 8; t++) {
				;(tree as any)._filterDirty = true
				;(tree as any)._scheduleStreamRefresh(treeGen)
				vi.advanceTimersByTime(5)
			}

			expect(treeLoadSpy.mock.calls.length).toBeGreaterThanOrEqual(2)
		})
	})

	describe('5. Unified sort vs. filter locale precedence', () => {
		it('resolves locale with identical precedence (instance -> options -> encryption) for filter and sort', () => {
			// When both provider locale and encryption.locale are set, provider locale wins for both filter and sort
			const normOpts = resolveNormalizeOptions(
				undefined,
				{ enabled: true, locale: 'en-US' } as any,
				'tr-TR',
				'de-DE'
			)
			expect(normOpts?.locale).toBe('tr-TR')

			// Falls back to optionsLocale when instanceLocale is undefined
			const normOpts2 = resolveNormalizeOptions(
				undefined,
				{ enabled: true, locale: 'en-US' } as any,
				undefined,
				'de-DE'
			)
			expect(normOpts2?.locale).toBe('de-DE')

			// Falls back to encryption.locale when both instance and options locales are undefined
			const normOpts3 = resolveNormalizeOptions(
				undefined,
				{ enabled: true, locale: 'fr-FR' } as any,
				undefined,
				undefined
			)
			expect(normOpts3?.locale).toBe('fr-FR')

			// End-to-end check on CFlatClientDataProvider: instance locale 'tr-TR' wins over encryption.locale 'en-US'
			const provider = new CFlatClientDataProvider<{ id: number; name: string }>({
				locale: 'tr-TR',
				encryption: { enabled: false, locale: 'en-US' } as any,
				pageSize: 10
			})
			expect((provider as any)._getNormalizeOptions()?.locale).toBe('tr-TR')
		})
	})

	describe('6. Deduplication key includes skipDecryption', () => {
		it('produces distinct keys for skipDecryption: true vs false/undefined', () => {
			const rp = new RequestProvider()
			const enc = { enabled: true, key: 'test-secret', keyId: 'k1' }

			const keyDefault = rp.getUniqueKey('/api/items', { encryption: enc })
			const keyFalse = rp.getUniqueKey('/api/items', { encryption: enc, skipDecryption: false })
			const keyTrue = rp.getUniqueKey('/api/items', { encryption: enc, skipDecryption: true })

			expect(keyDefault).toBe(keyFalse)
			expect(keyTrue).not.toBe(keyDefault)

			// Also verify explicit options.key branch
			const explicitDefault = rp.getUniqueKey('/api/items', { key: 'custom-k', encryption: enc })
			const explicitSkip = rp.getUniqueKey('/api/items', { key: 'custom-k', encryption: enc, skipDecryption: true })
			expect(explicitSkip).not.toBe(explicitDefault)

			// When encryption.lazy is true, omitting skipDecryption resolves to true and must differ from explicit false
			const lazyEnc = { enabled: true, key: 'test-secret', keyId: 'k1', lazy: true }
			const lazyOmitted = rp.getUniqueKey('/api/items', { encryption: lazyEnc })
			const lazyExplicitTrue = rp.getUniqueKey('/api/items', { encryption: lazyEnc, skipDecryption: true })
			const lazyExplicitFalse = rp.getUniqueKey('/api/items', { encryption: lazyEnc, skipDecryption: false })

			expect(lazyOmitted).toBe(lazyExplicitTrue)
			expect(lazyOmitted).not.toBe(lazyExplicitFalse)
		})
	})

	describe('7. Pre-encrypted row indexing decryptOnSSR guard (dual-case SSR)', () => {
		it('does NOT decrypt or index pre-encrypted rows on SSR when decryptOnSSR is unset/false', async () => {
			const cipher = new CWebCryptoEncryptionProvider('ssr-secret-key-1', { keyId: 'ssr-k1' })
			const encRows = await cipher.encrypt(
				[{ id: 1, secret: 'classified-alpha' }],
				{ fields: ['secret'] }
			)

			const originalWindow = (globalThis as any).window
			try {
				delete (globalThis as any).window

				const provider = new CFlatClientDataProvider<{ id: number; secret: any }>({
					pageSize: 10,
					encryption: {
						enabled: true,
						key: 'ssr-secret-key-1',
						keyId: 'ssr-k1',
						hmacKey: 'ssr-hmac-key-1',
						fields: ['secret'],
						blindIndexFields: ['secret'],
						searchIndex: true,
						preEncrypted: true
						// decryptOnSSR omitted (defaults to false)
					}
				})

				const indexSpy = vi.spyOn(provider.searchIndex!, 'indexRow')
				await provider.indexPreEncryptedRows(encRows)

				expect(indexSpy).not.toHaveBeenCalled()
			} finally {
				;(globalThis as any).window = originalWindow
			}
		})

		it('DOES decrypt and index pre-encrypted rows on SSR when decryptOnSSR is true', async () => {
			const cipher = new CWebCryptoEncryptionProvider('ssr-secret-key-2', { keyId: 'ssr-k2' })
			const encRows = await cipher.encrypt(
				[{ id: 1, secret: 'classified-beta' }],
				{ fields: ['secret'] }
			)

			const originalWindow = (globalThis as any).window
			try {
				delete (globalThis as any).window

				const provider = new CFlatClientDataProvider<{ id: number; secret: any }>({
					pageSize: 10,
					encryption: {
						enabled: true,
						key: 'ssr-secret-key-2',
						keyId: 'ssr-k2',
						hmacKey: 'ssr-hmac-key-2',
						fields: ['secret'],
						blindIndexFields: ['secret'],
						searchIndex: true,
						preEncrypted: true,
						decryptOnSSR: true
					}
				})

				const indexSpy = vi.spyOn(provider.searchIndex!, 'indexRow')
				await provider.indexPreEncryptedRows(encRows)

				expect(indexSpy).toHaveBeenCalledTimes(1)
				expect(indexSpy.mock.calls[0][1]).toEqual({ secret: 'classified-beta' })
			} finally {
				;(globalThis as any).window = originalWindow
			}
		})
	})
})
