import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'
import { CAPITreeServerDataProvider } from '#providers/DataProvider/CAPITreeServerDataProvider'
import { CTreeServerDataProvider } from '#providers/DataProvider/CTreeServerDataProvider'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'
import { prepareOutboundFilter } from '#providers/DataProvider/outboundFilter'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { EDataFilterOperator, type IDataFilter } from '#providers/types'

describe('Server Providers Outbound Filter Rewriting, Tree Expand Isolation & Side-Channel Requests', () => {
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
			const capturedRequests: Array<{ method?: string; query?: any; body?: any }> = []
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				capturedRequests.push({ method: opts?.method, query: opts?.query, body: opts?.body })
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
					fields: ['ssn', 'email'],
					blindIndexFields: ['ssn', 'email']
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
			expect(capturedRequests[1].method).toBe('POST')
			expect(capturedRequests[1].query).toBeUndefined()
			const filterSent = capturedRequests[1].body?.filter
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
			const capturedRequests: Array<{ method?: string; query?: any; body?: any }> = []
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				capturedRequests.push({ method: opts?.method, query: opts?.query, body: opts?.body })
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
					fields: ['ssn'],
					trigramFields: ['ssn']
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

			expect(capturedRequests[1].method).toBe('POST')
			expect(capturedRequests[1].query).toBeUndefined()
			const sent = capturedRequests[1].body?.filter
			const serialized = JSON.stringify(sent)
			expect(serialized).not.toContain('45-6789')
			expect(serialized).toContain('ssn_trigrams')
			expect(serialized).toContain('"role":"Admin"')
		})

		it('rewrites outbound filters in CAPITreeServerDataProvider and omits inactive filters', async () => {
			const capturedRequests: Array<{ method?: string; query?: any; body?: any }> = []
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				capturedRequests.push({ method: opts?.method, query: opts?.query, body: opts?.body })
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
					fields: ['ssn'],
					blindIndexFields: ['ssn']
				}
			})

			await treeProvider.setAPIUrl('/api/tree-patients')
			await treeProvider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { ssn: '999-88-7777' },
				active: true
			}, true)

			expect(capturedRequests[1].method).toBe('POST')
			expect(capturedRequests[1].query).toBeUndefined()
			const activeFilterSent = capturedRequests[1].body?.filter
			expect(JSON.stringify(activeFilterSent)).not.toContain('999-88-7777')
			expect(activeFilterSent.field).toHaveProperty('ssn_bidx')

			// Negative/boundary: inactive filter must not leak plaintext encrypted field either and stays on GET
			await treeProvider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { ssn: '999-88-7777' },
				active: false
			}, true)
			expect(capturedRequests[2].method).toBe('GET')
			expect(capturedRequests[2].body).toBeUndefined()
			expect(JSON.stringify(capturedRequests[2].query ?? {})).not.toContain('999-88-7777')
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

			// 3. Non-strict encrypted server providers refuse to send plaintext filters by default
			const capturedRequests: Array<{ method?: string; query?: any; body?: any }> = []
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				capturedRequests.push({ method: opts?.method, query: opts?.query, body: opts?.body })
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

			// 4. Explicit opt-in allowPlaintextServerFilter: true allows outbound plaintext filter in non-strict mode (still via POST body)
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
			capturedRequests.length = 0

			await optInFlatProvider.setFilter(ssnFilter, true)
			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(optInFlatProvider.error).toBeNull()
			expect(capturedRequests[0].method).toBe('POST')
			expect(capturedRequests[0].query).toBeUndefined()
			expect(capturedRequests[0].body?.filter).toEqual(ssnFilter)
		})
	})

	describe('2. Tree Expand/Toggle Pagination Isolation & RequestProvider Side-Channel', () => {
		it('does not mutate currentPage on expand/toggle in CTreeClientDataProvider and CTreeServerDataProvider', async () => {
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

			treeClient.expand(1)
			expect(treeClient.currentPage).toBe(1)

			await treeClient.nextPage()
			expect(treeClient.currentPage).toBe(2)
			expect(treeClient.pageData.length).toBe(2)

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

			treeServer.toggleNode(1)
			expect(treeServer.currentPage).toBe(1)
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
