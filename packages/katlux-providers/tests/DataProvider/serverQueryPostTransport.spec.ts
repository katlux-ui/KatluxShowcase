import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'
import { CAPITreeServerDataProvider } from '#providers/DataProvider/CAPITreeServerDataProvider'
import { estimateQueryUrlLength } from '#providers/DataProvider/outboundFilter'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { RequestQueue } from '#providers/RequestProvider/RequestQueue'
import { RequestProviderRegistry } from '#providers/RequestProvider/RequestProviderRegistry'
import { CMemoryCache } from '#providers/CacheProvider/CMemoryCache'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { ECacheStrategy, EDataFilterOperator } from '#providers/types'

describe('POST JSON-body query transport and encrypted query defaults for server data providers', () => {
	const AES_KEY = 'post-query-aes-encryption-key-32b!'
	const HMAC_KEY = 'post-query-hmac-blind-index-key-32!'

	beforeEach(async () => {
		vi.restoreAllMocks()
		await CMemoryCache.getInstance().removeByPrefix('')
		;(RequestProvider as any).requestsInFlight = new Map()
		;(RequestProvider as any).inFlightBridges = new Map()
		;(RequestProvider as any).requestQueue = []
		;(RequestProvider as any).executing = false
		RequestQueue.queue = []
	})

	afterEach(async () => {
		vi.unstubAllGlobals()
		await CMemoryCache.getInstance().removeByPrefix('')
	})

	it('preserves GET query-string transport by default for CAPIFlatServerDataProvider and CAPITreeServerDataProvider', async () => {
		const calls: Array<{ url: string; opts: any }> = []
		const mockFetch = vi.fn().mockImplementation(async (url: string, opts: any) => {
			calls.push({ url, opts })
			return { rows: [{ id: 1, name: 'Row 1' }], rowCount: 1 }
		})
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		const flat = new CAPIFlatServerDataProvider({ idKey: 'id', pageSize: 10 })
		await flat.setAPIUrl('/api/users')
		await flat.setFilter({ operator: EDataFilterOperator.Equal, field: { role: 'admin' }, active: true }, true)

		expect(calls).toHaveLength(2)
		expect(calls[1].url).toBe('/api/users')
		expect(calls[1].opts.method).toBe('GET')
		expect(calls[1].opts.query.filter).toEqual({
			operator: EDataFilterOperator.Equal,
			field: { role: 'admin' },
			active: true
		})
		expect(calls[1].opts.body).toBeUndefined()

		const tree = new CAPITreeServerDataProvider({ idKey: 'id', parentKey: 'parentId', pageSize: 10 })
		await tree.setAPIUrl('/api/nodes')
		await tree.setFilter({ operator: EDataFilterOperator.Equal, field: { kind: 'folder' }, active: true }, true)

		expect(calls).toHaveLength(4)
		expect(calls[3].url).toBe('/api/nodes')
		expect(calls[3].opts.method).toBe('GET')
		expect(calls[3].opts.query.filter).toEqual({
			operator: EDataFilterOperator.Equal,
			field: { kind: 'folder' },
			active: true
		})
		expect(typeof calls[3].opts.query.expandedNodes).toBe('string')
		expect(calls[3].opts.body).toBeUndefined()
	})

	it('sends POST JSON-body queries for CAPIFlatServerDataProvider and CAPITreeServerDataProvider when opted in', async () => {
		const calls: Array<{ url: string; opts: any }> = []
		const mockFetch = vi.fn().mockImplementation(async (url: string, opts: any) => {
			calls.push({ url, opts })
			return { rows: [], rowCount: 0 }
		})
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		const flat = new CAPIFlatServerDataProvider({
			idKey: 'id',
			pageSize: 25,
			queryMethod: 'POST'
		})
		await flat.setAPIUrl('/api/flat-records')
		await flat.setFilter({ operator: EDataFilterOperator.Equal, field: { status: 'active' }, active: true }, true)

		expect(calls).toHaveLength(2)
		expect(calls[1].url).toBe('/api/flat-records')
		expect(calls[1].opts.method).toBe('POST')
		expect(calls[1].opts.query).toBeUndefined()
		expect(calls[1].opts.body).toEqual({
			pageNumber: 1,
			pageSize: 25,
			filter: { operator: EDataFilterOperator.Equal, field: { status: 'active' }, active: true }
		})

		const tree = new CAPITreeServerDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 15,
			paginateBy: 'root',
			expandedByDefault: true,
			filterTransport: 'body'
		})
		await tree.setAPIUrl('/api/tree-records')
		await tree.setFilter({ operator: EDataFilterOperator.Equal, field: { tag: 'ops' }, active: true }, true)

		expect(calls).toHaveLength(4)
		expect(calls[3].url).toBe('/api/tree-records')
		expect(calls[3].opts.method).toBe('POST')
		expect(calls[3].opts.query).toBeUndefined()
		expect(calls[3].opts.body).toEqual({
			pageNumber: 1,
			pageSize: 15,
			sortList: [],
			expandedNodes: [],
			parentKey: 'parentId',
			idKey: 'id',
			paginateBy: 'root',
			expandedByDefault: true,
			filter: { operator: EDataFilterOperator.Equal, field: { tag: 'ops' }, active: true }
		})
	})

	it('routes POST queries to queryUrl while keeping create() on apiUrl and invalidates both cache prefixes', async () => {
		const calls: Array<{ url: string; method: string; body: any }> = []
		const mockFetch = vi.fn().mockImplementation(async (url: string, opts: any) => {
			calls.push({ url, method: opts.method, body: opts.body })
			return { rows: [{ id: 1, name: 'Alice' }], rowCount: 1 }
		})
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatServerDataProvider({
			idKey: 'id',
			pageSize: 10,
			queryMethod: 'POST',
			queryUrl: '/api/search/patients',
			cacheStrategy: ECacheStrategy.Memory,
			cacheLifetime: 60_000
		})
		await provider.setAPIUrl('/api/patients')

		const removeByPrefixSpy = vi.spyOn(provider.requestProvider.cacheProvider!, 'removeByPrefix')

		expect(calls[0]).toMatchObject({ url: '/api/search/patients', method: 'POST' })

		// Second identical load hits cache without invoking $fetch
		await provider.loadPageData()
		expect(calls).toHaveLength(1)

		// create() still targets apiUrl, clears both prefixes, and re-queries queryUrl
		await provider.create({ name: 'Bob' })
		expect(calls[1]).toEqual({ url: '/api/patients', method: 'POST', body: { name: 'Bob' } })
		expect(calls[2]).toMatchObject({ url: '/api/search/patients', method: 'POST' })
		expect(removeByPrefixSpy).toHaveBeenCalledWith('/api/patients', provider.context)
		expect(removeByPrefixSpy).toHaveBeenCalledWith('/api/search/patients', provider.context)
	})

	it('transmits 120+ encrypted blind-index email tokens via POST JSON body without embedding tokens in the URL', async () => {
		const calls: Array<{ url: string; opts: any }> = []
		const mockFetch = vi.fn().mockImplementation(async (url: string, opts: any) => {
			calls.push({ url, opts })
			return { rows: [], rowCount: 0 }
		})
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		const emails = Array.from({ length: 130 }, (_, i) => `member-${i}@securesuite.example`)

		const flatAuto = new CAPIFlatServerDataProvider({
			idKey: 'id',
			pageSize: 20,
			filterTransport: 'auto',
			queryUrl: '/api/patients/search',
			encryption: {
				enabled: true,
				key: AES_KEY,
				hmacKey: HMAC_KEY,
				searchIndex: true,
				fields: ['email'],
				blindIndexFields: ['email']
			}
		})
		await flatAuto.setAPIUrl('/api/patients')

		// Small non-encrypted filter stays under default 2048-char threshold -> uses GET on apiUrl
		await flatAuto.setFilter({ operator: EDataFilterOperator.Equal, field: { status: 'active' }, active: true }, true)
		expect(calls[1].url).toBe('/api/patients')
		expect(calls[1].opts.method).toBe('GET')
		expect(calls[1].opts.query?.filter).toBeDefined()
		expect(calls[1].opts.body).toBeUndefined()

		// Even a single short encrypted filter switches to POST JSON body under 'auto' so tokens never enter the URL
		await flatAuto.setFilter({ operator: EDataFilterOperator.Equal, field: { email: emails[0] }, active: true }, true)
		expect(calls[2].url).toBe('/api/patients/search')
		expect(calls[2].opts.method).toBe('POST')
		expect(calls[2].opts.query).toBeUndefined()
		expect(calls[2].opts.body.filter.field.email_bidx).toHaveLength(1)

		// 130-email IN query would exceed 8 KB as a URL query string -> transmitted in POST body on queryUrl
		await flatAuto.setFilter({ operator: EDataFilterOperator.In, field: { email: emails }, active: true }, true)
		const postCall = calls[3]
		expect(postCall.url).toBe('/api/patients/search')
		expect(postCall.opts.method).toBe('POST')
		expect(postCall.opts.query).toBeUndefined()

		const rewrittenFilter = postCall.opts.body.filter
		expect(rewrittenFilter.operator).toBe(EDataFilterOperator.In)
		expect(Array.isArray(rewrittenFilter.field.email_bidx)).toBe(true)
		expect(rewrittenFilter.field.email_bidx).toHaveLength(130)

		const simulatedGetLength = estimateQueryUrlLength('/api/patients', postCall.opts.body)
		expect(simulatedGetLength).toBeGreaterThan(8192)

		const serializedBody = JSON.stringify(postCall.opts.body)
		for (const email of emails.slice(0, 5)) {
			expect(serializedBody).not.toContain(email)
		}
		const derivedHmac = await CKeyManager.deriveBlindIndexHmacKey(HMAC_KEY)
		const expectedFirstToken = await CKeyManager.computeBlindIndex(emails[0], derivedHmac, {
			field: 'email',
			type: 'eq'
		})
		expect(rewrittenFilter.field.email_bidx).toContain(expectedFirstToken)

		// Verify CAPITreeServerDataProvider also transmits 120+ tokens via POST body
		const treePost = new CAPITreeServerDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 20,
			queryMethod: 'POST',
			encryption: {
				enabled: true,
				key: AES_KEY,
				hmacKey: HMAC_KEY,
				searchIndex: true,
				fields: ['email'],
				blindIndexFields: ['email']
			}
		})
		await treePost.setAPIUrl('/api/org-tree')
		await treePost.setFilter({ operator: EDataFilterOperator.In, field: { email: emails }, active: true }, true)

		const treeCall = calls[5]
		expect(treeCall.url).toBe('/api/org-tree')
		expect(treeCall.opts.method).toBe('POST')
		expect(treeCall.opts.query).toBeUndefined()
		expect(treeCall.opts.body.filter.field.email_bidx).toHaveLength(130)
	})

	it('defaults to POST JSON-body transport for encrypted filters and encrypted sorts (never in URL) for flat and tree providers', async () => {
		const calls: Array<{ url: string; opts: any }> = []
		const mockFetch = vi.fn().mockImplementation(async (url: string, opts: any) => {
			calls.push({ url, opts })
			return { rows: [], rowCount: 0 }
		})
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		const encryption = {
			enabled: true,
			key: AES_KEY,
			hmacKey: HMAC_KEY,
			searchIndex: true,
			fields: ['email', 'name', 'score'],
			blindIndexFields: ['email'],
			trigramFields: ['name'],
			rangeBuckets: {
				score: { type: 'stepped' as const, step: 100, min: 0, max: 1000, sensitivity: 'standard' as const }
			}
		}

		// Neither queryMethod nor filterTransport is configured — defaults must protect encrypted queries
		const flat = new CAPIFlatServerDataProvider({
			idKey: 'id',
			pageSize: 10,
			queryUrl: '/api/records/search',
			encryption
		})
		await flat.setAPIUrl('/api/records')

		// Initial unfiltered load keeps GET on apiUrl
		expect(calls[0].url).toBe('/api/records')
		expect(calls[0].opts.method).toBe('GET')
		expect(calls[0].opts.body).toBeUndefined()

		// 1. Short blind-index filter -> POST JSON body on queryUrl, zero query params in URL
		await flat.setFilter({ operator: EDataFilterOperator.Equal, field: { email: 'alice@example.com' }, active: true }, true)
		expect(flat.error).toBeNull()
		expect(calls[1].url).toBe('/api/records/search')
		expect(calls[1].opts.method).toBe('POST')
		expect(calls[1].opts.query).toBeUndefined()
		expect(calls[1].opts.body.filter.field).toHaveProperty('email_bidx')
		expect(JSON.stringify(calls[1].opts.body)).not.toContain('alice@example.com')

		// 2. Trigram substring filter -> POST JSON body, never in URL
		await flat.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'alexander' }, active: true }, true)
		expect(flat.error).toBeNull()
		expect(calls[2].url).toBe('/api/records/search')
		expect(calls[2].opts.method).toBe('POST')
		expect(calls[2].opts.query).toBeUndefined()
		expect(calls[2].opts.body.filter.field).toHaveProperty('name_trigrams')

		// 3. Range-bucket filter -> POST JSON body, bucket labels never in URL
		await flat.setFilter({ operator: EDataFilterOperator.GreaterThanOrEqual, field: { score: 500 }, active: true }, true)
		expect(flat.error).toBeNull()
		expect(calls[3].url).toBe('/api/records/search')
		expect(calls[3].opts.method).toBe('POST')
		expect(calls[3].opts.query).toBeUndefined()
		expect(calls[3].opts.body.filter.field).toHaveProperty('score_bucket')

		// 4. Encrypted range-bucket sort without active filter -> POST JSON body with rewritten sortList
		await flat.setFilter(null, true)
		await flat.setSortList([{ field: 'score', direction: 'asc' }], true)
		expect(flat.error).toBeNull()
		const sortCall = calls[calls.length - 1]
		expect(sortCall.url).toBe('/api/records/search')
		expect(sortCall.opts.method).toBe('POST')
		expect(sortCall.opts.query).toBeUndefined()
		expect(sortCall.opts.body.sortList).toEqual([{ field: 'score_bucket', direction: 'asc' }])

		// 5. CAPITreeServerDataProvider defaults to POST JSON body for encrypted filters and sorts too
		const tree = new CAPITreeServerDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10,
			queryUrl: '/api/tree/search',
			encryption
		})
		await tree.setAPIUrl('/api/tree')
		expect(calls[calls.length - 1].url).toBe('/api/tree')
		expect(calls[calls.length - 1].opts.method).toBe('GET')

		await tree.setFilter({ operator: EDataFilterOperator.Equal, field: { email: 'bob@example.com' }, active: true }, true)
		expect(tree.error).toBeNull()
		const treeFilterCall = calls[calls.length - 1]
		expect(treeFilterCall.url).toBe('/api/tree/search')
		expect(treeFilterCall.opts.method).toBe('POST')
		expect(treeFilterCall.opts.query).toBeUndefined()
		expect(treeFilterCall.opts.body.filter.field).toHaveProperty('email_bidx')
		expect(Array.isArray(treeFilterCall.opts.body.expandedNodes)).toBe(true)

		await tree.setFilter(null, true)
		await tree.setSortList([{ field: 'score', direction: 'desc' }], true)
		expect(tree.error).toBeNull()
		const treeSortCall = calls[calls.length - 1]
		expect(treeSortCall.url).toBe('/api/tree/search')
		expect(treeSortCall.opts.method).toBe('POST')
		expect(treeSortCall.opts.query).toBeUndefined()
		expect(treeSortCall.opts.body.sortList).toEqual([{ field: 'score_bucket', direction: 'desc' }])
	})

	it('keeps plain GET transport for non-encrypted filters, non-encrypted sorts, and inactive filters even on encryption-enabled providers', async () => {
		const calls: Array<{ url: string; opts: any }> = []
		const mockFetch = vi.fn().mockImplementation(async (url: string, opts: any) => {
			calls.push({ url, opts })
			return { rows: [], rowCount: 0 }
		})
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		const encryption = {
			enabled: true,
			key: AES_KEY,
			hmacKey: HMAC_KEY,
			searchIndex: true,
			fields: ['email'],
			blindIndexFields: ['email']
		}

		const flat = new CAPIFlatServerDataProvider({
			idKey: 'id',
			pageSize: 10,
			queryUrl: '/api/records/search',
			encryption
		})
		await flat.setAPIUrl('/api/records')

		await flat.setFilter({ operator: EDataFilterOperator.Equal, field: { role: 'admin' }, active: true }, true)
		expect(calls[1].url).toBe('/api/records')
		expect(calls[1].opts.method).toBe('GET')
		expect(calls[1].opts.body).toBeUndefined()
		expect(calls[1].opts.query.filter).toEqual({
			operator: EDataFilterOperator.Equal,
			field: { role: 'admin' },
			active: true
		})

		await flat.setSortList([{ field: 'role', direction: 'asc' }], true)
		expect(calls[2].url).toBe('/api/records')
		expect(calls[2].opts.method).toBe('GET')
		expect(calls[2].opts.body).toBeUndefined()
		expect(calls[2].opts.query.sortList).toEqual([{ field: 'role', direction: 'asc' }])

		// Inactive encrypted filter is omitted and remains on GET
		await flat.setFilter({ operator: EDataFilterOperator.Equal, field: { email: 'alice@example.com' }, active: false }, true)
		expect(calls[3].url).toBe('/api/records')
		expect(calls[3].opts.method).toBe('GET')
		expect(calls[3].opts.body).toBeUndefined()
		expect(calls[3].opts.query.filter).toBeUndefined()

		// Non-encrypted query exceeding threshold switches to POST under filterTransport: 'auto' (moving sortList to body too)
		const autoPlain = new CAPIFlatServerDataProvider({
			idKey: 'id',
			pageSize: 10,
			filterTransport: 'auto',
			queryLengthThreshold: 120,
			queryUrl: '/api/records/search'
		})
		await autoPlain.setAPIUrl('/api/records')
		await autoPlain.setSortList([{ field: 'role', direction: 'asc' }], true)
		await autoPlain.setFilter({
			operator: EDataFilterOperator.In,
			field: { role: Array.from({ length: 20 }, (_, i) => `department-role-${i}`) },
			active: true
		}, true)
		const autoOverCall = calls[calls.length - 1]
		expect(autoOverCall.url).toBe('/api/records/search')
		expect(autoOverCall.opts.method).toBe('POST')
		expect(autoOverCall.opts.query).toBeUndefined()
		expect(autoOverCall.opts.body.sortList).toEqual([{ field: 'role', direction: 'asc' }])
		expect(autoOverCall.opts.body.filter.field.role).toHaveLength(20)
	})

	it('honors explicit GET opt-out via filterTransport: query or queryMethod: GET for legacy GET-only servers', async () => {
		const calls: Array<{ url: string; opts: any }> = []
		const mockFetch = vi.fn().mockImplementation(async (url: string, opts: any) => {
			calls.push({ url, opts })
			return { rows: [], rowCount: 0 }
		})
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		const encryption = {
			enabled: true,
			key: AES_KEY,
			hmacKey: HMAC_KEY,
			searchIndex: true,
			fields: ['email'],
			blindIndexFields: ['email']
		}

		const flatOptOut = new CAPIFlatServerDataProvider({
			idKey: 'id',
			pageSize: 10,
			filterTransport: 'query',
			encryption
		})
		await flatOptOut.setAPIUrl('/api/legacy-users')
		await flatOptOut.setFilter({ operator: EDataFilterOperator.Equal, field: { email: 'legacy@example.com' }, active: true }, true)

		expect(calls[1].url).toBe('/api/legacy-users')
		expect(calls[1].opts.method).toBe('GET')
		expect(calls[1].opts.body).toBeUndefined()
		expect(calls[1].opts.query.filter.field).toHaveProperty('email_bidx')
		expect(JSON.stringify(calls[1].opts.query)).not.toContain('legacy@example.com')

		const treeOptOut = new CAPITreeServerDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10,
			queryMethod: 'GET',
			encryption
		})
		await treeOptOut.setAPIUrl('/api/legacy-tree')
		await treeOptOut.setFilter({ operator: EDataFilterOperator.Equal, field: { email: 'legacy@example.com' }, active: true }, true)

		expect(calls[3].url).toBe('/api/legacy-tree')
		expect(calls[3].opts.method).toBe('GET')
		expect(calls[3].opts.body).toBeUndefined()
		expect(calls[3].opts.query.filter.field).toHaveProperty('email_bidx')
	})

	it('handles cache keys, request deduplication, refresh, queue bypass, and bindRequestContextAad deterministically for POST queries', async () => {
		const cache = CMemoryCache.getInstance()
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)

		const rows = [
			{ id: '1', email: 'alice@securesuite.example' },
			{ id: '2', email: 'bob@securesuite.example' }
		]
		const boundEnvelope = await cipher.encrypt(
			{ rows, rowCount: 2 },
			{
				bindRequestContextAad: true,
				url: '/api/patients/search',
				method: 'POST'
			}
		)

		let resolveInFlight!: (val: unknown) => void
		let callCount = 0
		const mockFetch = vi.fn().mockImplementation(async () => {
			callCount++
			if (callCount === 1) {
				return new Promise((resolve) => {
					resolveInFlight = resolve
				})
			}
			return boundEnvelope
		})
		vi.stubGlobal('$fetch', mockFetch)
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider(cache, 60_000, true)
		rp.queue = true
		rp.tags = ['patients']
		const notifySpy = vi.spyOn(RequestProviderRegistry, 'notifyMutation')
		const receivedPayloads: unknown[] = []
		rp.onDataReceived((data) => {
			receivedPayloads.push(data)
		})

		rp.setEncryption({
			enabled: true,
			key: AES_KEY,
			kid: 'aad-post-kid',
			bindRequestContextAad: true,
			strict: true
		})

		const queryOptsA = {
			method: 'POST' as const,
			isQuery: true,
			body: { pageNumber: 1, pageSize: 10, filter: { operator: 'in', field: { email_bidx: ['tok1'] } } }
		}
		const queryOptsReordered = {
			method: 'POST' as const,
			isQuery: true,
			body: { filter: { field: { email_bidx: ['tok1'] }, operator: 'in' }, pageSize: 10, pageNumber: 1 }
		}
		const queryOptsDifferent = {
			method: 'POST' as const,
			isQuery: true,
			body: { pageNumber: 2, pageSize: 10, filter: { operator: 'in', field: { email_bidx: ['tok1'] } } }
		}

		// Canonical key stability regardless of object key order, distinct for different pages
		expect(rp.getUniqueKey('/api/patients/search', queryOptsA)).toBe(
			rp.getUniqueKey('/api/patients/search', queryOptsReordered)
		)
		expect(rp.getUniqueKey('/api/patients/search', queryOptsA)).not.toBe(
			rp.getUniqueKey('/api/patients/search', queryOptsDifferent)
		)

		// Deduplicates concurrent POST isQuery requests and bypasses offline mutation queue
		const p1 = rp.registerRequest('/api/patients/search', queryOptsA)
		const p2 = rp.registerRequest('/api/patients/search', queryOptsReordered)
		expect(RequestQueue.queue).toHaveLength(0)

		// Yield microtask so executeAll dispatches the single fetch
		await Promise.resolve()
		expect(mockFetch).toHaveBeenCalledTimes(1)
		resolveInFlight(boundEnvelope)

		const [res1, res2] = await Promise.all([p1, p2])
		expect(res1).toEqual({ rows, rowCount: 2 })
		expect(res2).toEqual({ rows, rowCount: 2 })
		expect(notifySpy).not.toHaveBeenCalled()
		expect(receivedPayloads.length).toBeGreaterThanOrEqual(1)

		// Cache hit decrypts with POST + /api/patients/search AAD binding even when network fails
		mockFetch.mockRejectedValue(new Error('Network offline'))
		const cachedHit = await rp.registerRequest('/api/patients/search', queryOptsA)
		expect(cachedHit).toEqual({ rows, rowCount: 2 })
		expect(mockFetch).toHaveBeenCalledTimes(1)

		// refresh(true) re-issues the last POST query with disableCache: true
		mockFetch.mockResolvedValue(boundEnvelope)
		const refreshed = await rp.refresh(true)
		expect(refreshed).toEqual({ rows, rowCount: 2 })
		expect(mockFetch).toHaveBeenCalledTimes(2)
	})
})
