import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { EDataFilterOperator, type IDataResult } from '../../services/types'

describe('BUG-071: Client Providers Sparse Buffer, decryptedCache Guard, Request Generation & Batch Optimization', () => {
	const SECRET_KEY = 'bug071-test-encryption-key-32byte!'

	beforeEach(() => {
		vi.restoreAllMocks()
	})

	afterEach(() => {
		vi.useRealTimers()
		vi.unstubAllGlobals()
	})

	describe('1. Sparse-safe optimistic mutations (CAPIFlatClientDataProvider)', () => {
		const createOnDemandProvider = (total = 50, batchSize = 10) => {
			const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
				apiUrl: '/api/sparse',
				batchSize,
				pageSize: batchSize,
				batchLoad: 'onDemand',
				refreshOnMutation: false
			})

			const makeBatch = (pageNumber: number) => {
				const start = (pageNumber - 1) * batchSize
				const count = Math.max(0, Math.min(batchSize, total - start))
				return Array.from({ length: count }, (_, idx) => ({
					id: start + idx + 1,
					title: `Row ${start + idx + 1}`
				}))
			}

			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
				const method = options?.method || 'GET'
				if (method === 'DELETE') {
					return { success: true }
				}
				if (method === 'PUT') {
					return { item: options?.body }
				}
				if (method === 'POST') {
					return { item: options?.body }
				}
				const pageNumber = Number(options?.query?.pageNumber) || 1
				const res: IDataResult = {
					rowCount: total,
					rows: makeBatch(pageNumber)
				}
				;(provider.requestProvider as any).invokeDataReceivedCallback(res, options?._generation, url)
				return res
			})

			return provider
		}

		it('preserves sparse virtual batch slots and decrements rowCount cleanly on delete() in onDemand mode', async () => {
			const provider = createOnDemandProvider(50, 10)
			await provider.refreshData()

			// Jump to page 5 so Batches 1 (0..9) and 5 (40..49) are loaded while 10..39 remain holes
			await provider.setCurrentPage(5)
			expect(provider.allData.length).toBe(50)
			expect(provider.allData[10]).toBeUndefined()
			expect(provider.allData[40]).toEqual({ id: 41, title: 'Row 41' })

			// Return to Page 1 and delete row id=2
			await provider.setCurrentPage(1)
			await provider.delete([{ id: 2, title: 'Row 2' }])

			// Batch 5 MUST remain at virtual indices 40..49 (unshifted)
			expect(provider.allData[1]).toBeUndefined()
			expect(provider.allData[40]).toEqual({ id: 41, title: 'Row 41' })
			expect(provider.allData[49]).toEqual({ id: 50, title: 'Row 50' })

			// Expected row count and pageData must exclude deleted items & undefined holes
			expect(provider.rowCount).toBe(49)
			expect(provider.pageData.length).toBe(9)
			expect(provider.pageData.some(r => r === undefined)).toBe(false)
			expect(provider.pageData.map(r => r.id)).toEqual([1, 3, 4, 5, 6, 7, 8, 9, 10])

			// Navigating back to Page 5 still serves Batch 5 intact
			await provider.setCurrentPage(5)
			expect(provider.pageData.length).toBe(10)
			expect(provider.pageData.map(r => r.id)).toEqual([41, 42, 43, 44, 45, 46, 47, 48, 49, 50])
		})

		it('updates records in sparse buffers safely without crashing on undefined holes', async () => {
			const provider = createOnDemandProvider(50, 10)
			await provider.refreshData()
			await provider.setCurrentPage(5)

			await provider.update({ id: 45, title: 'Edited Row 45' })

			expect((provider.allData[44] as any).title).toBe('Edited Row 45')
			expect(provider.pageData.find(r => r.id === 45)?.title).toBe('Edited Row 45')
			expect(provider.allData[10]).toBeUndefined()
		})

		it('appends new items via create() after virtual range without overwriting unloaded batch slots or clobbering rowCount', async () => {
			const provider = createOnDemandProvider(50, 10)
			await provider.refreshData()
			expect(provider.allData.length).toBe(10)
			expect(provider.rowCount).toBe(50)

			await provider.create({ id: 51, title: 'New Tail Item' })

			expect(provider.rowCount).toBe(51)
			expect(provider.allData[50]).toEqual({ id: 51, title: 'New Tail Item' })
			expect(provider.allData[10]).toBeUndefined()

			// Loading intermediate batch 2 must place items at 10..19 without overwriting created item at slot 50
			await provider.loadBatch(2)
			expect(provider.allData[10]).toEqual({ id: 11, title: 'Row 11' })
			expect(provider.allData[50]).toEqual({ id: 51, title: 'New Tail Item' })
			expect(provider.rowCount).toBe(51)

			// Navigating to page 6 yields the newly created item without undefined holes
			await provider.setCurrentPage(6)
			expect(provider.pageData).toEqual([{ id: 51, title: 'New Tail Item' }])
		})

		it('compacts dense buffers on delete() and appends linearly on create() when batchLoad is initially (dual case)', async () => {
			const provider = new CAPIFlatClientDataProvider<{ id: number; title: string }>({
				apiUrl: '/api/dense',
				batchLoad: 'initially',
				pageSize: 10,
				refreshOnMutation: false
			})

			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (_url, options) => {
				if (options?.method === 'POST') return { item: options.body }
				if (options?.method === 'DELETE') return { success: true }
				return { rows: [], rowCount: 0 }
			})

			provider.setData([
				{ id: 1, title: 'A' },
				{ id: 2, title: 'B' },
				{ id: 3, title: 'C' },
				{ id: 4, title: 'D' }
			])

			await provider.delete([{ id: 2, title: 'B' }])
			expect(provider.allData.map(r => r.id)).toEqual([1, 3, 4])
			expect(provider.rowCount).toBe(3)

			await provider.create({ id: 5, title: 'E' })
			expect(provider.allData.map(r => r.id)).toEqual([1, 3, 4, 5])
			expect(provider.rowCount).toBe(4)
		})
	})

	describe('2. Encrypted decryptedCache guard & invalidation completeness', () => {
		const cryptoProvider = new CWebCryptoEncryptionProvider(SECRET_KEY)

		it('lazily decrypts uncached encrypted rows before filter evaluation so unvisited pages match filters', async () => {
			const plain = Array.from({ length: 10 }, (_, idx) => ({
				id: idx + 1,
				secret: idx === 8 ? 'golden-needle' : `plain-${idx + 1}`,
				group: idx % 2 === 0 ? 'even' : 'odd'
			}))
			const preEncrypted = await cryptoProvider.encrypt(plain, { fields: ['secret'] })

			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 2,
				encryption: {
					enabled: true,
					preEncrypted: true,
					key: SECRET_KEY,
					fields: ['secret'],
					decryptedCache: true
				}
			})

			await provider.setData(preEncrypted)
			// Simulate cold cache where only visited Page 1 is cached while Page 5 (id=9) is uncached
			provider.clearDecryptedCache()
			await provider.loadPageData()
			expect(provider.getDecryptedRow(provider.allData[8])).toBeUndefined()

			await provider.setFilter({
				active: true,
				field: { secret: 'golden-needle' },
				operator: EDataFilterOperator.Equal
			}, true)

			expect(provider.filteredData.length).toBe(1)
			expect(provider.pageData.length).toBe(1)
			expect((provider.pageData[0] as any).id).toBe(9)
			expect((provider.pageData[0] as any).secret).toBe('golden-needle')
		})

		it('omits uncached encrypted rows instead of passing ciphertext to evaluateFilter (NotEqual/Nor guard)', async () => {
			const plain = [
				{ id: 1, secret: 'alpha', category: 'public' },
				{ id: 2, secret: 'beta', category: 'private' }
			]
			const preEncrypted = await cryptoProvider.encrypt(plain, { fields: ['secret'] })

			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					preEncrypted: true,
					key: SECRET_KEY,
					fields: ['secret'],
					decryptedCache: true
				}
			})

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			// Block decryption (simulating SSR decryptOnSSR: false or missing key)
			vi.spyOn(provider as any, 'decryptRows').mockImplementation(async (...args: unknown[]) => ({
				rows: args[0] as any[],
				decrypted: false
			}))

			await provider.setData(preEncrypted)
			provider.clearDecryptedCache()

			// Negative check: NotEqual against uncached ciphertext must NOT match ciphertext envelopes
			await provider.setFilter({
				active: true,
				field: { secret: 'something-else' },
				operator: EDataFilterOperator.NotEqual
			}, true)

			expect(provider.filteredData).toEqual([])
			expect(provider.pageData).toEqual([])
			expect(warnSpy).toHaveBeenCalledWith(
				expect.stringContaining('decrypted cache entry is unavailable')
			)

			// Nor filter must also omit uncached encrypted rows
			await provider.setFilter({
				active: true,
				operator: EDataFilterOperator.Nor,
				field: [{ active: true, field: { secret: 'alpha' }, operator: EDataFilterOperator.Equal }]
			}, true)
			expect(provider.filteredData).toEqual([])

			// Positive companion: filtering strictly on an unencrypted plaintext field still works cleanly
			await provider.setFilter({
				active: true,
				field: { category: 'public' },
				operator: EDataFilterOperator.Equal
			}, true)
			expect(provider.filteredData.length).toBe(1)
			expect((provider.filteredData[0] as any).id).toBe(1)
		})

		it('omits uncached encrypted nodes cleanly in CTreeClientDataProvider without evaluating ciphertext', async () => {
			const plain = [
				{ id: 1, parentId: null, secret: 'root-secret' },
				{ id: 2, parentId: 1, secret: 'child-secret' }
			]
			const preEncrypted = await cryptoProvider.encrypt(plain, { fields: ['secret'] })

			const treeProvider = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 10,
				encryption: {
					enabled: true,
					preEncrypted: true,
					key: SECRET_KEY,
					fields: ['secret'],
					decryptedCache: true
				}
			})

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			vi.spyOn(treeProvider as any, 'decryptRows').mockImplementation(async (...args: unknown[]) => ({
				rows: args[0] as any[],
				decrypted: false
			}))

			await treeProvider.setData(preEncrypted)
			treeProvider.clearDecryptedCache()

			await treeProvider.setFilter({
				active: true,
				field: { secret: 'non-existent' },
				operator: EDataFilterOperator.NotEqual
			}, true)

			expect(treeProvider.filteredData).toEqual([])
			expect(warnSpy).toHaveBeenCalled()
		})

		it('invalidates _decryptedCache consistently on update, delete, refresh, setData, setEncryption, and setAPIUrl', async () => {
			const rowsPageA = [
				{ id: 1, name: 'OldAlpha' },
				{ id: 2, name: 'KeepBeta' }
			]

			const apiProvider = new CAPIFlatClientDataProvider<{ id: number; name: string }>({
				apiUrl: '/api/enc-a',
				idKey: 'id',
				pageSize: 10,
				refreshOnMutation: false,
				encryption: {
					enabled: true,
					key: SECRET_KEY,
					fields: ['name'],
					decryptedCache: true
				}
			})

			let serverRows = [...rowsPageA]
			vi.spyOn(apiProvider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
				const method = options?.method || 'GET'
				if (method === 'PUT') return { item: options?.body }
				if (method === 'DELETE') return { success: true }
				const payload = url === '/api/enc-b'
					? { rowCount: 1, rows: [{ id: 10, name: 'EndpointB' }] }
					: { rowCount: serverRows.length, rows: serverRows }
				;(apiProvider.requestProvider as any).invokeDataReceivedCallback(payload, options?._generation, url)
				return payload
			})

			await apiProvider.refreshData()
			const row1Before = apiProvider.allData[0]
			expect((apiProvider.getDecryptedRow(row1Before) as any)?.name).toBe('OldAlpha')

			// 1. update() invalidates old cache ref and reflects new value immediately in filters
			await apiProvider.update({ id: 1, name: 'NewAlpha' })
			expect((apiProvider as any)._decryptedRefCache.has(row1Before)).toBe(false)
			expect((apiProvider.getDecryptedRow(row1Before) as any)?.name).toBe('NewAlpha')
			await apiProvider.setFilter({
				active: true,
				field: { name: 'OldAlpha' },
				operator: EDataFilterOperator.Equal
			}, true)
			expect(apiProvider.filteredData.length).toBe(0)

			await apiProvider.setFilter({
				active: true,
				field: { name: 'NewAlpha' },
				operator: EDataFilterOperator.Equal
			}, true)
			expect(apiProvider.filteredData.length).toBe(1)

			// 2. delete() removes row from decryptedCache
			const row2Ref = apiProvider.allData[1]
			await apiProvider.delete([{ id: 2, name: 'KeepBeta' }])
			expect(apiProvider.getDecryptedRow(row2Ref)).toBeUndefined()

			// 3. refresh() clears stale cache and re-decrypts updated server state
			serverRows = [{ id: 1, name: 'RefreshedOnServer' }]
			await apiProvider.setFilter(null, true)
			await apiProvider.refresh(true)
			expect((apiProvider.pageData[0] as any).name).toBe('RefreshedOnServer')

			// 4. setAPIUrl() clears cache from previous endpoint
			const prevUrlRow = apiProvider.allData[0]
			await apiProvider.setAPIUrl('/api/enc-b')
			expect(apiProvider.getDecryptedRow(prevUrlRow)).toBeUndefined()
			expect((apiProvider.pageData[0] as any).name).toBe('EndpointB')

			// 5. setData() clears prior dataset cache
			const oldEncRow = apiProvider.allData[0]
			await apiProvider.setData([{ id: 99, name: 'Replaced' }])
			expect(apiProvider.getDecryptedRow(oldEncRow)).toBeUndefined()

			// 6. setEncryption() invalidates cache from prior key/config
			const beforeKeyChange = apiProvider.allData[0]
			apiProvider.setEncryption({
				enabled: true,
				key: 'another-rotation-key-32bytes!!1234',
				fields: ['name'],
				decryptedCache: true
			})
			expect(apiProvider.getDecryptedRow(beforeKeyChange)).toBeUndefined()
		})
	})

	describe('3. Request Generation & URL Race Condition Guard', () => {
		it('drops delayed response from slow url-A after setAPIUrl("url-B") and passes AbortSignal', async () => {
			const provider = new CAPIFlatClientDataProvider<{ id: number; label: string }>({
				pageSize: 10
			})

			let resolveUrlA!: (res: any) => void
			const abortedSignals: boolean[] = []

			const fetchMock = vi.fn().mockImplementation((url: string, opts?: any) => {
				if (opts?.signal) {
					opts.signal.addEventListener('abort', () => abortedSignals.push(true), { once: true })
				}
				if (url === '/api/slow-a') {
					return new Promise(resolve => {
						resolveUrlA = resolve
					})
				}
				return Promise.resolve({
					rowCount: 1,
					rows: [{ id: 2, label: 'From B' }]
				})
			})
			;(globalThis as any).$fetch = fetchMock

			const pA = provider.setAPIUrl('/api/slow-a')
			await provider.setAPIUrl('/api/fast-b')

			expect(abortedSignals.length).toBe(1)
			expect(provider.allData).toEqual([{ id: 2, label: 'From B' }])

			// Delayed url-A response ignores abort signal and resolves AFTER url-B finished
			resolveUrlA({
				rowCount: 2,
				rows: [
					{ id: 100, label: 'Stale A1' },
					{ id: 101, label: 'Stale A2' }
				]
			})
			await pA

			// url-B data and URL state MUST remain intact
			expect(provider.apiUrl).toBe('/api/fast-b')
			expect(provider.rowCount).toBe(1)
			expect(provider.allData).toEqual([{ id: 2, label: 'From B' }])
			expect(provider.pageData).toEqual([{ id: 2, label: 'From B' }])
			expect(provider.loading).toBe(false)
			expect(provider.error).toBeNull()
		})

		it('drops late batch stream response from previous URL during batched setAPIUrl() race', async () => {
			const provider = new CAPIFlatClientDataProvider<{ id: number; label: string }>({
				apiUrl: '/api/batch-a',
				batchSize: 2,
				pageSize: 5
			})

			let resolveBatch2A!: (res: any) => void

			const fetchMock = vi.fn().mockImplementation((url: string, opts?: any) => {
				const page = Number(opts?.query?.pageNumber ?? 1)
				if (url === '/api/batch-a') {
					if (page === 1) {
						return Promise.resolve({
							rowCount: 4,
							rows: [{ id: 1, label: 'A1' }, { id: 2, label: 'A2' }]
						})
					}
					return new Promise(resolve => {
						resolveBatch2A = resolve
					})
				}
				return Promise.resolve({
					rowCount: 1,
					rows: [{ id: 99, label: 'B1' }]
				})
			})
			;(globalThis as any).$fetch = fetchMock

			const pRefreshA = provider.refreshData()
			// Wait a tick for Batch 1 of A to resolve and start in-flight Batch 2 of A
			await Promise.resolve()
			await Promise.resolve()

			await provider.setAPIUrl('/api/batch-b')
			expect(provider.allData).toEqual([{ id: 99, label: 'B1' }])

			// Now Batch 2 of A arrives late
			resolveBatch2A?.({
				rowCount: 4,
				rows: [{ id: 3, label: 'A3' }, { id: 4, label: 'A4' }]
			})
			await pRefreshA

			expect(provider.apiUrl).toBe('/api/batch-b')
			expect(provider.allData).toEqual([{ id: 99, label: 'B1' }])
			expect(provider.rowCount).toBe(1)
			expect(provider.isBatchLoading).toBe(false)
		})

		it('discards out-of-order refreshData() responses from earlier request generations (and succeeds normally on latest)', async () => {
			const provider = new CAPIFlatClientDataProvider<{ id: number; label: string }>({
				apiUrl: '/api/race-refresh',
				pageSize: 10
			})

			let resolveFirst!: (res: any) => void
			let callCount = 0

			const fetchMock = vi.fn().mockImplementation(() => {
				callCount++
				if (callCount === 1) {
					return new Promise(resolve => {
						resolveFirst = resolve
					})
				}
				return Promise.resolve({
					rowCount: 1,
					rows: [{ id: 2, label: 'Second (Latest)' }]
				})
			})
			;(globalThis as any).$fetch = fetchMock

			const p1 = provider.refreshData()
			await provider.refreshData()

			expect(provider.allData).toEqual([{ id: 2, label: 'Second (Latest)' }])

			resolveFirst({
				rowCount: 1,
				rows: [{ id: 1, label: 'First (Stale)' }]
			})
			await p1

			expect(provider.allData).toEqual([{ id: 2, label: 'Second (Latest)' }])
			expect(provider.pageData).toEqual([{ id: 2, label: 'Second (Latest)' }])
		})
	})

	describe('4. Batch Ingestion Optimization & Stream Refresh Coalescing', () => {
		it('ingests 105 streaming batches quickly, deduplicates incrementally, and coalesces intermediate filter/sort work', async () => {
			const batchSize = 20
			const totalBatches = 105
			const totalRows = batchSize * totalBatches // 2,100 rows

			const provider = new CAPIFlatClientDataProvider<{ id: number; group: string; score: number }>({
				apiUrl: '/api/stream-opt',
				batchSize,
				pageSize: 10
			})

			await provider.setFilter({
				active: true,
				field: { group: 'keep' },
				operator: EDataFilterOperator.Equal
			}, true)
			await provider.setSortList([{ field: 'score', direction: 'desc' }], true)

			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
				const page = Number(options?.query?.pageNumber) || 1
				const start = (page - 1) * batchSize
				const rows = Array.from({ length: batchSize }, (_, idx) => {
					const id = start + idx + 1
					return {
						id,
						group: id % 10 === 0 ? 'keep' : 'drop',
						score: id
					}
				})
				// Inject overlapping duplicate from previous batch on batch 2 to verify incremental _knownIds dedup
				if (page === 2) {
					rows.unshift({ id: 20, group: 'keep', score: 20 })
				}
				const res: IDataResult = { rowCount: totalRows, rows }
				;(provider.requestProvider as any).invokeDataReceivedCallback(res, options?._generation, url)
				return res
			})

			const computeSpy = vi.spyOn(CFlatClientDataProvider.prototype as any, '_computeFilteredAndSorted')
			await provider.refreshData()

			// 2,100 unique rows (duplicate id=20 deduplicated)
			expect(provider.allData.length).toBe(totalRows)
			// 210 items match id % 10 === 0
			expect(provider.filteredData.length).toBe(210)
			expect(provider.rowCount).toBe(210)
			// Sorted descending -> highest score on Page 1
			expect(provider.pageData[0].id).toBe(2100)
			expect(provider.pageData.length).toBe(10)

			// Coalescing guarantee: must NOT recompute filter/sort for all 105 batches individually
			expect(computeSpy.mock.calls.length).toBeLessThan(15)
		})

		it('ingestAllBatches() skips intermediate loadPageData() executions on missing onDemand batches', async () => {
			const provider = new CAPIFlatClientDataProvider<{ id: number; name: string }>({
				apiUrl: '/api/ingest-all',
				batchSize: 10,
				pageSize: 10,
				batchLoad: 'onDemand'
			})

			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
				const page = Number(options?.query?.pageNumber) || 1
				const start = (page - 1) * 10
				const rows = Array.from({ length: 10 }, (_, idx) => ({
					id: start + idx + 1,
					name: `Item ${start + idx + 1}`
				}))
				const res: IDataResult = { rowCount: 100, rows }
				;(provider.requestProvider as any).invokeDataReceivedCallback(res, options?._generation, url)
				return res
			})

			await provider.refreshData()

			const computeSpy = vi.spyOn(CFlatClientDataProvider.prototype as any, '_computeFilteredAndSorted')
			computeSpy.mockClear()

			await provider.ingestAllBatches()

			expect(provider.isFullyLoaded()).toBe(true)
			expect(provider.allData.length).toBe(100)
			// Executed once after all 9 batches ingested, NOT 9 times
			expect(computeSpy).toHaveBeenCalledTimes(1)
		})

		it('defers onDemand ingestAll until debounced filter settles when immediate is false', async () => {
			vi.useFakeTimers()
			const requestedPages: number[] = []
			const provider = new CAPIFlatClientDataProvider<{ id: number; tag: string }>({
				apiUrl: '/api/debounce-ondemand',
				batchSize: 10,
				pageSize: 10,
				batchLoad: 'onDemand',
				onDemandFilterPolicy: 'ingestAll'
			})

			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
				const page = Number(options?.query?.pageNumber) || 1
				requestedPages.push(page)
				const start = (page - 1) * 10
				const rows = Array.from({ length: 10 }, (_, idx) => ({
					id: start + idx + 1,
					tag: start + idx + 1 === 35 ? 'final-match' : 'other'
				}))
				const res: IDataResult = { rowCount: 40, rows }
				;(provider.requestProvider as any).invokeDataReceivedCallback(res, options?._generation, url)
				return res
			})

			vi.spyOn(console, 'warn').mockImplementation(() => {})
			await provider.refreshData()
			expect(requestedPages).toEqual([1])

			// Rapid non-immediate filter keystrokes should NOT ingest remaining batches upfront
			await provider.setFilter({
				active: true,
				field: { tag: 'first-draft' },
				operator: EDataFilterOperator.Equal
			}, false)
			await provider.setFilter({
				active: true,
				field: { tag: 'final-match' },
				operator: EDataFilterOperator.Equal
			}, false)
			expect(requestedPages).toEqual([1])

			// Advance past 300ms debounce so loadPageData triggers once
			await vi.advanceTimersByTimeAsync(400)

			expect(requestedPages).toEqual([1, 2, 3, 4])
			await provider.loadPageData()
			expect(provider.filteredData.length).toBe(1)
			expect(provider.filteredData[0].id).toBe(35)
		})
	})
})
