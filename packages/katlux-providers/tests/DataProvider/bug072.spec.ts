import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatServerDataProvider } from '../../services/DataProvider/CAPIFlatServerDataProvider'
import { CFlatServerDataProvider } from '../../services/DataProvider/CFlatServerDataProvider'
import { CAPITreeServerDataProvider } from '../../services/DataProvider/CAPITreeServerDataProvider'
import { CTreeServerDataProvider } from '../../services/DataProvider/CTreeServerDataProvider'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'
import { prepareOutboundFilter } from '../../services/DataProvider/outboundFilter'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import { EDataFilterOperator, type IDataFilter, type IDataResult } from '../../services/types'

describe('BUG-072: Server Providers Outbound Filter Rewriting, hasMore Final Page, and loadMore Decoupling', () => {
	const AES_KEY = 'bug072-aes-encryption-key-material-32'
	const HMAC_KEY = 'bug072-hmac-blind-index-key-material!'

	beforeEach(() => {
		vi.restoreAllMocks()
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	describe('1. Outbound Encrypted Filter Rewriting (CAPIFlatServerDataProvider & CAPITreeServerDataProvider)', () => {
		it('rewrites encrypted field filters (ssn) into blind-index tokens before HTTP transmission and never sends plaintext', async () => {
			const capturedQueries: any[] = []
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				capturedQueries.push(opts?.query)
				return { rows: [], rowCount: 0 }
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const provider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: AES_KEY,
					hmacKey: HMAC_KEY,
					searchIndex: true,
					fields: ['ssn', 'email']
				}
			})

			await provider.setAPIUrl('/api/patients')

			const ssnPlain = '123-45-6789'
			await provider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { ssn: ssnPlain },
				active: true
			}, true)

			expect(mockFetch).toHaveBeenCalledTimes(2)
			const filterSent = capturedQueries[1]?.filter
			expect(filterSent).toBeDefined()
			const serialized = JSON.stringify(filterSent)

			// Plaintext SSN and raw field name must never appear in outbound HTTP params
			expect(serialized).not.toContain(ssnPlain)
			expect(filterSent.field).not.toHaveProperty('ssn')

			// Must contain rewritten blind index column and expected HMAC token
			const derivedHmac = await CKeyManager.deriveBlindIndexHmacKey(HMAC_KEY)
			const expectedToken = await CKeyManager.computeBlindIndex(ssnPlain, derivedHmac, {
				field: 'ssn',
				type: 'eq'
			})
			expect(filterSent.operator).toBe(EDataFilterOperator.In)
			expect(filterSent.field.ssn_bidx).toContain(expectedToken)
		})

		it('rewrites substring (Contains) and compound (And) filters with mixed encrypted + plain fields', async () => {
			const capturedQueries: any[] = []
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				capturedQueries.push(opts?.query)
				return { rows: [], rowCount: 0 }
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const provider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: AES_KEY,
					hmacKey: HMAC_KEY,
					searchIndex: true,
					fields: ['ssn']
				}
			})

			await provider.setAPIUrl('/api/patients')
			await provider.setFilter({
				operator: EDataFilterOperator.And,
				active: true,
				field: [
					{ operator: EDataFilterOperator.Contains, field: { ssn: '45-6789' }, active: true },
					{ operator: EDataFilterOperator.Equal, field: { role: 'Admin' }, active: true }
				]
			}, true)

			const sent = capturedQueries[1]?.filter
			const serialized = JSON.stringify(sent)
			expect(serialized).not.toContain('45-6789')
			expect(serialized).toContain('ssn_trigrams')
			expect(serialized).toContain('"role":"Admin"')
		})

		it('rewrites outbound filters in CAPITreeServerDataProvider and omits inactive filters', async () => {
			const capturedQueries: any[] = []
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				capturedQueries.push(opts?.query)
				return { rows: [], rowCount: 0 }
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const treeProvider = new CAPITreeServerDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: AES_KEY,
					hmacKey: HMAC_KEY,
					searchIndex: true,
					fields: ['ssn']
				}
			})

			await treeProvider.setAPIUrl('/api/tree-patients')
			await treeProvider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { ssn: '999-88-7777' },
				active: true
			}, true)

			const activeFilterSent = capturedQueries[1]?.filter
			expect(JSON.stringify(activeFilterSent)).not.toContain('999-88-7777')
			expect(activeFilterSent.field).toHaveProperty('ssn_bidx')

			// Negative/boundary: inactive filter must not leak plaintext encrypted field either
			await treeProvider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { ssn: '999-88-7777' },
				active: false
			}, true)
			expect(JSON.stringify(capturedQueries[2] ?? {})).not.toContain('999-88-7777')
		})

		it('fails closed (negative) when filtering an unindexed encrypted field or missing hmacKey with searchIndex: true', async () => {
			const mockFetch = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			// 1. Explicit blindIndexFields covers only 'email', but user filters on encrypted 'ssn'
			const hmacKey = await CKeyManager.deriveBlindIndexHmacKey(HMAC_KEY)
			const partialProvider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: AES_KEY,
					fields: ['ssn', 'email'],
					blindIndexFields: {
						email: { activeKid: 'k1', keys: { k1: { key: hmacKey, status: 'active' } } }
					}
				} as any
			})

			await partialProvider.setAPIUrl('/api/patients')
			mockFetch.mockClear()

			await partialProvider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { ssn: '123-45-6789' },
				active: true
			}, true)

			expect(mockFetch).not.toHaveBeenCalled()
			expect(partialProvider.error).toBeInstanceOf(Error)
			expect(String(partialProvider.error?.message)).toContain('ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK')

			// 2. searchIndex: true without hmacKey must reject instead of leaking plaintext
			const missingHmacFilter: IDataFilter = {
				operator: EDataFilterOperator.Equal,
				field: { ssn: '123-45-6789' },
				active: true
			}
			await expect(prepareOutboundFilter(missingHmacFilter, {
				enabled: true,
				key: AES_KEY,
				fields: ['ssn'],
				searchIndex: true
			})).rejects.toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)

			// 3. strict: true without searchable encryption must reject
			await expect(prepareOutboundFilter(missingHmacFilter, {
				enabled: true,
				key: AES_KEY,
				fields: ['ssn'],
				strict: true
			})).rejects.toThrow(/ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)

			// 4. Key reuse between AES key and hmacKey must reject
			await expect(prepareOutboundFilter(missingHmacFilter, {
				enabled: true,
				key: AES_KEY,
				hmacKey: AES_KEY,
				fields: ['ssn']
			})).rejects.toThrow(/ERR_BIDX_KEY_REUSE_FORBIDDEN/)

			// 5. Dual positive case: filtering on unencrypted field still passes through cleanly
			const unencryptedFilter: IDataFilter = {
				operator: EDataFilterOperator.Equal,
				field: { department: 'Engineering' },
				active: true
			}
			const passThrough = await prepareOutboundFilter(unencryptedFilter, {
				enabled: true,
				key: AES_KEY,
				fields: ['ssn'],
				strict: true
			})
			expect(passThrough).toEqual(unencryptedFilter)
		})

		it('fails closed by default in non-strict mode without searchable encryption, unless allowPlaintextServerFilter: true is set (BUG-120)', async () => {
			const ssnFilter: IDataFilter = {
				operator: EDataFilterOperator.Equal,
				field: { ssn: '123-45-6789' },
				active: true
			}

			// 1. prepareOutboundFilter fails closed in default non-strict mode
			await expect(prepareOutboundFilter(ssnFilter, {
				enabled: true,
				key: AES_KEY,
				fields: ['ssn']
			})).rejects.toThrow(/ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)

			// 2. strict: true still fails closed even if allowPlaintextServerFilter: true is passed
			await expect(prepareOutboundFilter(ssnFilter, {
				enabled: true,
				key: AES_KEY,
				fields: ['ssn'],
				strict: true,
				allowPlaintextServerFilter: true
			})).rejects.toThrow(/ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)

			// 3. Non-strict encrypted server providers refuse to send plaintext filters in query strings by default
			const capturedQueries: any[] = []
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				capturedQueries.push(opts?.query)
				return { rows: [], rowCount: 0 }
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const flatProvider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: AES_KEY,
					fields: ['ssn']
				}
			})
			await flatProvider.setAPIUrl('/api/patients')
			mockFetch.mockClear()

			await flatProvider.setFilter(ssnFilter, true)
			expect(mockFetch).not.toHaveBeenCalled()
			expect(flatProvider.error).toBeInstanceOf(Error)
			expect(String(flatProvider.error?.message)).toContain('ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK')

			const treeProvider = new CAPITreeServerDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: AES_KEY,
					fields: ['ssn']
				}
			})
			await treeProvider.setAPIUrl('/api/tree-patients')
			mockFetch.mockClear()

			await treeProvider.setFilter(ssnFilter, true)
			expect(mockFetch).not.toHaveBeenCalled()
			expect(treeProvider.error).toBeInstanceOf(Error)
			expect(String(treeProvider.error?.message)).toContain('ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK')

			// 4. Explicit opt-in allowPlaintextServerFilter: true allows outbound plaintext filter in non-strict mode
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const allowedResult = await prepareOutboundFilter(ssnFilter, {
				enabled: true,
				key: AES_KEY,
				fields: ['ssn'],
				allowPlaintextServerFilter: true
			})
			expect(allowedResult).toEqual(ssnFilter)
			expect(warnSpy).toHaveBeenCalled()

			const optInFlatProvider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: AES_KEY,
					fields: ['ssn'],
					allowPlaintextServerFilter: true
				}
			})
			await optInFlatProvider.setAPIUrl('/api/patients')
			mockFetch.mockClear()
			capturedQueries.length = 0

			await optInFlatProvider.setFilter(ssnFilter, true)
			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(optInFlatProvider.error).toBeNull()
			expect(capturedQueries[0]?.filter).toEqual(ssnFilter)
		})
	})

	describe('2. hasMore Calculation in Paginated vs Accumulating Mode (CFlatServerDataProvider)', () => {
		it('returns false on final page (page 3 of 25 records, pageSize 10) in paginated mode', async () => {
			const totalRows = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
			const provider = new CFlatServerDataProvider({ pageSize: 10 })

			await provider.setPageDataHandler(async (page, size) => {
				const start = (page - 1) * size
				return {
					rows: totalRows.slice(start, start + size),
					rowCount: totalRows.length
				}
			})

			// Page 1: 10 of 25
			expect(provider.currentPage).toBe(1)
			expect(provider.pageData.length).toBe(10)
			expect(provider.allData.length).toBe(10)
			expect(provider.hasMore).toBe(true)

			// Page 2: 10 of 25
			await provider.setCurrentPage(2)
			expect(provider.currentPage).toBe(2)
			expect(provider.pageData.length).toBe(10)
			expect(provider.hasMore).toBe(true)

			// Page 3 (final page): _allData.length is 5 < 25, yet hasMore MUST be false
			await provider.setCurrentPage(3)
			expect(provider.currentPage).toBe(3)
			expect(provider.pageData.length).toBe(5)
			expect(provider.allData.length).toBe(5)
			expect(provider.hasMore).toBe(false)
		})

		it('tracks hasMore accurately across loadMore() accumulation and fetchAll() (dual case)', async () => {
			const totalRows = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
			const provider = new CFlatServerDataProvider({ pageSize: 10 })

			await provider.setPageDataHandler(async (page, size) => {
				if (size === 0) return { rows: totalRows, rowCount: totalRows.length }
				const start = (page - 1) * size
				return {
					rows: totalRows.slice(start, start + size),
					rowCount: totalRows.length
				}
			})

			expect(provider.hasMore).toBe(true)

			// fetchAll() sets _allData to 25 rows without changing pageData or currentPage
			await provider.fetchAll()
			expect(provider.currentPage).toBe(1)
			expect(provider.hasMore).toBe(true)

			// loadMore() accumulates page 2 -> 20 rows, still hasMore
			await provider.loadMore()
			expect(provider.currentPage).toBe(1)
			expect(provider.pageData.length).toBe(20)
			expect(provider.hasMore).toBe(true)

			// loadMore() accumulates page 3 -> 25 rows, hasMore becomes false
			await provider.loadMore()
			expect(provider.currentPage).toBe(1)
			expect(provider.pageData.length).toBe(25)
			expect(provider.hasMore).toBe(false)
		})
	})

	describe('3. loadMore() Decoupled from _currentPage, In-Flight Filter Races & ID-less Deduplication', () => {
		it('does not mutate currentPage on expand/toggle or loadMore() in CTreeClientDataProvider, CTreeServerDataProvider, and CAPITreeServerDataProvider', async () => {
			// A. Client tree provider
			const treeClient = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 2
			})
			treeClient.setData([
				{ id: 1, parentId: null, name: 'Root 1' },
				{ id: 2, parentId: 1, name: 'Child 1.1' },
				{ id: 3, parentId: null, name: 'Root 2' },
				{ id: 4, parentId: null, name: 'Root 3' },
				{ id: 5, parentId: null, name: 'Root 4' }
			])

			expect(treeClient.currentPage).toBe(1)
			expect(treeClient.hasMore).toBe(true)

			treeClient.expand(1)
			expect(treeClient.currentPage).toBe(1)

			await treeClient.loadMore()
			expect(treeClient.currentPage).toBe(2)
			expect(treeClient.pageData.length).toBe(2)
			expect(treeClient.hasMore).toBe(true)

			// B. Server tree provider (CTreeServerDataProvider)
			const treeServer = new CTreeServerDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 2
			})
			const allTreeRows = [
				{ id: 1, parentId: null, name: 'Server Root 1' },
				{ id: 2, parentId: null, name: 'Server Root 2' },
				{ id: 3, parentId: null, name: 'Server Root 3' },
				{ id: 4, parentId: null, name: 'Server Root 4' },
				{ id: 5, parentId: null, name: 'Server Root 5' }
			]
			await treeServer.setPageDataHandler(async (page, size) => {
				const start = (page - 1) * size
				return {
					rows: allTreeRows.slice(start, start + size),
					rowCount: allTreeRows.length
				}
			})

			expect(treeServer.currentPage).toBe(1)
			expect(treeServer.pageData.map((r: any) => r.id)).toEqual([1, 2])
			expect(treeServer.hasMore).toBe(true)

			treeServer.toggleNode(1)
			expect(treeServer.currentPage).toBe(1)

			await treeServer.loadMore()
			expect(treeServer.currentPage).toBe(1)
			expect(treeServer.pageData.map((r: any) => r.id)).toEqual([1, 2, 3, 4])
			expect(treeServer.hasMore).toBe(true)

			await treeServer.loadMore()
			expect(treeServer.currentPage).toBe(1)
			expect(treeServer.pageData.map((r: any) => r.id)).toEqual([1, 2, 3, 4, 5])
			expect(treeServer.hasMore).toBe(false)

			// C. API server tree provider (CAPITreeServerDataProvider)
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				const page = opts?.query?.pageNumber ?? 1
				const size = opts?.query?.pageSize ?? 2
				const start = (page - 1) * size
				return {
					rows: allTreeRows.slice(start, start + size),
					rowCount: allTreeRows.length
				}
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const apiTreeServer = new CAPITreeServerDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 2
			})
			await apiTreeServer.setAPIUrl('/api/tree')
			expect(apiTreeServer.currentPage).toBe(1)
			expect(apiTreeServer.pageData.map((r: any) => r.id)).toEqual([1, 2])

			await apiTreeServer.loadMore()
			expect(apiTreeServer.currentPage).toBe(1)
			expect(apiTreeServer.pageData.map((r: any) => r.id)).toEqual([1, 2, 3, 4])
		})

		it('discards stale in-flight loadMore() chunk when filter changes mid-request and prevents pending debounced loadMore()', async () => {
			const provider = new CFlatServerDataProvider<{ id: number; group: string }>({
				pageSize: 2,
				filterDebounce: 300
			})

			let resolvePage2!: (res: IDataResult<{ id: number; group: string }>) => void
			const page2Promise = new Promise<IDataResult<{ id: number; group: string }>>((resolve) => {
				resolvePage2 = resolve
			})

			let callCount = 0
			await provider.setPageDataHandler(async (page, _size, filter) => {
				callCount++
				if (callCount === 1) {
					return {
						rows: [{ id: 1, group: 'A' }, { id: 2, group: 'A' }],
						rowCount: 10
					}
				}
				if (page === 2 && !filter) {
					return page2Promise
				}
				return {
					rows: [{ id: 100, group: 'B' }],
					rowCount: 1
				}
			})

			expect(provider.pageData.map(r => r.id)).toEqual([1, 2])

			// Start loadMore() for page 2 of unfiltered query
			const loadMorePromise = provider.loadMore()

			// While page 2 is in flight, change filter (non-immediate / debounced)
			provider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { group: 'B' },
				active: true
			}, false)

			// Resolve the stale page 2 response from the old filter
			resolvePage2({
				rows: [{ id: 3, group: 'A' }, { id: 4, group: 'A' }],
				rowCount: 10
			})
			await loadMorePromise

			// Stale chunk must NOT be appended to pageData
			expect(provider.pageData.map(r => r.id)).toEqual([1, 2])

			// Cancel debounced timer cleanly and apply immediate filter
			await provider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { group: 'B' },
				active: true
			}, true)
			expect(provider.pageData.map(r => r.id)).toEqual([100])
			expect(provider.hasMore).toBe(false)
		})

		it('deduplicates rows without an explicit id key using composite field-content keys across loadMore()', async () => {
			const provider = new CFlatServerDataProvider<{ label: string; score: number }>({
				pageSize: 2
			})

			await provider.setPageDataHandler(async (page) => {
				if (page === 1) {
					return {
						rows: [
							{ label: 'Alpha', score: 10 },
							{ label: 'Beta', score: 20 }
						],
						rowCount: 4
					}
				}
				// Page 2 re-delivers 'Alpha' (no id!) alongside a genuinely new 'Gamma'
				return {
					rows: [
						{ label: 'Alpha', score: 10 },
						{ label: 'Gamma', score: 30 }
					],
					rowCount: 4
				}
			})

			expect(provider.pageData.length).toBe(2)

			await provider.loadMore()
			expect(provider.pageData).toEqual([
				{ label: 'Alpha', score: 10 },
				{ label: 'Beta', score: 20 },
				{ label: 'Gamma', score: 30 }
			])
			expect(provider.currentPage).toBe(1)

			// Calling loadMore() again when server repeats the same ID-less rows does not duplicate
			await provider.loadMore()
			expect(provider.pageData.length).toBe(3)
			expect(provider.hasMore).toBe(false)
		})

		it('RequestProvider sideChannel suppresses onDataReceived and preserves lastUrl/lastOptions on the instance', async () => {
			const rp = new RequestProvider(undefined, undefined, false)
			const mockFetch = vi.fn().mockImplementation(async (url: string, opts: any) => ({
				url,
				pageSize: opts?.query?.pageSize
			}))
			vi.stubGlobal('$fetch', mockFetch)

			const received: any[] = []
			rp.onDataReceived((data) => received.push(data))

			// Primary request updates lastUrl/lastOptions and triggers onDataReceived
			const primary = await rp.registerRequest('/api/items', { query: { pageSize: 10 } })
			expect(primary).toEqual({ url: '/api/items', pageSize: 10 })
			expect(received).toHaveLength(1)

			// Side-channel request returns data directly without triggering onDataReceived or clobbering refresh()
			const side = await rp.registerRequest('/api/items-all', { query: { pageSize: 0 }, sideChannel: true })
			expect(side).toEqual({ url: '/api/items-all', pageSize: 0 })
			expect(received).toHaveLength(1)

			// refresh() replays the original primary request, not the side-channel request
			await rp.refresh()
			expect(mockFetch).toHaveBeenLastCalledWith('/api/items', expect.objectContaining({
				query: { pageSize: 10 }
			}))
			expect(received).toHaveLength(2)
		})
	})
})
